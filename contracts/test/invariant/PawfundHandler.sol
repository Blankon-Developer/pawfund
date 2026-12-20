// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std-1.16.2/src/Test.sol";

import {Pawfund} from "../../src/Pawfund.sol";
import {MockUSDC} from "../mocks/MockUSDC.sol";

contract PawfundHandler is Test {
    uint256 internal constant MAX_AMOUNT = 1_000_000e6;
    uint256 internal constant CANCEL_CHANCE_PERCENT = 5;

    Pawfund internal immutable pawfund;
    MockUSDC internal immutable usdc;
    address internal immutable admin;
    address internal immutable recoveryRecipient;
    address internal immutable relayer;

    bytes16[] internal campaignIds;
    address[] internal donors;

    mapping(bytes16 campaignId => uint256 amount) public ghostShortfallFunded;
    mapping(bytes16 campaignId => uint256 count) public ghostDonorCount;
    mapping(bytes16 campaignId => mapping(address donor => bool seen)) internal ghostDonated;

    constructor(
        Pawfund pawfund_,
        MockUSDC usdc_,
        address admin_,
        bytes16[] memory campaignIds_,
        address[] memory donors_
    ) {
        pawfund = pawfund_;
        usdc = usdc_;
        admin = admin_;
        recoveryRecipient = makeAddr("recoveryRecipient");
        relayer = makeAddr("relayer");
        campaignIds = campaignIds_;
        donors = donors_;
    }

    function donate(uint256 campaignSeed, uint256 donorSeed, uint256 amount) external {
        bytes16 campaignId = _campaignId(campaignSeed);
        Pawfund.Campaign memory campaign = pawfund.getCampaign(campaignId);
        // forge-lint: disable-next-line(block-timestamp)
        if (campaign.cancelled || block.timestamp >= campaign.endAt) {
            return;
        }

        address donor = donors[donorSeed % donors.length];
        amount = bound(amount, pawfund.MIN_DONATION(), MAX_AMOUNT);
        usdc.mint(donor, amount);

        vm.startPrank(donor);
        usdc.approve(address(pawfund), amount);
        pawfund.donate(campaignId, amount);
        vm.stopPrank();

        if (!ghostDonated[campaignId][donor]) {
            ghostDonated[campaignId][donor] = true;
            ghostDonorCount[campaignId] += 1;
        }
    }

    function donateFor(uint256 campaignSeed, uint256 donorSeed, uint256 amount) external {
        bytes16 campaignId = _campaignId(campaignSeed);
        Pawfund.Campaign memory campaign = pawfund.getCampaign(campaignId);
        // forge-lint: disable-next-line(block-timestamp)
        if (campaign.cancelled || block.timestamp >= campaign.endAt) {
            return;
        }

        address donor = donors[donorSeed % donors.length];
        amount = bound(amount, pawfund.MIN_DONATION(), MAX_AMOUNT);
        usdc.mint(relayer, amount);

        vm.startPrank(relayer);
        usdc.approve(address(pawfund), amount);
        pawfund.donateFor(campaignId, donor, amount);
        vm.stopPrank();

        if (!ghostDonated[campaignId][donor]) {
            ghostDonated[campaignId][donor] = true;
            ghostDonorCount[campaignId] += 1;
        }
    }

    function withdraw(uint256 campaignSeed, uint256 amount) external {
        bytes16 campaignId = _campaignId(campaignSeed);
        uint256 available = pawfund.withdrawableBalance(campaignId);
        if (available == 0) {
            return;
        }

        amount = bound(amount, 1, available);
        vm.prank(pawfund.getCampaign(campaignId).fundraiser);
        pawfund.withdraw(campaignId, amount);
    }

    function cancel(uint256 campaignSeed, uint256 chanceSeed) external {
        bytes16 campaignId = _campaignId(campaignSeed);
        Pawfund.Campaign memory campaign = pawfund.getCampaign(campaignId);
        if (campaign.cancelled || chanceSeed % 100 >= CANCEL_CHANCE_PERCENT) {
            return;
        }

        uint256 shortfall = campaign.totalWithdrawn;
        uint256 fundraiserBalance = usdc.balanceOf(campaign.fundraiser);
        if (fundraiserBalance < shortfall) {
            usdc.mint(campaign.fundraiser, shortfall - fundraiserBalance);
        }

        vm.startPrank(campaign.fundraiser);
        usdc.approve(address(pawfund), shortfall);
        pawfund.cancelCampaign(campaignId);
        vm.stopPrank();

        ghostShortfallFunded[campaignId] += shortfall;
    }

    function claimRefund(uint256 campaignSeed, uint256 donorSeed) external {
        bytes16 campaignId = _campaignId(campaignSeed);
        address donor = donors[donorSeed % donors.length];
        if (!pawfund.getCampaign(campaignId).cancelled || pawfund.refundableAmount(campaignId, donor) == 0) {
            return;
        }

        vm.prank(donor);
        pawfund.claimRefund(campaignId);
    }

    function transferDirectly(uint256 amount) external {
        amount = bound(amount, 1, MAX_AMOUNT);
        usdc.mint(address(pawfund), amount);
    }

    function recoverUnallocated(uint256 amount) external {
        uint256 available = pawfund.unallocatedBalance();
        if (available == 0) {
            return;
        }

        amount = bound(amount, 1, available);
        vm.prank(admin);
        pawfund.recoverToken(usdc, recoveryRecipient, amount);
    }

    function passTime(uint256 duration) external {
        skip(bound(duration, 0, 1 days));
    }

    function _campaignId(uint256 seed) internal view returns (bytes16) {
        return campaignIds[seed % campaignIds.length];
    }
}
