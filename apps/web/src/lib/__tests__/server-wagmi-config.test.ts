import { cookieToInitialState, hydrate } from "@wagmi/core"
import { expect, test } from "bun:test"
import { createServerWagmiConfig } from "../server-wagmi-config"

const wallet = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const cookie = `wagmi.store=${JSON.stringify({
  state: {
    connections: {
      __type: "Map",
      value: [
        [
          "connector",
          {
            accounts: [wallet],
            chainId: 84532,
            connector: { id: "test", name: "Test", type: "injected", uid: "1" },
          },
        ],
      ],
    },
    chainId: 84532,
    current: "connector",
  },
  version: 2,
})}`

function render(cookies: string | null) {
  const config = createServerWagmiConfig()
  hydrate(config, {
    initialState: cookieToInitialState(config, cookies),
    reconnectOnMount: true,
  })
  return [...config.state.connections.values()].flatMap((c) => [...c.accounts])
}

test("a request does not see the wallet of another visitor", () => {
  expect(render(cookie)).toEqual([wallet])
  expect(render(null)).toEqual([])
})
