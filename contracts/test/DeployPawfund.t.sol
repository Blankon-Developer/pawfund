// SPDX-License-Identifier: MIT
pragma solidity 0.8.37;

import {Test} from "forge-std-1.16.2/src/Test.sol";

import {DeployPawfund} from "../script/DeployPawfund.s.sol";
import {Pawfund} from "../src/Pawfund.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";

contract DeployPawfundTest is Test {
    address internal constant BASE_SEPOLIA_USDC = 0x036CbD53842c5426634e7929541eC2318f3dCF7e;

    DeployPawfund internal deployment;

    function setUp() external {
        deployment = new DeployPawfund();
    }

    function test_UsesCanonicalBaseMainnetUSDC() external view {
        assertEq(deployment.usdcForChain(8453), 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913);
    }

    function test_UsesCanonicalBaseSepoliaUSDC() external view {
        assertEq(deployment.usdcForChain(84532), BASE_SEPOLIA_USDC);
    }

    function test_RevertWhen_ChainIsUnsupported() external {
        vm.expectRevert(abi.encodeWithSelector(DeployPawfund.UnsupportedChain.selector, 1));
        deployment.usdcForChain(1);
    }

    function test_RunDeploysWithConfiguredRoles() external {
        address admin = makeAddr("admin");
        address operator = makeAddr("operator");

        vm.chainId(84532);
        vm.etch(BASE_SEPOLIA_USDC, address(new MockUSDC()).code);
        vm.setEnv("PAWFUND_ADMIN", vm.toString(admin));
        vm.setEnv("PAWFUND_OPERATOR", vm.toString(operator));
        vm.setEnv("PAWFUND_ADMIN_TRANSFER_DELAY", "3600");

        Pawfund pawfund = deployment.run();

        assertEq(address(pawfund.usdc()), BASE_SEPOLIA_USDC);
        assertEq(pawfund.defaultAdmin(), admin);
        assertEq(pawfund.defaultAdminDelay(), 3600);
        assertTrue(pawfund.hasRole(pawfund.OPERATOR_ROLE(), operator));
        assertFalse(pawfund.hasRole(pawfund.OPERATOR_ROLE(), admin));
    }
}
