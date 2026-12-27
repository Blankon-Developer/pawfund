import type { AuthenticationStatus } from "@rainbow-me/rainbowkit"
import type { QueryClient } from "@tanstack/react-query"

type AuthStatusParams = {
  isPending: boolean
  sessionAddress?: string
  walletAddress?: string
}

/** Whether the session belongs to a wallet other than the connected one. */
export function isOtherWallet(
  sessionAddress: string | undefined,
  walletAddress: string | undefined
) {
  return (
    !!sessionAddress &&
    !!walletAddress &&
    sessionAddress.toLowerCase() !== walletAddress.toLowerCase()
  )
}

/** Whether a disconnect button, also one of RainbowKit, is being handled. */
export function isUserDisconnecting(queryClient: QueryClient) {
  // The key of wagmi's `useDisconnect`.
  return queryClient.isMutating({ mutationKey: ["disconnect"] }) > 0
}

/** The sign-in status of the connected wallet. */
export function getAuthStatus({
  isPending,
  sessionAddress,
  walletAddress,
}: AuthStatusParams): AuthenticationStatus {
  if (isPending) return "loading"
  if (!sessionAddress || isOtherWallet(sessionAddress, walletAddress)) {
    return "unauthenticated"
  }
  return "authenticated"
}
