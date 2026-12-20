// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Vm} from "forge-std-1.16.2/src/Vm.sol";

import {Pawfund} from "../src/Pawfund.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {PawfundTestBase} from "./PawfundTestBase.sol";

/// @dev Pins the raw log layout that webhook consumers decode. Update README.md when this changes.
contract PawfundEventLayoutTest is PawfundTestBase {
    bytes32 internal constant CAMPAIGN_CREATED_TOPIC =
        0x54b88267d5ee35034d67f1aad6c59450c8b5bd1561c46240e9490c16b2abdc3f;
    bytes32 internal constant DONATION_RECEIVED_TOPIC =
        0xdcb3618989129c8f18bc80a0a28ac23c551b2f6e82f90956c59eb5c76d31411d;
    bytes32 internal constant WITHDRAWAL_TOPIC = 0x9dd7b7e41e0c0752279bb9f9c4d8e5a04c96e5b0a4f60f5e863e7807ee05d011;
    bytes32 internal constant CAMPAIGN_CANCELLED_TOPIC =
        0xf2931d898448f8f48e7e450acb59c4f8c58013253ab505df3173f30f3e298428;
    bytes32 internal constant REFUND_CLAIMED_TOPIC = 0xc76135f76b0035560d845ecaf893a6cc11859fbbb3539b267e351d6d615b12d7;
    bytes32 internal constant TOKEN_RECOVERED_TOPIC =
        0x879f92dded0f26b83c3e00b12e0395dc72cfc3077343d1854ed6988edd1f9096;

    /// @dev A `bytes16 indexed` value is left-aligned in its 32-byte topic.
    bytes32 internal constant CAMPAIGN_ID_TOPIC = 0x550e8400e29b41d4a71644665544000000000000000000000000000000000000;

    function test_TopicsMatchEventSelectors() external pure {
        assertEq(CAMPAIGN_CREATED_TOPIC, Pawfund.CampaignCreated.selector);
        assertEq(DONATION_RECEIVED_TOPIC, Pawfund.DonationReceived.selector);
        assertEq(WITHDRAWAL_TOPIC, Pawfund.Withdrawal.selector);
        assertEq(CAMPAIGN_CANCELLED_TOPIC, Pawfund.CampaignCancelled.selector);
        assertEq(REFUND_CLAIMED_TOPIC, Pawfund.RefundClaimed.selector);
        assertEq(TOKEN_RECOVERED_TOPIC, Pawfund.TokenRecovered.selector);
        assertEq(CAMPAIGN_ID_TOPIC, bytes32(CAMPAIGN_ID));
    }

    function test_CampaignLifecycleLogLayout() external {
        vm.recordLogs();
        _createCampaign(CAMPAIGN_ID, fundraiser);
        _assertLog(CAMPAIGN_CREATED_TOPIC, fundraiser, abi.encode(GOAL_AMOUNT, END_AT));

        vm.recordLogs();
        _donate(CAMPAIGN_ID, donor, 300e6);
        _assertLog(DONATION_RECEIVED_TOPIC, donor, abi.encode(300e6, 300e6, 1));

        vm.recordLogs();
        vm.prank(fundraiser);
        pawfund.withdraw(CAMPAIGN_ID, 100e6);
        _assertLog(WITHDRAWAL_TOPIC, fundraiser, abi.encode(100e6, 100e6));

        vm.recordLogs();
        vm.startPrank(fundraiser);
        usdc.approve(address(pawfund), 100e6);
        pawfund.cancelCampaign(CAMPAIGN_ID);
        vm.stopPrank();
        _assertLog(CAMPAIGN_CANCELLED_TOPIC, fundraiser, abi.encode(300e6, 100e6));

        vm.recordLogs();
        vm.prank(donor);
        pawfund.claimRefund(CAMPAIGN_ID);
        _assertLog(REFUND_CLAIMED_TOPIC, donor, abi.encode(300e6, 300e6));
    }

    function test_TokenRecoveredLogLayout() external {
        MockUSDC otherToken = new MockUSDC();
        otherToken.mint(address(pawfund), 5e6);

        vm.recordLogs();
        vm.prank(admin);
        pawfund.recoverToken(otherToken, stranger, 5e6);

        Vm.Log memory log = _lastPawfundLog();
        assertEq(log.topics.length, 3);
        assertEq(log.topics[0], TOKEN_RECOVERED_TOPIC);
        assertEq(log.topics[1], bytes32(uint256(uint160(address(otherToken)))));
        assertEq(log.topics[2], bytes32(uint256(uint160(stranger))));
        assertEq(log.data, abi.encode(5e6));
    }

    function _assertLog(bytes32 topic, address account, bytes memory data) internal view {
        Vm.Log memory log = _lastPawfundLog();
        assertEq(log.topics.length, 3);
        assertEq(log.topics[0], topic);
        assertEq(log.topics[1], CAMPAIGN_ID_TOPIC);
        assertEq(log.topics[2], bytes32(uint256(uint160(account))));
        assertEq(log.data, data);
    }

    function _lastPawfundLog() internal view returns (Vm.Log memory) {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i = logs.length; i > 0; --i) {
            if (logs[i - 1].emitter == address(pawfund)) {
                return logs[i - 1];
            }
        }
        revert("no Pawfund log");
    }
}
