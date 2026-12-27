import { baseAccountWallet } from "@/lib/base-account-wallet"
import { env } from "@/lib/env"
import { connectorsForWallets, type Wallet } from "@rainbow-me/rainbowkit"
import { injectedWallet, safeWallet } from "@rainbow-me/rainbowkit/wallets"
import { cookieStorage, createStorage } from "@wagmi/core"
import { baseSepolia } from "viem/chains"
import { createConfig, createConnector, http, type Config } from "wagmi"
import { metaMask } from "wagmi/connectors"

const APP_NAME = "Pawfund"
const APP_ICON = "https://avatars.githubusercontent.com/u/179229932"

/**
 * RainbowKit's own MetaMask wallet uses WalletConnect on desktop, which needs a
 * project ID. This one reaches the mobile app through the MetaMask SDK instead.
 */
const metaMaskWallet = (): Wallet => ({
  id: "metaMask",
  name: "MetaMask",
  // Hides this entry when the browser extension announces itself.
  rdns: "io.metamask",
  iconUrl: "/wallets/metamask.svg",
  iconAccent: "#f6851a",
  iconBackground: "#fff",
  downloadUrls: {
    android: "https://play.google.com/store/apps/details?id=io.metamask",
    ios: "https://apps.apple.com/us/app/metamask/id1438144202",
    mobile: "https://metamask.io/download",
    qrCode: "https://metamask.io/download",
    browserExtension: "https://metamask.io/download",
  },
  mobile: { getUri: (uri) => uri },
  qrCode: { getUri: (uri) => uri },
  createConnector: (walletDetails) =>
    createConnector((config) => {
      const connector = metaMask({
        dappMetadata: {
          name: APP_NAME,
          url: env.NEXT_PUBLIC_BASE_URL,
          iconUrl: APP_ICON,
        },
        headless: true, // RainbowKit shows the QR code.
        checkInstallationImmediately: false,
        enableAnalytics: false,
      })(config)

      return {
        ...connector,
        ...walletDetails,
        // RainbowKit asks for the network before connecting, when the MetaMask
        // SDK does not know it yet.
        getChainId: () =>
          connector.getChainId().catch(() => config.chains[0].id),
      }
    }),
})

/** The wallet injected by a browser that does not announce it (EIP-6963). */
const browserWallet = (): Wallet => ({
  ...injectedWallet(),
  hidden: () => !("ethereum" in window),
})

/** Browser only. The server uses `createServerWagmiConfig`. */
export function createBrowserWagmiConfig(): Config {
  return createConfig({
    chains: [baseSepolia],
    transports: { [baseSepolia.id]: http() },
    connectors: connectorsForWallets(
      [
        {
          groupName: "Popular",
          wallets: [
            metaMaskWallet,
            baseAccountWallet,
            safeWallet,
            browserWallet,
          ],
        },
      ],
      {
        appName: APP_NAME,
        appUrl: env.NEXT_PUBLIC_BASE_URL,
        appIcon: APP_ICON,
        // Only WalletConnect wallets use this, and none is listed above.
        projectId: "",
      }
    ),
    storage: createStorage({ storage: cookieStorage }),
    ssr: true,
  })
}
