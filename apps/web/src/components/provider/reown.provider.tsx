"use client"

import { USDC_ADDRESS } from "@/constants/tokens"
import { logout, useGetAuthMe } from "@/features/auth"
import { env } from "@/lib/env"
import { authedQueryKey } from "@/lib/react-query"
import { createServerWagmiConfig } from "@/lib/server-wagmi-config"
import { siweConfig } from "@/lib/siwe-config"
import {
  networks,
  projectId,
  wagmiAdapter,
  wagmiConfig,
} from "@/lib/wagmi-adapter"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import { baseSepolia } from "@reown/appkit/networks"
import type { Metadata as ReownMetadata } from "@reown/appkit/react"
import { createAppKit, useAppKitAccount } from "@reown/appkit/react"
import { QueryClientContext } from "@tanstack/react-query"
import { useContext, useEffect, useState } from "react"
import { cookieToInitialState, WagmiProvider } from "wagmi"

// Set up metadata
const metadata: ReownMetadata = {
  name: "Pawfund Web",
  description: "Web3 based animal donation platform on the EVM network",
  url: env.NEXT_PUBLIC_BASE_URL,
  icons: ["https://avatars.githubusercontent.com/u/179229932"],
}

// Create the modal
createAppKit({
  adapters: [wagmiAdapter],
  metadata,
  projectId,
  networks,
  defaultNetwork: networks[0],
  features: {
    analytics: true,
    email: true,
    reownAuthentication: false,
    socials: ["google", "github", "apple", "x", "discord", "farcaster"],
  },
  themeVariables: {
    "--apkt-accent": "var(--primary)",
  },
  siweConfig: siweConfig,
  tokens: {
    [`eip155:${baseSepolia.id}`]: {
      address: USDC_ADDRESS,
    },
  },
})

function ReownProvider({
  children,
  cookies,
}: {
  children: React.ReactNode
  cookies: string | null
}) {
  const [config] = useState(() =>
    typeof window === "undefined" ? createServerWagmiConfig() : wagmiConfig
  )
  const initialState = cookieToInitialState(config, cookies)

  return (
    <WagmiProvider config={config} initialState={initialState}>
      {children}
    </WagmiProvider>
  )
}

function ReownDisconnectHandler({ children }: { children: React.ReactNode }) {
  const queryClient = useContext(QueryClientContext)

  if (!queryClient) {
    throw new Error(
      "ReownDisconnectHandler must be used within a ReactQueryProvider"
    )
  }

  const { status } = useAppKitAccount()
  const session = useSiweSessionStore((state) => state.session)
  const removeSession = useSiweSessionStore((state) => state.removeSession)

  useEffect(() => {
    if (status === "disconnected" && session) {
      removeSession()
      queryClient.setQueryData(useGetAuthMe.getQueryOptions().queryKey, null)
      queryClient.invalidateQueries({
        queryKey: authedQueryKey(),
      })
      void logout().catch(() => undefined)
    }
  }, [status, session, removeSession, queryClient])

  return <>{children}</>
}

export { ReownDisconnectHandler, ReownProvider }
