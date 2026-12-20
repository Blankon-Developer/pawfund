// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IERC20} from "@openzeppelin-contracts-5.6.1/token/ERC20/IERC20.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundWithdrawTest is PawfundTestBase {
    function setUp() public override {
        super.setUp();
        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function test_FundraiserCanWithdrawBeforeCampaignEnds() external {
        _donate(CAMPAIGN_ID, donor, 500e6);
        uint256 amount = 200e6;

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.Withdrawal(CAMPAIGN_ID, fundraiser, amount, amount);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, amount);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(usdc.balanceOf(fundraiser), amount);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 300e6);
        assertEq(campaign.totalWithdrawn, amount);
        assertEq(campaign.totalDonated, 500e6);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 300e6);
    }

    function test_FundraiserCanWithdrawAfterCampaignEnds() external {
        _donate(CAMPAIGN_ID, donor, 500e6);
        vm.warp(END_AT + 1);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 500e6);

        assertEq(usdc.balanceOf(fundraiser), 500e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 0);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 0);
    }

    function test_DonationsRemainCumulativeAfterWithdrawal() external {
        _donate(CAMPAIGN_ID, donor, 400e6);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 150e6);

        _donate(CAMPAIGN_ID, secondDonor, 100e6);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalDonated, 500e6);
        assertEq(campaign.totalWithdrawn, 150e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 350e6);
    }

    function test_FundraiserCannotWithdrawOtherCampaignFunds() external {
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);
        _donate(CAMPAIGN_ID, donor, 100e6);
        _donate(OTHER_CAMPAIGN_ID, donor, 900e6);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InsufficientBalance.selector, 100e6, 100e6 + 1));
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 100e6 + 1);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.UnauthorizedFundraiser.selector, fundraiser));
        vm.prank(fundraiser);
        pawfund.withdraw(OTHER_CAMPAIGN_ID, 1e6);

        vm.prank(otherFundraiser);
        pawfund.withdraw(OTHER_CAMPAIGN_ID, 900e6);

        assertEq(usdc.balanceOf(otherFundraiser), 900e6);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), 100e6);
        assertEq(usdc.balanceOf(address(pawfund)), 100e6);
    }

    function test_RevertWhen_NonFundraiserWithdraws() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.UnauthorizedFundraiser.selector, stranger));
        vm.prank(stranger);
        pawfund.withdraw(CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_WithdrawingFromUnknownCampaign() external {
        vm.expectRevert(abi.encodeWithSelector(Pawfund.CampaignNotFound.selector, OTHER_CAMPAIGN_ID));
        vm.prank(fundraiser);
        pawfund.withdraw(OTHER_CAMPAIGN_ID, 1e6);
    }

    function test_RevertWhen_WithdrawalIsZero() external {
        vm.expectRevert(Pawfund.ZeroAmount.selector);
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 0);
    }

    function test_RevertWhen_WithdrawalExceedsBalance() external {
        _donate(CAMPAIGN_ID, donor, 100e6);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InsufficientBalance.selector, 100e6, 100e6 + 1));
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 100e6 + 1);
    }

    function test_DirectUSDCTransferIsNotWithdrawable() external {
        vm.prank(donor);
        assertTrue(usdc.transfer(address(pawfund), 75e6));

        assertEq(pawfund.getCampaign(CAMPAIGN_ID).totalDonated, 0);
        assertEq(pawfund.withdrawableBalance(CAMPAIGN_ID), 0);

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InsufficientBalance.selector, 0, 75e6));
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 75e6);
    }

    function test_WithdrawalTransferFailureRollsBackAccounting() external {
        uint256 amount = 100e6;
        _donate(CAMPAIGN_ID, donor, amount);

        vm.mockCallRevert(
            address(usdc),
            abi.encodeWithSelector(IERC20.transfer.selector, fundraiser, amount),
            abi.encode("transfer failed")
        );
        vm.expectRevert();
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, amount);

        Pawfund.Campaign memory campaign = pawfund.getCampaign(CAMPAIGN_ID);
        assertEq(campaign.totalWithdrawn, 0);
        assertEq(pawfund.campaignBalance(CAMPAIGN_ID), amount);
    }
}
