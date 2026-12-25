"use client"

import "@rainbow-me/rainbowkit/styles.css"

import { useGetAuthMe } from "@/features/auth"
import { getAuthStatus, isOtherWallet } from "@/lib/auth-status"
import { createServerWagmiConfig } from "@/lib/server-wagmi-config"
import { siweAdapter } from "@/lib/siwe-config"
import { createBrowserWagmiConfig } from "@/lib/wagmi-config"
import {
  cssStringFromTheme,
  darkTheme,
  lightTheme,
  RainbowKitAuthenticationProvider,
  RainbowKitProvider,
} from "@rainbow-me/rainbowkit"
import { useEffect, useState } from "react"
import { cookieToInitialState, useAccount, WagmiProvider } from "wagmi"

const accent = {
  accentColor: "var(--primary)",
  accentColorForeground: "var(--primary-foreground)",
}
const fonts = { body: "var(--font-sans)" }

// Follows the class that next-themes sets, so the server needs no theme.
const themeCss = `
:root { ${cssStringFromTheme({ ...lightTheme(accent), fonts })} }
.dark { ${cssStringFromTheme({ ...darkTheme(accent), fonts })} }
`

function WalletProvider({
  children,
  cookies,
}: {
  children: React.ReactNode
  cookies: string | null
}) {
  const [config] = useState(() =>
    typeof window === "undefined"
      ? createServerWagmiConfig()
      : createBrowserWagmiConfig()
  )
  const initialState = cookieToInitialState(config, cookies)

  return (
    <WagmiProvider config={config} initialState={initialState}>
      {children}
    </WagmiProvider>
  )
}

/** The wallet modal and the sign-in. Needs `WalletProvider` and React Query. */
function WalletModalProvider({ children }: { children: React.ReactNode }) {
  const { address, status } = useAccount()
  const { data: user, isPending } = useGetAuthMe()

  // RainbowKit signs out when the wallet changes while the page is open. This
  // covers a wallet that is gone or different when the page loads.
  const isStale =
    !!user &&
    (status === "disconnected" ||
      (status === "connected" && isOtherWallet(user.address, address)))

  useEffect(() => {
    if (isStale) void siweAdapter.signOut()
  }, [isStale])

  return (
    <RainbowKitAuthenticationProvider
      adapter={siweAdapter}
      status={getAuthStatus({
        isPending,
        sessionAddress: user?.address,
        walletAddress: address,
      })}
    >
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      <RainbowKitProvider theme={null} appInfo={{ appName: "Pawfund" }}>
        {children}
      </RainbowKitProvider>
    </RainbowKitAuthenticationProvider>
  )
}

export { WalletModalProvider, WalletProvider }
