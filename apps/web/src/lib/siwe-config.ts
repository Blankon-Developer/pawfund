import {
  getMessage,
  logout,
  useGetAuthMe,
  verifySignature,
} from "@/features/auth"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import { createAuthenticationAdapter } from "@rainbow-me/rainbowkit"
import { isUserDisconnecting } from "./auth-status"
import { authedQueryKey, queryClient } from "./react-query"

const authMeKey = useGetAuthMe.getQueryOptions().queryKey

/** Ends the session, here and on the server. */
async function signOut() {
  if (!queryClient.getQueryData(authMeKey)) return

  useSiweSessionStore.getState().removeSession()
  queryClient.setQueryData(authMeKey, null)

  try {
    await logout()
    // Only now, or the refetch would still find the old session.
    queryClient.invalidateQueries({ queryKey: authedQueryKey() })
  } catch (error) {
    console.error("Error signing out:", error)
  }
}

const siweAdapter = createAuthenticationAdapter<string>({
  // The server puts the nonce in the message, but it needs the address, which
  // RainbowKit only passes to `createMessage`.
  getNonce: async () => "server",
  createMessage: async ({ address }) => {
    const res = await getMessage({ address })
    if (!res?.message) {
      throw new Error("Failed to retrieve message from server.")
    }
    return res.message
  },
  verify: async ({ message, signature }) => {
    try {
      const user = await verifySignature({ signature, message })
      if (!user) {
        throw new Error("Invalid signature.")
      }

      const { address, chainId, ...profile } = user
      useSiweSessionStore
        .getState()
        .addSession({ address, chainId, user: profile })
      queryClient.setQueryData(authMeKey, user)
      queryClient.invalidateQueries({ queryKey: authedQueryKey() })

      return true
    } catch (error) {
      console.error("Error verifying SIWE message:", error)
      return false
    }
  },
  signOut: async () => {
    // RainbowKit calls this whenever the wallet goes away. A wallet that locks
    // itself, as Brave Wallet does after a few minutes, reports no accounts and
    // looks disconnected too, so only follow a disconnect that the user asked
    // for. `WalletModalProvider` handles a change to another wallet.
    if (isUserDisconnecting(queryClient)) await signOut()
  },
})

export { signOut, siweAdapter }
