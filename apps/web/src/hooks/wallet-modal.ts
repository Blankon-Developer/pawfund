"use client"

import {
  useAccountModal,
  useChainModal,
  useConnectModal,
} from "@rainbow-me/rainbowkit"
import { useAccount, useConfig, useSwitchChain } from "wagmi"

/** Opens the wallet window that fits the current state of the wallet. */
function useWalletModal() {
  const { openConnectModal } = useConnectModal()
  const { openAccountModal } = useAccountModal()
  const { openChainModal } = useChainModal()
  const { chain, isConnected } = useAccount()
  const { chains } = useConfig()
  const { switchChainAsync } = useSwitchChain()

  /** Connects, signs in, or shows the account, whichever comes next. */
  const open = async () => {
    // The sign-in button does nothing on a network that the app does not use.
    if (isConnected && !chain) {
      if (openChainModal) return openChainModal()
      try {
        await switchChainAsync({ chainId: chains[0].id })
      } catch {
        return
      }
    }

    const openModal = openConnectModal ?? openAccountModal
    openModal?.()
  }

  return {
    open,
    /** The wallet is connected, but its owner did not sign in. */
    needsSignIn: isConnected && !!openConnectModal,
  }
}

export { useWalletModal }
