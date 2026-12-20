// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std-1.16.2/src/Test.sol";

import {Pawfund} from "../../src/Pawfund.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";
import {PawfundHandler} from "./PawfundHandler.sol";

contract PawfundInvariantTest is Test {
    uint256 internal constant START_AT = 1_900_000_000;
    uint256 internal constant GOAL_AMOUNT = 1_000e6;
    uint256 internal constant CAMPAIGN_COUNT = 3;
    uint256 internal constant DONOR_COUNT = 4;

    MockUSDC internal usdc;
    Pawfund internal pawfund;
    PawfundHandler internal handler;
    bytes16[] internal campaignIds;

    function setUp() external {
        vm.warp(START_AT);

        address admin = makeAddr("admin");
        address operator = makeAddr("operator");
        usdc = new MockUSDC();
        pawfund = new Pawfund(usdc, admin, operator, 1 days);

        for (uint256 i = 0; i < CAMPAIGN_COUNT; ++i) {
            bytes16 campaignId = bytes16(uint128(i + 1));
            address fundraiser = makeAddr(string.concat("fundraiser", vm.toString(i)));
            campaignIds.push(campaignId);

            vm.prank(operator);
            pawfund.createCampaign(campaignId, fundraiser, GOAL_AMOUNT, START_AT + (i + 1) * 7 days);
        }

        address[] memory donors = new address[](DONOR_COUNT);
        for (uint256 i = 0; i < DONOR_COUNT; ++i) {
            donors[i] = makeAddr(string.concat("donor", vm.toString(i)));
        }

        handler = new PawfundHandler(pawfund, usdc, admin, campaignIds, donors);
        targetContract(address(handler));
    }

    function invariant_ContractHoldsAllAllocatedUSDC() external view {
        assertGe(usdc.balanceOf(address(pawfund)), pawfund.totalAllocated());
    }

    function invariant_TotalAllocatedEqualsSumOfCampaignBalances() external view {
        uint256 sum;
        for (uint256 i = 0; i < campaignIds.length; ++i) {
            sum += pawfund.campaignBalance(campaignIds[i]);
        }
        assertEq(pawfund.totalAllocated(), sum);
    }

    function invariant_CampaignLedgerBalances() external view {
        for (uint256 i = 0; i < campaignIds.length; ++i) {
            bytes16 campaignId = campaignIds[i];
            Pawfund.Campaign memory campaign = pawfund.getCampaign(campaignId);
            assertEq(
                pawfund.campaignBalance(campaignId) + campaign.totalWithdrawn + campaign.totalRefunded,
                campaign.totalDonated + handler.ghostShortfallFunded(campaignId)
            );
        }
    }

    function invariant_CancelledCampaignsCoverRefunds() external view {
        for (uint256 i = 0; i < campaignIds.length; ++i) {
            bytes16 campaignId = campaignIds[i];
            Pawfund.Campaign memory campaign = pawfund.getCampaign(campaignId);
            if (campaign.cancelled) {
                assertEq(pawfund.campaignBalance(campaignId), pawfund.refundLiability(campaignId));
                assertEq(pawfund.withdrawableBalance(campaignId), 0);
            }
        }
    }

    function invariant_DonorCountMatchesDistinctDonors() external view {
        for (uint256 i = 0; i < campaignIds.length; ++i) {
            bytes16 campaignId = campaignIds[i];
            assertEq(pawfund.getCampaign(campaignId).donorCount, handler.ghostDonorCount(campaignId));
        }
    }
}
