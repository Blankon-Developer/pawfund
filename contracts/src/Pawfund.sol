// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {
    AccessControlDefaultAdminRules
} from "@openzeppelin-contracts-5.6.1/access/extensions/AccessControlDefaultAdminRules.sol";
import {IERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin-contracts-5.6.1/utils/Pausable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin-contracts-5.6.1/utils/ReentrancyGuardTransient.sol";
import {SafeCast} from "@openzeppelin-contracts-5.6.1/utils/math/SafeCast.sol";

/// @title Pawfund
/// @notice Single-contract USDC donation escrow keyed by `bytes16` campaign UUIDs.
/// @dev Pausing only halts campaign creation and donations; withdrawals, cancellations, and refunds stay open.
contract Pawfund is AccessControlDefaultAdminRules, Pausable, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;
    using SafeCast for uint256;

    struct Campaign {
        address fundraiser;
        bool cancelled;
        uint64 endAt;
        uint128 goalAmount;
        uint128 totalDonated;
        uint128 totalWithdrawn;
        uint128 totalRefunded;
        uint64 donorCount;
    }

    error InvalidUSDC(address token);
    error InvalidOperator();
    error InvalidCampaignId();
    error InvalidFundraiser();
    error InvalidGoalAmount();
    error InvalidEndAt(uint256 endAt);
    error CampaignAlreadyExists(bytes16 campaignId);
    error CampaignNotFound(bytes16 campaignId);
    error ZeroAmount();
    error DonationBelowMinimum(uint256 minimum, uint256 provided);
    error InvalidDonor();
    error AmountExceedsMax(uint256 max, uint256 value);
    error CampaignClosed(uint256 endAt);
    error UnauthorizedFundraiser(address caller);
    error InsufficientBalance(uint256 available, uint256 requested);
    error CampaignIsCancelled();
    error CampaignAlreadyCancelled();
    error RefundsNotEnabled();
    error NoRefundAvailable(address donor);
    error InvalidRecipient();
    error InsufficientUnallocatedBalance(uint256 available, uint256 requested);

    event CampaignCreated(bytes16 indexed campaignId, address indexed fundraiser, uint256 goalAmount, uint256 endAt);
    event DonationReceived(
        bytes16 indexed campaignId, address indexed donor, uint256 amount, uint256 totalDonated, uint256 donorCount
    );
    event Withdrawal(bytes16 indexed campaignId, address indexed fundraiser, uint256 amount, uint256 totalWithdrawn);
    event CampaignCancelled(
        bytes16 indexed campaignId, address indexed fundraiser, uint256 refundLiability, uint256 shortfallFunded
    );
    event RefundClaimed(bytes16 indexed campaignId, address indexed donor, uint256 amount, uint256 totalRefunded);
    event TokenRecovered(address indexed token, address indexed to, uint256 amount);

    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");
    uint256 public constant MIN_DONATION = 1e6;
    uint256 public constant MAX_SUPPORTED_VALUE = (1 << 63) - 1;

    IERC20 public immutable usdc;
    uint256 public totalAllocated;

    mapping(bytes16 campaignId => Campaign campaign) internal _campaigns;
    mapping(bytes16 campaignId => mapping(address donor => uint256 amount)) public donatedAmount;
    mapping(bytes16 campaignId => mapping(address donor => bool claimed)) public refundClaimed;

    constructor(IERC20 usdc_, address admin, address operator, uint48 adminTransferDelay)
        AccessControlDefaultAdminRules(adminTransferDelay, admin)
    {
        address token = address(usdc_);
        if (token == address(0) || token.code.length == 0) {
            revert InvalidUSDC(token);
        }
        if (operator == address(0)) {
            revert InvalidOperator();
        }

        usdc = usdc_;
        _grantRole(OPERATOR_ROLE, operator);
    }

    function createCampaign(bytes16 campaignId, address fundraiser, uint256 goalAmount, uint256 endAt)
        external
        onlyRole(OPERATOR_ROLE)
        whenNotPaused
    {
        if (campaignId == bytes16(0)) {
            revert InvalidCampaignId();
        }
        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.fundraiser != address(0)) {
            revert CampaignAlreadyExists(campaignId);
        }
        if (fundraiser == address(0) || fundraiser == address(this)) {
            revert InvalidFundraiser();
        }
        if (goalAmount == 0 || goalAmount > MAX_SUPPORTED_VALUE) {
            revert InvalidGoalAmount();
        }
        // forge-lint: disable-next-line(block-timestamp)
        if (endAt <= block.timestamp || endAt > MAX_SUPPORTED_VALUE) {
            revert InvalidEndAt(endAt);
        }

        campaign.fundraiser = fundraiser;
        campaign.endAt = endAt.toUint64();
        campaign.goalAmount = goalAmount.toUint128();

        emit CampaignCreated(campaignId, fundraiser, goalAmount, endAt);
    }

    function donate(bytes16 campaignId, uint256 amount) external nonReentrant whenNotPaused {
        _donate(campaignId, msg.sender, amount);
    }

    /// @notice Donate USDC on behalf of `donor`, who receives donation credit and refund rights.
    function donateFor(bytes16 campaignId, address donor, uint256 amount) external nonReentrant whenNotPaused {
        if (donor == address(0) || donor == address(this)) {
            revert InvalidDonor();
        }
        _donate(campaignId, donor, amount);
    }

    function withdraw(bytes16 campaignId, uint256 amount) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (msg.sender != campaign.fundraiser) {
            revert UnauthorizedFundraiser(msg.sender);
        }
        if (campaign.cancelled) {
            revert CampaignIsCancelled();
        }
        if (amount == 0) {
            revert ZeroAmount();
        }

        uint256 available = uint256(campaign.totalDonated) - uint256(campaign.totalWithdrawn);
        if (amount > available) {
            revert InsufficientBalance(available, amount);
        }

        campaign.totalWithdrawn += amount.toUint128();
        totalAllocated -= amount;
        usdc.safeTransfer(msg.sender, amount);

        emit Withdrawal(campaignId, msg.sender, amount, campaign.totalWithdrawn);
    }

    /// @notice Cancels the campaign permanently, pulling any withdrawn shortfall from the fundraiser to fund refunds.
    function cancelCampaign(bytes16 campaignId) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (msg.sender != campaign.fundraiser) {
            revert UnauthorizedFundraiser(msg.sender);
        }
        if (campaign.cancelled) {
            revert CampaignAlreadyCancelled();
        }

        uint256 liability = campaign.totalDonated;
        uint256 shortfall = campaign.totalWithdrawn;

        campaign.cancelled = true;
        if (shortfall > 0) {
            totalAllocated += shortfall;
            usdc.safeTransferFrom(msg.sender, address(this), shortfall);
        }

        emit CampaignCancelled(campaignId, msg.sender, liability, shortfall);
    }

    function claimRefund(bytes16 campaignId) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (!campaign.cancelled) {
            revert RefundsNotEnabled();
        }

        uint256 amount = refundClaimed[campaignId][msg.sender] ? 0 : donatedAmount[campaignId][msg.sender];
        if (amount == 0) {
            revert NoRefundAvailable(msg.sender);
        }

        refundClaimed[campaignId][msg.sender] = true;
        campaign.totalRefunded += amount.toUint128();
        totalAllocated -= amount;
        usdc.safeTransfer(msg.sender, amount);

        emit RefundClaimed(campaignId, msg.sender, amount, campaign.totalRefunded);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    /// @notice Recovers non-campaign tokens (for USDC, capped at `unallocatedBalance()`).
    function recoverToken(IERC20 token, address to, uint256 amount) external nonReentrant onlyRole(DEFAULT_ADMIN_ROLE) {
        if (to == address(0)) {
            revert InvalidRecipient();
        }
        if (amount == 0) {
            revert ZeroAmount();
        }
        if (address(token) == address(usdc)) {
            uint256 available = unallocatedBalance();
            if (amount > available) {
                revert InsufficientUnallocatedBalance(available, amount);
            }
        }

        token.safeTransfer(to, amount);

        emit TokenRecovered(address(token), to, amount);
    }

    function campaignExists(bytes16 campaignId) public view returns (bool) {
        return _campaigns[campaignId].fundraiser != address(0);
    }

    function getCampaign(bytes16 campaignId) external view returns (Campaign memory) {
        return _existingCampaign(campaignId);
    }

    function campaignBalance(bytes16 campaignId) external view returns (uint256) {
        return _campaignBalance(_existingCampaign(campaignId));
    }

    function withdrawableBalance(bytes16 campaignId) external view returns (uint256) {
        Campaign storage campaign = _existingCampaign(campaignId);
        return campaign.cancelled ? 0 : uint256(campaign.totalDonated) - uint256(campaign.totalWithdrawn);
    }

    function refundableAmount(bytes16 campaignId, address donor) external view returns (uint256) {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (!campaign.cancelled || refundClaimed[campaignId][donor]) {
            return 0;
        }
        return donatedAmount[campaignId][donor];
    }

    function refundLiability(bytes16 campaignId) external view returns (uint256) {
        Campaign storage campaign = _existingCampaign(campaignId);
        return uint256(campaign.totalDonated) - uint256(campaign.totalRefunded);
    }

    function unallocatedBalance() public view returns (uint256) {
        uint256 held = usdc.balanceOf(address(this));
        return held > totalAllocated ? held - totalAllocated : 0;
    }

    function _donate(bytes16 campaignId, address donor, uint256 amount) internal {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (campaign.cancelled) {
            revert CampaignIsCancelled();
        }
        if (amount == 0) {
            revert ZeroAmount();
        }
        if (amount < MIN_DONATION) {
            revert DonationBelowMinimum(MIN_DONATION, amount);
        }
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp >= campaign.endAt) {
            revert CampaignClosed(campaign.endAt);
        }

        uint256 newTotalDonated = uint256(campaign.totalDonated) + amount;
        if (newTotalDonated > MAX_SUPPORTED_VALUE) {
            revert AmountExceedsMax(MAX_SUPPORTED_VALUE, newTotalDonated);
        }

        mapping(address account => uint256 donated) storage donations = donatedAmount[campaignId];
        if (donations[donor] == 0) {
            campaign.donorCount += 1;
        }
        donations[donor] += amount;
        campaign.totalDonated = newTotalDonated.toUint128();
        totalAllocated += amount;
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        emit DonationReceived(campaignId, donor, amount, newTotalDonated, campaign.donorCount);
    }

    function _existingCampaign(bytes16 campaignId) internal view returns (Campaign storage campaign) {
        campaign = _campaigns[campaignId];
        if (campaign.fundraiser == address(0)) {
            revert CampaignNotFound(campaignId);
        }
    }

    function _campaignBalance(Campaign storage campaign) internal view returns (uint256) {
        return campaign.cancelled
            ? uint256(campaign.totalDonated) - uint256(campaign.totalRefunded)
            : uint256(campaign.totalDonated) - uint256(campaign.totalWithdrawn);
    }
}
