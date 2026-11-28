// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {
    AccessControlDefaultAdminRules
} from "@openzeppelin-contracts-5.6.1/access/extensions/AccessControlDefaultAdminRules.sol";
import {IERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/IERC20.sol";

/// @title Pawfund
/// @notice Registers every Pawfund campaign and escrows its USDC donations in a single contract.
/// @dev Each campaign keeps its own ledger keyed by the backend campaign UUID encoded as `bytes16`.
///      All campaign events are emitted from this address so one webhook can observe the platform.
contract Pawfund is AccessControlDefaultAdminRules {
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

    event CampaignCreated(bytes16 indexed campaignId, address indexed fundraiser, uint256 goalAmount, uint256 endAt);

    /// @notice Role allowed to register campaigns. Intended for the backend hot wallet.
    bytes32 public constant OPERATOR_ROLE = keccak256("OPERATOR_ROLE");

    IERC20 public immutable usdc;

    mapping(bytes16 campaignId => Campaign campaign) internal _campaigns;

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

    /// @notice Whether `campaignId` has been registered.
    function campaignExists(bytes16 campaignId) public view returns (bool) {
        return _campaigns[campaignId].fundraiser != address(0);
    }

    /// @notice Configuration and ledger of a registered campaign.
    function getCampaign(bytes16 campaignId) external view returns (Campaign memory) {
        return _existingCampaign(campaignId);
    }

    function _existingCampaign(bytes16 campaignId) internal view returns (Campaign storage campaign) {
        campaign = _campaigns[campaignId];
        if (campaign.fundraiser == address(0)) {
            revert CampaignNotFound(campaignId);
        }
    }
}
