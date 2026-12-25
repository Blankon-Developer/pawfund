import { getAvailableRefunds } from "@/features/donation/_shared/api"
import { authedQueryKey } from "@/lib/react-query"
import { queryOptions, useQuery } from "@tanstack/react-query"

const getAvailableRefundsQueryOptions = () =>
  queryOptions({
    queryKey: authedQueryKey(["get-available-refunds"]),
    queryFn: getAvailableRefunds,
    // Cancelled campaigns arrive in the background.
    staleTime: 0,
  })

const useGetAvailableRefunds = () => useQuery(getAvailableRefundsQueryOptions())

export { getAvailableRefundsQueryOptions, useGetAvailableRefunds }
