// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/IERC20.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundRefundTest is PawfundTestBase {
    function setUp() public override {
        super.setUp();
        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function test_FundraiserCanCancelCampaignAndEnableRefunds() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(CAMPAIGN_ID, secondDonor, 400e6);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.CampaignCancelled(CAMPAIGN_ID, fundraiser, 500e6, 0);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        assertTrue(pawfund.getCampaign(CAMPAIGN_ID).cancelled);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 500e6);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 0);
    }

    function test_FundraiserCanCancelCampaignAfterEndAt() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        vm.warp(END_AT + 1);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        assertTrue(pawfund.getCampaign(CAMPAIGN_ID).cancelled);
    }

    function test_FundraiserCanCancelCampaignWithoutDonations() external {
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        assertTrue(pawfund.getCampaign(CAMPAIGN_ID).cancelled);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 0);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 0);
    }

    function test_RevertWhen_NonFundraiserCancelsCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.UnauthorizedFundraiser.selector, stranger));
        vm.prank(stranger);
        pawfund.cancelCampaign(CAMPAIGN_ID);
    }

    function test_RevertWhen_CancellingCampaignAgain() external {
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectRevert(Pawfund.CampaignAlreadyCancelled.selector);
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);
    }

    function test_RevertWhen_CancellingUnknownCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, OTHER_CAMPAIGN_ID));
        vm.prank(fundraiser);
        pawfund.cancelCampaign(OTHER_CAMPAIGN_ID);
    }

    function test_CancellationPullsShortfallFromFundraiser() external {
        _donate(CAMPAIGN_ID, donor, 500e6);

        vm.startPrank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 200e6);
        usdc.approve(address(pawfund), 200e6);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.CampaignCancelled(CAMPAIGN_ID, fundraiser, 500e6, 200e6);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.stopPrank();

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertTrue(campaign.cancelled);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 500e6);
        assertEq(usdc.balanceOf(fundraiser), 0);
        assertEq(usdc.balanceOf(address(pawfund)), 500e6);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 500e6);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 0);
    }

    function test_RevertWhen_CancellationShortfallIsNotApproved() external {
        _donate(CAMPAIGN_ID, donor, 500e6);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 200e6);

        vm.expectRevert();
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertFalse(campaign.cancelled);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 300e6);
    }

    function test_RevertWhen_DonatingAfterCancellation() external {
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectRevert(Pawfund.CampaignIsCancelled.selector);
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_WithdrawingReservedRefunds() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InsufficientBalance.selector, 0, 1));
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 1);
    }

    function test_DonorClaimsFullRefundAcrossDonations() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(CAMPAIGN_ID, donor, 150e6);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.RefundClaimed(CAMPAIGN_ID, donor, 250e6, 250e6);

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(usdc.balanceOf(donor), DONOR_BALANCE);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), 250e6);
        assertEq(pawfund.refundedAmount(CAMPAIGN_ID, donor), 250e6);
        assertEq(pawfund.refundableAmount(CAMPAIGN_ID, donor), 0);
        assertEq(campaign.totalRefunded, 250e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 0);
    }

    function test_MultipleDonorsCanClaimInAnyOrder() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(CAMPAIGN_ID, secondDonor, 400e6);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.prank(secondDonor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).totalRefunded, 400e6);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 100e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 100e6);

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).totalRefunded, 500e6);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 0);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
    }

    function test_RefundsAreFullyCoveredAfterShortfallIsFunded() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(CAMPAIGN_ID, secondDonor, 400e6);

        vm.startPrank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 500e6);
        usdc.approve(address(pawfund), 500e6);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.stopPrank();

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
        vm.prank(secondDonor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(usdc.balanceOf(donor), DONOR_BALANCE);
        assertEq(usdc.balanceOf(secondDonor), DONOR_BALANCE);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
        assertEq(usdc.balanceOf(address(pawfund)), 0);
    }

    function test_CancellingOneCampaignDoesNotAffectAnother() external {
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(OTHER_CAMPAIGN_ID, secondDonor, 300e6);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        _donate(OTHER_CAMPAIGN_ID, donor, 50e6);

        vm.expectRevert(Pawfund.RefundsNotEnabled.selector);
        vm.prank(secondDonor);
        pawfund.claimRefund(OTHER_CAMPAIGN_ID);

        Pawfund.Campaign memory other = pawfund.getCampaign(OTHER_CAMPAIGN_ID);
        assertFalse(other.cancelled);
        assertEq(pawfund.campaignBalance(OTHER_CAMPAIGN_ID), 350e6);
        assertEq(pawfund.withdrawableBalance(OTHER_CAMPAIGN_ID), 350e6);
        assertEq(usdc.balanceOf(address(pawfund)), 350e6);
    }

    function test_RevertWhen_ClaimingBeforeCancellation() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        assertEq(pawfund.refundableAmount(CAMPAIGN_ID, donor), 0);

        vm.expectRevert(Pawfund.RefundsNotEnabled.selector);
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
    }

    function test_RevertWhen_QueryingRefundableAmountOfUnknownCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, OTHER_CAMPAIGN_ID));
        pawfund.refundableAmount(OTHER_CAMPAIGN_ID, donor);
    }

    function test_RevertWhen_ClaimingFromUnknownCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, OTHER_CAMPAIGN_ID));
        vm.prank(donor);
        pawfund.claimRefund(OTHER_CAMPAIGN_ID);
    }

    function test_RevertWhen_AddressHasNoRefundAvailable() external {
        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.NoRefundAvailable.selector, stranger));
        vm.prank(stranger);
        pawfund.claimRefund(CAMPAIGN_ID);
    }

    function test_RevertWhen_ClaimingRefundOfAnotherCampaign() external {
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.prank(otherFundraiser);
        pawfund.cancelCampaign(OTHER_CAMPAIGN_ID);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.NoRefundAvailable.selector, donor));
        vm.prank(donor);
        pawfund.claimRefund(OTHER_CAMPAIGN_ID);
    }

    function test_RevertWhen_ClaimingRefundTwice() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.NoRefundAvailable.selector, donor));
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
    }

    function test_RefundTransferFailureRollsBackAccounting() external {
        uint256 amount = 100e6;
        _donate(CAMPAIGN_ID, donor, amount);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.mockCallRevert(
            address(usdc),
            abi.encodeWithSelector(IERC20.transfer.selector, donor, amount),
            abi.encode("transfer failed")
        );
        vm.expectRevert();
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(pawfund.refundedAmount(CAMPAIGN_ID, donor), 0);
        assertEq(campaign.totalRefunded, 0);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), amount);
        assertEq(pawfund.refundableAmount(CAMPAIGN_ID, donor), amount);
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), amount);
    }
}
