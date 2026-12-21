import {
  getAuthMe,
  getMessage,
  logout,
  useGetAuthMe,
  verifySignature,
} from "@/features/auth"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import { ApiError } from "@/utils/api-error"
import type {
  SIWECreateMessageArgs,
  SIWESession,
  SIWEVerifyMessageArgs,
} from "@reown/appkit-siwe"
import { createSIWEConfig } from "@reown/appkit-siwe"
import { base, baseSepolia } from "viem/chains"
import { authedQueryKey, queryClient } from "./react-query"

const siweConfig = createSIWEConfig({
  getMessageParams: async () => ({
    domain: typeof window !== "undefined" ? window.location.host : "",
    uri: typeof window !== "undefined" ? window.location.origin : "",
    chains: [baseSepolia.id, base.id],
  }),
  createMessage: ({ nonce: message }: SIWECreateMessageArgs) => {
    return message
  },
  getNonce: async (address) => {
    if (!address) {
      throw new Error("Address is required to get nonce.")
    }

    const res = await getMessage({ address })
    if (!res?.message) {
      throw new Error("Failed to retrieve message/nonce from server.")
    }

    return res.message
  },
  getSession: async () => {
    try {
      const authMe = await queryClient.fetchQuery({
        queryKey: useGetAuthMe.getQueryOptions().queryKey,
        queryFn: async () => {
          try {
            return (await getAuthMe()) ?? null
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
              return null
            }
            throw error
          }
        },
        staleTime: 5 * 60 * 1000,
      })

      if (!authMe) {
        useSiweSessionStore.getState().removeSession()
        return null
      }

      useSiweSessionStore.getState().addSession({
        address: authMe.address,
        chainId: authMe.chainId,
        user: {
          name: authMe.name,
          role: authMe.role,
          imageUrl: authMe.imageUrl,
          isNotRegistered: authMe.isNotRegistered,
        },
      })

      return {
        address: authMe.address,
        chainId: authMe.chainId,
      } satisfies SIWESession
    } catch (error) {
      console.error("Error getting SIWE session:", error)
      return null
    }
  },
  verifyMessage: async ({ message, signature }: SIWEVerifyMessageArgs) => {
    try {
      const user = await verifySignature({
        signature,
        message,
      })

      if (!user) {
        throw new Error("Invalid signature.")
      }

      useSiweSessionStore.getState().addSession({
        address: user.address,
        chainId: user.chainId,
        user: {
          name: user.name,
          role: user.role,
          imageUrl: user.imageUrl,
          isNotRegistered: user.isNotRegistered,
        },
      })

      queryClient.setQueryData(useGetAuthMe.getQueryOptions().queryKey, user)
      queryClient.invalidateQueries({
        queryKey: authedQueryKey(),
      })

      return true
    } catch (error) {
      console.error("Error verifying SIWE message:", error)
      return false
    }
  },
  signOut: async () => {
    try {
      await logout()
      useSiweSessionStore.getState().removeSession()
      queryClient.setQueryData(useGetAuthMe.getQueryOptions().queryKey, null)
      queryClient.invalidateQueries({
        queryKey: authedQueryKey(),
      })
      return true
    } catch (error) {
      console.error("Error signing out:", error)
      return false
    }
  },
})

export { siweConfig }
