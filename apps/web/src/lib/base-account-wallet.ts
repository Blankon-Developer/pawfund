import type { Wallet } from "@rainbow-me/rainbowkit"
import { baseAccount } from "@rainbow-me/rainbowkit/wallets"
import type { CreateConnectorFn } from "wagmi"

type Provider = {
  request: (args: { method: string; params?: unknown }) => Promise<unknown>
  on: (...args: unknown[]) => unknown
  removeListener: (...args: unknown[]) => unknown
}

/** Answers `wallet_connect` with the saved account instead of a popup. */
function withSavedAccount(provider: Provider): Provider {
  return {
    on: provider.on.bind(provider),
    removeListener: provider.removeListener.bind(provider),
    request: async (args) => {
      if (args.method !== "wallet_connect") return provider.request(args)

      const accounts = (await provider.request({
        method: "eth_accounts",
      })) as string[]
      const chainId = await provider.request({ method: "eth_chainId" })
      return {
        accounts: accounts.map((address) => ({ address })),
        chainIds: [chainId],
      }
    },
  }
}

/**
 * wagmi reconnects when a page loads. Its Base Account connector then asks for
 * a new connection, which opens a popup that browsers block. Later versions of
 * wagmi fix this, but RainbowKit does not support them yet.
 */
export function reconnectWithoutPopup(
  createConnector: CreateConnectorFn
): CreateConnectorFn {
  return (config) => {
    const connector = createConnector(config)
    const connect = connector.connect as (
      this: unknown,
      parameters?: { isReconnecting?: boolean }
    ) => Promise<never>

    return {
      ...connector,
      async connect(parameters) {
        if (!parameters?.isReconnecting) return connect.call(this, parameters)

        const provider = (await this.getProvider()) as Provider
        // The connector keeps its own event listeners, so let it connect as
        // usual and only change the provider that it talks to.
        return connect.call(
          { ...this, getProvider: async () => withSavedAccount(provider) },
          parameters
        )
      },
    }
  }
}

/** RainbowKit's Base Account, without a popup on every page load. */
export const baseAccountWallet = (
  options: Parameters<typeof baseAccount>[0]
): Wallet => {
  const wallet = baseAccount(options)
  return {
    ...wallet,
    createConnector: (walletDetails) =>
      reconnectWithoutPopup(wallet.createConnector(walletDetails)),
  }
}
