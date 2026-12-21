"use client"

import { authedQueryKey, QueryConfig } from "@/lib/react-query"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import { ApiError } from "@/utils/api-error"
import { queryOptions } from "@tanstack/react-query"
import { useEffect } from "react"
import { useQuery } from "wagmi/query"
import { getAuthMe } from "../api/get-auth-me"

const getQueryOptions = () =>
  queryOptions({
    queryKey: authedQueryKey(["auth", "auth-me"]),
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
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 30 * (60 * 1000), // 30 Minutes
  })

type UseGetAuthMeOptions = {
  queryConfig?: QueryConfig<typeof getQueryOptions>
}

const useGetAuthMeRoot = ({ queryConfig }: UseGetAuthMeOptions = {}) => {
  const addSession = useSiweSessionStore((state) => state.addSession)
  const removeSession = useSiweSessionStore((state) => state.removeSession)

  const query = useQuery({
    ...getQueryOptions(),
    ...queryConfig,
  })

  useEffect(() => {
    if (query.data) {
      addSession({
        address: query.data.address,
        chainId: query.data.chainId,
        user: {
          name: query.data.name,
          role: query.data.role,
          imageUrl: query.data.imageUrl,
          isNotRegistered: query.data.isNotRegistered,
        },
      })
    } else if (query.data === null) {
      removeSession()
    }
  }, [query.data, addSession, removeSession])

  const isRegistered = !!query.data?.role

  return {
    ...query,
    isRegistered,
  }
}

export const useGetAuthMe = Object.assign(useGetAuthMeRoot, {
  getQueryOptions,
})
