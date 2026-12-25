import { publicQueryKey } from "@/lib/react-query"
import { useInfiniteQuery } from "@tanstack/react-query"
import { getCampaignWithdrawals } from "../api"

type Params = { campaignId: string; pageSize: number }

/** The withdrawals of a campaign, loaded page by page. */
export function useGetCampaignWithdrawals(params: Params) {
  return useInfiniteQuery({
    queryKey: publicQueryKey(["get-campaign-withdrawals", params]),
    queryFn: ({ pageParam }) =>
      getCampaignWithdrawals({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }) =>
      pagination && pagination.current < pagination.totalPages
        ? pagination.current + 1
        : undefined,
    // A new withdrawal moves older ones to the next page, so one can repeat.
    select: ({ pages }) => [
      ...new Map(
        pages.flatMap((page) => page.withdrawals).map((item) => [item.id, item])
      ).values(),
    ],
    // Withdrawals arrive in the background.
    staleTime: 0,
  })
}
