// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IAccessControl} from "@openzeppelin-contracts-5.6.1/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin-contracts-5.6.1/utils/Pausable.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundPauseTest is PawfundTestBase {
    function setUp() public override {
        super.setUp();
        _createCampaign(CAMPAIGN_ID, fundraiser);
        _donate(CAMPAIGN_ID, donor, 500e6);
    }

    function test_AdminCanPauseAndUnpause() external {
        vm.expectEmit(false, false, false, true, address(pawfund));
        emit Pausable.Paused(admin);
        vm.prank(admin);
        pawfund.pause();

        assertTrue(pawfund.paused());

        vm.expectEmit(false, false, false, true, address(pawfund));
        emit Pausable.Unpaused(admin);
        vm.prank(admin);
        pawfund.unpause();

        assertFalse(pawfund.paused());
    }

    function test_RevertWhen_OperatorPauses() external {
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, operator, adminRole)
        );
        vm.prank(operator);
        pawfund.pause();
    }

    function test_RevertWhen_NonAdminUnpauses() external {
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();
        _pause();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, adminRole)
        );
        vm.prank(stranger);
        pawfund.unpause();
    }

    function test_RevertWhen_CreatingCampaignWhilePaused() external {
        _pause();

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(operator);
        pawfund.createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser, GOAL_AMOUNT, END_AT);
    }

    function test_RevertWhen_DonatingWhilePaused() external {
        _pause();

        vm.prank(donor);
        usdc.approve(address(pawfund), 1e6);

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_DonatingForWhilePaused() external {
        _pause();

        vm.prank(donor);
        usdc.approve(address(pawfund), 1e6);

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(donor);
        pawfund.donateFor(CAMPAIGN_ID, secondDonor, 1e6);
    }

    function test_WithdrawWorksWhilePaused() external {
        _pause();

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 200e6);

        assertEq(usdc.balanceOf(fundraiser), 200e6);
    }

    function test_CancelAndRefundWorkWhilePaused() external {
        _pause();

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(usdc.balanceOf(donor), DONOR_BALANCE);
    }

    function test_DonationsResumeAfterUnpause() external {
        _pause();
        vm.prank(admin);
        pawfund.unpause();

        _donate(CAMPAIGN_ID, secondDonor, 1e6);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, 501e6);
        assertEq(campaign.donorCount, 2);
    }

    function _pause() internal {
        vm.prank(admin);
        pawfund.pause();
    }
}
