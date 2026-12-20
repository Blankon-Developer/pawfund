// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IAccessControl} from "@openzeppelin-contracts-5.6.1/access/IAccessControl.sol";
import {
    IAccessControlDefaultAdminRules
} from "@openzeppelin-contracts-5.6.1/access/extensions/IAccessControlDefaultAdminRules.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundCreateTest is PawfundTestBase {
    function test_InitialState() external view {
        assertEq(address(pawfund.usdc()), address(usdc));
        assertEq(pawfund.defaultAdmin(), admin);
        assertEq(pawfund.defaultAdminDelay(), ADMIN_TRANSFER_DELAY);
        assertTrue(pawfund.hasRole(pawfund.DEFAULT_ADMIN_ROLE(), admin));
        assertTrue(pawfund.hasRole(pawfund.OPERATOR_ROLE(), operator));
        assertFalse(pawfund.hasRole(pawfund.OPERATOR_ROLE(), admin));
        assertFalse(pawfund.hasRole(pawfund.DEFAULT_ADMIN_ROLE(), operator));
    }

    function test_RevertWhen_USDCIsZero() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.InvalidUSDC.selector, address(0)));
        new Pawfund(MockUSDC(address(0)), admin, operator, ADMIN_TRANSFER_DELAY);
    }

    function test_RevertWhen_USDCIsNotAContract() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.InvalidUSDC.selector, stranger));
        new Pawfund(MockUSDC(stranger), admin, operator, ADMIN_TRANSFER_DELAY);
    }

    function test_RevertWhen_AdminIsZero() external {
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControlDefaultAdminRules.AccessControlInvalidDefaultAdmin.selector, address(0)
            )
        );
        new Pawfund(usdc, address(0), operator, ADMIN_TRANSFER_DELAY);
    }

    function test_RevertWhen_OperatorIsZero() external {
        vm.expectRevert(Pawfund.InvalidOperator.selector);
        new Pawfund(usdc, admin, address(0), ADMIN_TRANSFER_DELAY);
    }

    function test_CreateCampaignStoresConfiguration() external {
        _createCampaign(CAMPAIGN_ID, fundraiser);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertTrue(pawfund.campaignExists(CAMPAIGN_ID));
        assertEq(campaign.fundraiser, fundraiser);
        assertFalse(campaign.cancelled);
        assertEq(campaign.goalAmount, GOAL_AMOUNT);
        assertEq(campaign.endAt, END_AT);
        assertEq(campaign.totalDonated, 0);
        assertEq(campaign.totalWithdrawn, 0);
        assertEq(campaign.totalRefunded, 0);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
        assertEq(campaign.donorCount, 0);
    }

    function test_CreateCampaignEmitsEvent() external {
        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.CampaignCreated(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, END_AT);

        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function test_CreateCampaignAcceptsDistinctIds() external {
        _createCampaign(CAMPAIGN_ID, fundraiser);
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).fundraiser, fundraiser);
        assertEq(pawfund.getCampaign(OTHER_CAMPAIGN_ID).fundraiser, otherFundraiser);
    }

    function test_RevertWhen_CampaignAlreadyExists() external {
        _createCampaign(CAMPAIGN_ID, fundraiser);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignAlreadyExists.selector, CAMPAIGN_ID));
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, otherFundraiser, GOAL_AMOUNT + 1, END_AT + 1);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.fundraiser, fundraiser);
        assertEq(campaign.goalAmount, GOAL_AMOUNT);
        assertEq(campaign.endAt, END_AT);
    }

    function test_FailedCreateLeavesCampaignIdAvailable() external {
        vm.expectRevert(Pawfund.InvalidFundraiser.selector);
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, address(0), GOAL_AMOUNT, END_AT);

        assertFalse(pawfund.campaignExists(CAMPAIGN_ID));

        _createCampaign(CAMPAIGN_ID, fundraiser);

        assertTrue(pawfund.campaignExists(CAMPAIGN_ID));
    }

    function test_RevertWhen_CampaignIdIsZero() external {
        vm.expectRevert(Pawfund.InvalidCampaignId.selector);
        vm.prank(operator);
        pawfund.createCampaign(bytes16(0), fundraiser, GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_NonOperatorCreatesCampaign() external {
        bytes32 operatorRole = pawfund.OPERATOR_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, operatorRole)
        );
        vm.prank(stranger);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_AdminWithoutOperatorRoleCreatesCampaign() external {
        bytes32 operatorRole = pawfund.OPERATOR_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, admin, operatorRole)
        );
        vm.prank(admin);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_FundraiserIsZero() external {
        vm.expectRevert(Pawfund.InvalidFundraiser.selector);
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, address(0), GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_FundraiserIsPawfundContract() external {
        vm.expectRevert(Pawfund.InvalidFundraiser.selector);
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, address(pawfund), GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_GoalAmountIsZero() external {
        vm.expectRevert(Pawfund.InvalidGoalAmount.selector);
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, 0, END_AT);
    }

    function test_RevertWhen_GoalAmountExceedsMax() external {
        uint256 tooLarge = pawfund.MAX_SUPPORTED_VALUE() + 1;

        vm.expectRevert(Pawfund.InvalidGoalAmount.selector);
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, tooLarge, END_AT);
    }

    function test_RevertWhen_EndAtIsNotInFuture() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.InvalidEndAt.selector, START_AT));
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, START_AT);
    }

    function test_RevertWhen_EndAtExceedsMax() external {
        uint256 tooLarge = pawfund.MAX_SUPPORTED_VALUE() + 1;

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InvalidEndAt.selector, tooLarge));
        vm.prank(operator);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, tooLarge);
    }

    function test_RevertWhen_GettingUnknownCampaign() external {
        assertFalse(pawfund.campaignExists(CAMPAIGN_ID));

        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, CAMPAIGN_ID));
        pawfund.getCampaign(CAMPAIGN_ID);
    }

    function test_AdminCanGrantAndRevokeOperator() external {
        address newOperator = makeAddr("newOperator");
        bytes32 operatorRole = pawfund.OPERATOR_ROLE();

        vm.startPrank(admin);
        pawfund.grantRole(operatorRole, newOperator);
        pawfund.revokeRole(operatorRole, operator);
        vm.stopPrank();

        vm.prank(newOperator);
        pawfund.createCampaign(CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, END_AT);

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, operator, operatorRole)
        );
        vm.prank(operator);
        pawfund.createCampaign(OTHER_CAMPAIGN_ID, fundraiser, GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_OperatorGrantsRoles() external {
        bytes32 operatorRole = pawfund.OPERATOR_ROLE();
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, operator, adminRole)
        );
        vm.prank(operator);
        pawfund.grantRole(operatorRole, stranger);
    }

    function test_AdminTransferRequiresDelayAndAcceptance() external {
        address newAdmin = makeAddr("newAdmin");
        uint48 schedule = uint48(block.timestamp) + ADMIN_TRANSFER_DELAY;

        vm.prank(admin);
        pawfund.beginDefaultAdminTransfer(newAdmin);

        (address pendingAdmin, uint48 pendingSchedule) = pawfund.pendingDefaultAdmin();
        assertEq(pendingAdmin, newAdmin);
        assertEq(pendingSchedule, schedule);

        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControlDefaultAdminRules.AccessControlEnforcedDefaultAdminDelay.selector, schedule
            )
        );
        vm.prank(newAdmin);
        pawfund.acceptDefaultAdminTransfer();

        vm.warp(uint256(schedule) + 1);
        vm.prank(newAdmin);
        pawfund.acceptDefaultAdminTransfer();

        assertEq(pawfund.defaultAdmin(), newAdmin);
        assertFalse(pawfund.hasRole(pawfund.DEFAULT_ADMIN_ROLE(), admin));
    }

    function test_RevertWhen_GrantingDefaultAdminRoleDirectly() external {
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();

        vm.expectRevert(IAccessControlDefaultAdminRules.AccessControlEnforcedDefaultAdminRules.selector);
        vm.prank(admin);
        pawfund.grantRole(adminRole, stranger);
    }

    function test_RevertWhen_AdminRenouncesWithoutScheduledTransfer() external {
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControlDefaultAdminRules.AccessControlEnforcedDefaultAdminDelay.selector, 0)
        );
        vm.prank(admin);
        pawfund.renounceRole(adminRole, admin);

        assertEq(pawfund.defaultAdmin(), admin);
    }
}
