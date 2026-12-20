// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Pawfund} from "../src/Pawfund.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundFuzzTest is PawfundTestBase {
    function setUp() public override {
        super.setUp();
        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function testFuzz_Donate(uint64 rawAmount) external {
        uint256 amount = bound(uint256(rawAmount), pawfund.MIN_DONATION(), pawfund.MAX_SUPPORTED_VALUE());
        usdc.mint(donor, amount);

        _donate(CAMPAIGN_ID, donor, amount);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, amount);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), amount);
        assertEq(pawfund.totalAllocated(), amount);
    }

    function testFuzz_PartialWithdrawal(uint64 rawDonation, uint64 rawWithdrawal) external {
        uint256 donation = bound(uint256(rawDonation), pawfund.MIN_DONATION(), pawfund.MAX_SUPPORTED_VALUE());
        uint256 withdrawal = bound(uint256(rawWithdrawal), 1, donation);
        usdc.mint(donor, donation);
        _donate(CAMPAIGN_ID, donor, donation);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, withdrawal);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, donation);
        assertEq(campaign.totalWithdrawn, withdrawal);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), donation - withdrawal);
        assertEq(usdc.balanceOf(fundraiser), withdrawal);
    }

    function testFuzz_ClaimFullRefund(uint64 rawDonation) external {
        uint256 donation = bound(uint256(rawDonation), pawfund.MIN_DONATION(), pawfund.MAX_SUPPORTED_VALUE());
        usdc.mint(donor, donation);
        _donate(CAMPAIGN_ID, donor, donation);

        vm.prank(fundraiser);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalRefunded, donation);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
        assertTrue(pawfund.refundClaimed(CAMPAIGN_ID, donor));
        assertEq(pawfund.refundLiability(CAMPAIGN_ID), 0);
        assertEq(pawfund.totalAllocated(), 0);
    }

    function testFuzz_CancelAfterWithdrawalRefundsEveryDonor(
        uint64 rawFirstDonation,
        uint64 rawSecondDonation,
        uint64 rawWithdrawal
    ) external {
        uint256 min = pawfund.MIN_DONATION();
        uint256 halfMax = pawfund.MAX_SUPPORTED_VALUE() / 2;
        uint256 firstDonation = bound(uint256(rawFirstDonation), min, halfMax);
        uint256 secondDonation = bound(uint256(rawSecondDonation), min, halfMax);
        uint256 withdrawal = bound(uint256(rawWithdrawal), 1, firstDonation + secondDonation);
        usdc.mint(donor, firstDonation);
        usdc.mint(secondDonor, secondDonation);
        uint256 donorStart = usdc.balanceOf(donor);
        uint256 secondDonorStart = usdc.balanceOf(secondDonor);

        _donate(CAMPAIGN_ID, donor, firstDonation);
        _donate(CAMPAIGN_ID, secondDonor, secondDonation);

        vm.startPrank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, withdrawal);
        usdc.approve(address(pawfund), withdrawal);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.stopPrank();

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
        vm.prank(secondDonor);
        pawfund.claimRefund(CAMPAIGN_ID);

        assertEq(usdc.balanceOf(donor), donorStart);
        assertEq(usdc.balanceOf(secondDonor), secondDonorStart);
        assertEq(usdc.balanceOf(fundraiser), 0);
        assertEq(usdc.balanceOf(address(pawfund)), 0);
        assertEq(pawfund.totalAllocated(), 0);
    }
}
