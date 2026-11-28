// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {
    AccessControlDefaultAdminRules
} from "@openzeppelin-contracts-5.6.1/access/extensions/AccessControlDefaultAdminRules.sol";
import {IERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin-contracts-5.6.1/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin-contracts-5.6.1/utils/ReentrancyGuard.sol";

/// @title Pawfund
/// @notice Registers every Pawfund campaign and escrows its USDC donations in a single contract.
/// @dev Each campaign keeps its own ledger keyed by the backend campaign UUID encoded as `bytes16`.
///      All campaign events are emitted from this address so one webhook can observe the platform.
///      Pausing only stops new campaigns and donations; withdrawals, cancellations, and refunds stay open.
contract Pawfund is AccessControlDefaultAdminRules, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Per-campaign configuration and ledger.
    /// @param fundraiser Wallet that receives withdrawals and may cancel the campaign.
    /// @param cancelled Whether the campaign was permanently cancelled and refunds are enabled.
    /// @param goalAmount Informational fundraising target in USDC base units.
    /// @param endAt Unix timestamp (seconds) at which donations close.
    /// @param totalDonated Cumulative USDC received through `donate`.
    /// @param totalWithdrawn Cumulative USDC sent to the fundraiser.
    /// @param totalRefunded Cumulative USDC returned to donors.
    /// @param balance USDC currently held for this campaign.
    /// @param donorCount Number of distinct donor addresses.
    struct Campaign {
        address fundraiser;
        bool cancelled;
        uint256 goalAmount;
        uint256 endAt;
        uint256 totalDonated;
        uint256 totalWithdrawn;
        uint256 totalRefunded;
        uint256 balance;
        uint256 donorCount;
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

    /// @notice Role allowed to register campaigns. Intended for the backend hot wallet.
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");

    IERC20 public immutable usdc;

    /// @notice Sum of every campaign `balance`. USDC above this amount is not owned by any campaign.
    uint256 public totalAllocated;

    mapping(bytes16 campaignId => Campaign campaign) internal _campaigns;

    /// @notice Cumulative USDC that `donor` sent to `campaignId` through `donate`.
    mapping(bytes16 campaignId => mapping(address donor => uint256 amount)) public donatedAmount;

    /// @notice Cumulative USDC refunded to `donor` from `campaignId`.
    mapping(bytes16 campaignId => mapping(address donor => uint256 amount)) public refundedAmount;

    /// @param usdc_ Canonical USDC token for the target chain.
    /// @param admin Cold wallet that receives `DEFAULT_ADMIN_ROLE`.
    /// @param operator Wallet that receives `OPERATOR_ROLE`.
    /// @param adminTransferDelay Seconds a default admin transfer must wait before it can be accepted.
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

    /// @notice Register a campaign for a backend campaign id.
    /// @dev Reverts with `CampaignAlreadyExists` when `campaignId` is already registered.
    function createCampaign(bytes16 campaignId, address fundraiser, uint256 goalAmount, uint256 endAt)
        external
        onlyRole(OPERATOR_ROLE)
        whenNotPaused
    {
        if (campaignId == bytes16(0)) {
            revert InvalidCampaignId();
        }
        if (_campaigns[campaignId].fundraiser != address(0)) {
            revert CampaignAlreadyExists(campaignId);
        }
        if (fundraiser == address(0)) {
            revert InvalidFundraiser();
        }
        if (goalAmount == 0) {
            revert InvalidGoalAmount();
        }
        // forge-lint: disable-next-line(block-timestamp)
        if (endAt <= block.timestamp) {
            revert InvalidEndAt(endAt);
        }

        Campaign storage campaign = _campaigns[campaignId];
        campaign.fundraiser = fundraiser;
        campaign.goalAmount = goalAmount;
        campaign.endAt = endAt;

        emit CampaignCreated(campaignId, fundraiser, goalAmount, endAt);
    }

    /// @notice Donate USDC to a campaign.
    /// @dev The caller must approve this contract to spend at least `amount` USDC.
    function donate(bytes16 campaignId, uint256 amount) external nonReentrant whenNotPaused {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (campaign.cancelled) {
            revert CampaignIsCancelled();
        }
        if (amount == 0) {
            revert ZeroAmount();
        }
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp >= campaign.endAt) {
            revert CampaignClosed(campaign.endAt);
        }

        mapping(address donor => uint256 amount) storage donations = donatedAmount[campaignId];
        if (donations[msg.sender] == 0) {
            campaign.donorCount += 1;
        }
        donations[msg.sender] += amount;
        campaign.totalDonated += amount;
        campaign.balance += amount;
        totalAllocated += amount;
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        emit DonationReceived(campaignId, msg.sender, amount, campaign.totalDonated, campaign.donorCount);
    }

    /// @notice Withdraw a campaign's USDC to its fundraiser wallet.
    function withdraw(bytes16 campaignId, uint256 amount) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (msg.sender != campaign.fundraiser) {
            revert UnauthorizedFundraiser(msg.sender);
        }
        if (amount == 0) {
            revert ZeroAmount();
        }

        uint256 available = _withdrawableBalance(campaign);
        if (amount > available) {
            revert InsufficientBalance(available, amount);
        }

        campaign.totalWithdrawn += amount;
        campaign.balance -= amount;
        totalAllocated -= amount;
        usdc.safeTransfer(campaign.fundraiser, amount);

        emit Withdrawal(campaignId, campaign.fundraiser, amount, campaign.totalWithdrawn);
    }

    /// @notice Permanently cancel a campaign and enable donor refunds.
    /// @dev Available before or after `endAt`. If earlier withdrawals left the campaign holding less
    ///      than its refund liability, the shortfall is pulled from the fundraiser, who must approve
    ///      this contract to spend at least that amount first.
    function cancelCampaign(bytes16 campaignId) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (msg.sender != campaign.fundraiser) {
            revert UnauthorizedFundraiser(msg.sender);
        }
        if (campaign.cancelled) {
            revert CampaignAlreadyCancelled();
        }

        uint256 liability = _refundLiability(campaign);
        uint256 shortfall = liability > campaign.balance ? liability - campaign.balance : 0;

        campaign.cancelled = true;
        if (shortfall > 0) {
            campaign.balance += shortfall;
            totalAllocated += shortfall;
            usdc.safeTransferFrom(msg.sender, address(this), shortfall);
        }

        emit CampaignCancelled(campaignId, msg.sender, liability, shortfall);
    }

    /// @notice Claim the caller's full recorded donation to a cancelled campaign.
    function claimRefund(bytes16 campaignId) external nonReentrant {
        Campaign storage campaign = _existingCampaign(campaignId);
        if (!campaign.cancelled) {
            revert RefundsNotEnabled();
        }

        uint256 amount = refundableAmount(campaignId, msg.sender);
        if (amount == 0) {
            revert NoRefundAvailable(msg.sender);
        }

        refundedAmount[campaignId][msg.sender] += amount;
        campaign.totalRefunded += amount;
        campaign.balance -= amount;
        totalAllocated -= amount;
        usdc.safeTransfer(msg.sender, amount);

        emit RefundClaimed(campaignId, msg.sender, amount, campaign.totalRefunded);
    }

    /// @notice Stop new campaigns and donations.
    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    /// @notice Resume new campaigns and donations.
    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    /// @notice Send tokens that do not belong to any campaign to `to`.
    /// @dev For USDC only `unallocatedBalance()` can be recovered, such as USDC sent with a plain
    ///      `transfer` instead of `donate`. Campaign balances can never be moved by the admin.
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

    /// @notice Whether `campaignId` has been registered.
    function campaignExists(bytes16 campaignId) public view returns (bool) {
        return _campaigns[campaignId].fundraiser != address(0);
    }

    /// @notice Configuration and ledger of a registered campaign.
    function getCampaign(bytes16 campaignId) external view returns (Campaign memory) {
        return _existingCampaign(campaignId);
    }

    /// @notice USDC the fundraiser of `campaignId` can withdraw right now.
    /// @dev After cancellation this excludes every refund that donors have not claimed yet.
    function withdrawableBalance(bytes16 campaignId) external view returns (uint256) {
        return _withdrawableBalance(_existingCampaign(campaignId));
    }

    /// @notice Donation amount that `donor` can still claim from `campaignId` after cancellation.
    function refundableAmount(bytes16 campaignId, address donor) public view returns (uint256) {
        return donatedAmount[campaignId][donor] - refundedAmount[campaignId][donor];
    }

    /// @notice Total USDC still owed to donors of `campaignId` if refunds are enabled.
    function refundLiability(bytes16 campaignId) external view returns (uint256) {
        return _refundLiability(_existingCampaign(campaignId));
    }

    /// @notice USDC held by this contract that is not attributed to any campaign.
    function unallocatedBalance() public view returns (uint256) {
        uint256 held = usdc.balanceOf(address(this));
        return held > totalAllocated ? held - totalAllocated : 0;
    }

    function _existingCampaign(bytes16 campaignId) internal view returns (Campaign storage campaign) {
        campaign = _campaigns[campaignId];
        if (campaign.fundraiser == address(0)) {
            revert CampaignNotFound(campaignId);
        }
    }

    function _withdrawableBalance(Campaign storage campaign) internal view returns (uint256) {
        if (!campaign.cancelled) {
            return campaign.balance;
        }

        uint256 liability = _refundLiability(campaign);
        return campaign.balance > liability ? campaign.balance - liability : 0;
    }

    function _refundLiability(Campaign storage campaign) internal view returns (uint256) {
        return campaign.totalDonated - campaign.totalRefunded;
    }
}
