import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { CampaignDetailData } from "../types"

type GetCampaignDetailParams = {
  id: string
}

const getCampaignDetail = async (
  params: GetCampaignDetailParams,
  options?: Omit<ApiClientRequestOptions, "method">
) => {
  const res = await apiClient.get<CampaignDetailData>(
    `/api/campaigns/${encodeURIComponent(params.id)}`,
    options
  )
  return res.data
}

export { getCampaignDetail }
