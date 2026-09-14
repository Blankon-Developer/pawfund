import { publicQueryKey, QueryConfig } from "@/lib/react-query"
import { queryOptions } from "@tanstack/react-query"
import { getCampaignDetail } from "../api"
import { useQuery } from "wagmi/query"

type GetCampaignDetailParams = Parameters<typeof getCampaignDetail>[0]

const getQueryOptions = (params: GetCampaignDetailParams) =>
  queryOptions({
    queryKey: publicQueryKey(["get-campaign-detail", params]),
    queryFn: () => getCampaignDetail(params),
  })

const useGetCampaignDetailRoot = (
  params: GetCampaignDetailParams,
  queryConfig?: QueryConfig<typeof getQueryOptions>
) => {
  return useQuery({
    ...getQueryOptions(params),
    ...queryConfig,
  })
}

export const useGetCampaignDetail = Object.assign(useGetCampaignDetailRoot, {
  getQueryOptions,
})
