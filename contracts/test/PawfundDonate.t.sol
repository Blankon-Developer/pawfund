// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Pawfund} from "../src/Pawfund.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundDonateTest is PawfundTestBase {
    function setUp() public override {
        super.setUp();
        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function test_DonateTransfersUSDCAndEmitsEvent() external {
        uint256 amount = 250e6;

        vm.startPrank(donor);
        usdc.approve(address(pawfund), amount);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.DonationReceived(CAMPAIGN_ID, donor, amount, amount, 1);
        pawfund.donate(CAMPAIGN_ID, amount);
        vm.stopPrank();

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(usdc.balanceOf(donor), DONOR_BALANCE - amount);
        assertEq(usdc.balanceOf(address(pawfund)), amount);
        assertEq(campaign.totalDonated, amount);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), amount);
        assertEq(campaign.donorCount, 1);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), amount);
    }

    function test_MultipleDonorsAccumulateTotalDonated() external {
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(CAMPAIGN_ID, secondDonor, 400e6);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, 500e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 500e6);
        assertEq(campaign.donorCount, 2);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), 100e6);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, secondDonor), 400e6);
    }

    function test_RepeatDonorIsCountedOnce() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.startPrank(donor);
        usdc.approve(address(pawfund), 150e6);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.DonationReceived(CAMPAIGN_ID, donor, 150e6, 250e6, 1);
        pawfund.donate(CAMPAIGN_ID, 150e6);
        vm.stopPrank();

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).donorCount, 1);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), 250e6);
    }

    function test_DonationsAreTrackedPerCampaign() external {
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);

        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(OTHER_CAMPAIGN_ID, donor, 300e6);
        _donate(OTHER_CAMPAIGN_ID, secondDonor, 50e6);

        Pawfund.Campaign memory first = pawfund.getCampaign(CAMPAIGN_ID);
        Pawfund.Campaign memory second = pawfund.getCampaign(OTHER_CAMPAIGN_ID);
        assertEq(first.totalDonated, 100e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 100e6);
        assertEq(first.donorCount, 1);
        assertEq(second.totalDonated, 350e6);
        assertEq(pawfund.campaignBalance(OTHER_CAMPAIGN_ID), 350e6);
        assertEq(second.donorCount, 2);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), 100e6);
        assertEq(pawfund.donatedAmount(OTHER_CAMPAIGN_ID, donor), 300e6);
        assertEq(usdc.balanceOf(address(pawfund)), 450e6);
    }

    function test_DonationMayExceedGoal() external {
        uint256 amount = GOAL_AMOUNT + 1;
        _donate(CAMPAIGN_ID, donor, amount);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, amount);
        assertGt(campaign.totalDonated, campaign.goalAmount);
    }

    function test_DonateAtLastSecond() external {
        vm.warp(END_AT - 1);
        _donate(CAMPAIGN_ID, donor, 1e6);

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).totalDonated, 1e6);
    }

    function test_RevertWhen_DonatingAtEndAt() external {
        vm.warp(END_AT);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignClosed.selector, END_AT));
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_DonatingToUnknownCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, OTHER_CAMPAIGN_ID));
        vm.prank(donor);
        pawfund.donate(OTHER_CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_DonationIsZero() external {
        vm.expectRevert(Pawfund.ZeroAmount.selector);
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, 0);
    }

    function test_RevertWhen_DonationIsBelowMinimum() external {
        uint256 min = pawfund.MIN_DONATION();
        uint256 belowMin = min - 1;

        vm.expectRevert(abi.encodeWithSelector(Pawfund.DonationBelowMinimum.selector, min, belowMin));
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, belowMin);
    }

    function test_DonateForCreditsBeneficiaryAndGrantsRefundRight() external {
        uint256 amount = 150e6;
        address relayer = makeAddr("relayer");
        usdc.mint(relayer, amount);

        vm.startPrank(relayer);
        usdc.approve(address(pawfund), amount);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.DonationReceived(CAMPAIGN_ID, donor, amount, amount, 1);
        pawfund.donateFor(CAMPAIGN_ID, donor, amount);
        vm.stopPrank();

        assertEq(usdc.balanceOf(relayer), 0);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, relayer), 0);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), amount);
        assertEq(pawfund.getCampaign(CAMPAIGN_ID).donorCount, 1);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.NoRefundAvailable.selector, relayer));
        vm.prank(relayer);
        pawfund.claimRefund(CAMPAIGN_ID);

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(usdc.balanceOf(donor), DONOR_BALANCE + amount);
        assertTrue(pawfund.refundClaimed(CAMPAIGN_ID, donor));
    }

    function test_RevertWhen_DonateForDonorIsZero() external {
        vm.expectRevert(Pawfund.InvalidDonor.selector);
        vm.prank(donor);
        pawfund.donateFor(CAMPAIGN_ID, address(0), 1e6);
    }

    function test_RevertWhen_DonateForDonorIsPawfundContract() external {
        vm.expectRevert(Pawfund.InvalidDonor.selector);
        vm.prank(donor);
        pawfund.donateFor(CAMPAIGN_ID, address(pawfund), 1e6);
    }

    function test_RevertWhen_TotalDonatedExceedsMax() external {
        uint256 max = pawfund.MAX_SUPPORTED_VALUE();
        uint256 overflowAmount = max + 1;
        usdc.mint(donor, overflowAmount);

        vm.startPrank(donor);
        usdc.approve(address(pawfund), overflowAmount);
        vm.expectRevert(abi.encodeWithSelector(Pawfund.AmountExceedsMax.selector, max, overflowAmount));
        pawfund.donate(CAMPAIGN_ID, overflowAmount);
        vm.stopPrank();
    }

    function test_RevertWhen_DonationHasNoAllowance() external {
        vm.expectRevert();
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_DonorBalanceIsInsufficient() external {
        uint256 amount = DONOR_BALANCE + 1;

        vm.prank(donor);
        usdc.approve(address(pawfund), amount);

        vm.expectRevert();
        vm.prank(donor);
        pawfund.donate(CAMPAIGN_ID, amount);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, 0);
        assertEq(campaign.donorCount, 0);
        assertEq(pawfund.donatedAmount(CAMPAIGN_ID, donor), 0);
    }
}
