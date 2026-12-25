import type { AuthenticationStatus } from "@rainbow-me/rainbowkit"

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
