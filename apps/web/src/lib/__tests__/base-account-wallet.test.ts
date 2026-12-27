import { connect, createConfig, disconnect, reconnect } from "@wagmi/core"
import { baseAccount } from "@wagmi/connectors"
import { expect, test } from "bun:test"
import { http } from "viem"
import { baseSepolia } from "viem/chains"
import { reconnectWithoutPopup } from "../base-account-wallet"

const wallet = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"

function setup() {
  const methods: string[] = []
  const listeners = new Map<string, Set<unknown>>()
  const provider = {
    request: async ({ method }: { method: string }) => {
      methods.push(method)
      if (method === "eth_accounts") return [wallet]
      if (method === "eth_chainId") return "0x14a34"
      if (method === "wallet_connect") {
        return { accounts: [{ address: wallet }], chainIds: ["0x14a34"] }
      }
      throw new Error(`Unexpected ${method}`)
    },
    on: (event: string, listener: unknown) => {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener))
    },
    removeListener: (event: string, listener: unknown) => {
      listeners.get(event)?.delete(listener)
    },
    disconnect: () => {},
  }
  const createBaseAccount = baseAccount()
  const config = createConfig({
    chains: [baseSepolia],
    transports: { [baseSepolia.id]: http() },
    storage: null,
    connectors: [
      reconnectWithoutPopup((parameters) => ({
        ...createBaseAccount(parameters),
        getProvider: async () => provider as never,
      })),
    ],
  })
  const countListeners = () =>
    [...listeners.values()].reduce((total, set) => total + set.size, 0)
  return { config, methods, countListeners }
}

test("reconnects with the saved account, without a popup", async () => {
  const { config, methods, countListeners } = setup()

  await reconnect(config)

  expect(config.state.status).toBe("connected")
  expect([...config.state.connections.values()][0]).toMatchObject({
    accounts: [wallet],
    chainId: baseSepolia.id,
  })
  expect(methods).not.toContain("wallet_connect")
  expect(countListeners()).toBe(3)

  await disconnect(config)
  expect(countListeners()).toBe(0)
})

test("asks the wallet when the user connects", async () => {
  const { config, methods } = setup()

  await connect(config, { connector: config.connectors[0] })

  expect(methods).toContain("wallet_connect")
})
