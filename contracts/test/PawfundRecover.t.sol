// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {IAccessControl} from "@openzeppelin-contracts-5.6.1/access/IAccessControl.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

contract PawfundRecoverTest is PawfundTestBase {
    address internal treasury;

    function setUp() public override {
        super.setUp();
        treasury = makeAddr("treasury");
        _createCampaign(CAMPAIGN_ID, fundraiser);
    }

    function test_TotalAllocatedTracksCampaignBalances() external {
        _createCampaign(OTHER_CAMPAIGN_ID, otherFundraiser);
        _donate(CAMPAIGN_ID, donor, 500e6);
        _donate(OTHER_CAMPAIGN_ID, secondDonor, 300e6);
        assertEq(pawfund.totalAllocated(), 800e6);

        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 200e6);
        assertEq(pawfund.totalAllocated(), 600e6);

        vm.startPrank(fundraiser);
        usdc.approve(address(pawfund), 200e6);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.stopPrank();
        assertEq(pawfund.totalAllocated(), 800e6);

        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
        assertEq(pawfund.totalAllocated(), 300e6);
        assertEq(pawfund.totalAllocated(), usdc.balanceOf(address(pawfund)));
        assertEq(pawfund.unallocatedBalance(), 0);
    }

    function test_AdminCanRecoverDirectUSDCTransfer() external {
        _donate(CAMPAIGN_ID, donor, 500e6);
        vm.prank(secondDonor);
        assertTrue(usdc.transfer(address(pawfund), 75e6));

        assertEq(pawfund.unallocatedBalance(), 75e6);

        vm.expectEmit(true, true, false, true, address(pawfund));
        emit Pawfund.TokenRecovered(address(usdc), treasury, 75e6);
        vm.prank(admin);
        pawfund.recoverToken(usdc, treasury, 75e6);

        assertEq(usdc.balanceOf(treasury), 75e6);
        assertEq(pawfund.unallocatedBalance(), 0);
        assertEq(pawfund.getCampaign(CAMPAIGN_ID).balance, 500e6);
        assertEq(usdc.balanceOf(address(pawfund)), 500e6);
    }

    function test_RevertWhen_RecoveringCampaignFunds() external {
        _donate(CAMPAIGN_ID, donor, 500e6);
        vm.prank(secondDonor);
        assertTrue(usdc.transfer(address(pawfund), 75e6));

        vm.expectRevert(abi.encodeWithSelector(Pawfund.InsufficientUnallocatedBalance.selector, 75e6, 75e6 + 1));
        vm.prank(admin);
        pawfund.recoverToken(usdc, treasury, 75e6 + 1);
    }

    function test_AdminCanRecoverOtherTokens() external {
        MockUSDC otherToken = new MockUSDC();
        otherToken.mint(address(pawfund), 42e6);

        vm.prank(admin);
        pawfund.recoverToken(otherToken, treasury, 42e6);

        assertEq(otherToken.balanceOf(treasury), 42e6);
        assertEq(otherToken.balanceOf(address(pawfund)), 0);
    }

    function test_RevertWhen_NonAdminRecoversToken() external {
        bytes32 adminRole = pawfund.DEFAULT_ADMIN_ROLE();

        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, operator, adminRole)
        );
        vm.prank(operator);
        pawfund.recoverToken(usdc, operator, 1);
    }

    function test_RevertWhen_RecoveryRecipientIsZero() external {
        vm.expectRevert(Pawfund.InvalidRecipient.selector);
        vm.prank(admin);
        pawfund.recoverToken(usdc, address(0), 1);
    }

    function test_RevertWhen_RecoveryAmountIsZero() external {
        vm.expectRevert(Pawfund.ZeroAmount.selector);
        vm.prank(admin);
        pawfund.recoverToken(usdc, treasury, 0);
    }
}
