import {
  cookieStorage,
  createConfig,
  createStorage,
  http,
  type Config,
} from "@wagmi/core"
import { baseSepolia } from "viem/chains"

/**
 * Creates a config for rendering one request on the server. `WagmiProvider`
 * writes the visitor's wallet to its config, so sharing one config between
 * requests would show that wallet to other visitors.
 */
export function createServerWagmiConfig(): Config {
  return createConfig({
    chains: [baseSepolia],
    transports: { [baseSepolia.id]: http() },
    storage: createStorage({ storage: cookieStorage }),
    ssr: true,
  })
}
