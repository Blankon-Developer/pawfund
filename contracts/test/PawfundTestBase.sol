// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std-1.16.2/src/Test.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

abstract contract PawfundTestBase is Test {
    bytes16 internal constant CAMPAIGN_ID = 0x550e8400e29b41d4a716446655440000;
    bytes16 internal constant OTHER_CAMPAIGN_ID = 0x6ba7b8109dad11d180b400c04fd430c8;
    uint256 internal constant START_AT = 1_900_000_000;
    uint256 internal constant GOAL_AMOUNT = 1_000e6;
    uint256 internal constant END_AT = START_AT + 30 days;
    uint256 internal constant DONOR_BALANCE = 10_000e6;
    uint48 internal constant ADMIN_TRANSFER_DELAY = 1 days;

    address internal admin;
    address internal operator;
    address internal fundraiser;
    address internal otherFundraiser;
    address internal donor;
    address internal secondDonor;
    address internal stranger;

    MockUSDC internal usdc;
    Pawfund internal pawfund;

    function setUp() public virtual {
        vm.warp(START_AT);

        admin = makeAddr("admin");
        operator = makeAddr("operator");
        fundraiser = makeAddr("fundraiser");
        otherFundraiser = makeAddr("otherFundraiser");
        donor = makeAddr("donor");
        secondDonor = makeAddr("secondDonor");
        stranger = makeAddr("stranger");

        usdc = new MockUSDC();
        pawfund = new Pawfund(usdc, admin, operator, ADMIN_TRANSFER_DELAY);

        usdc.mint(donor, DONOR_BALANCE);
        usdc.mint(secondDonor, DONOR_BALANCE);
    }

    function _createCampaign(bytes16 campaignId, address campaignFundraiser) internal {
        vm.prank(operator);
        pawfund.createCampaign(campaignId, campaignFundraiser, GOAL_AMOUNT, END_AT);
    }

    function _donate(bytes16 campaignId, address from, uint256 amount) internal {
        vm.startPrank(from);
        usdc.approve(address(pawfund), amount);
        pawfund.donate(campaignId, amount);
        vm.stopPrank();
    }
}
