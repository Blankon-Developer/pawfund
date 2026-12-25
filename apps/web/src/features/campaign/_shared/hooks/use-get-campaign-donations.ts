import { publicQueryKey } from "@/lib/react-query"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { getCampaignDonations } from "../api"

type Params = { campaignId: string; pageSize: number }

// Donations arrive in the background.
const staleTime = 0

/** The newest donations of a campaign. */
export function useGetCampaignDonations(params: Params) {
  return useQuery({
    queryKey: publicQueryKey(["get-campaign-donations", params]),
    queryFn: () => getCampaignDonations(params),
    staleTime,
  })
}

/** Every donation of a campaign, loaded page by page. */
export function useGetAllCampaignDonations({
  enabled,
  ...params
}: Params & { enabled: boolean }) {
  return useInfiniteQuery({
    queryKey: publicQueryKey(["get-all-campaign-donations", params]),
    queryFn: ({ pageParam }) =>
      getCampaignDonations({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: ({ pagination }) =>
      pagination && pagination.current < pagination.totalPages
        ? pagination.current + 1
        : undefined,
    // A new donation moves older ones to the next page, so one can repeat.
    select: ({ pages }) => [
      ...new Map(
        pages.flatMap((page) => page.donations).map((item) => [item.id, item])
      ).values(),
    ],
    staleTime,
    enabled,
  })
}
