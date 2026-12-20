import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { CampaignDetailData } from "../types"

type GetCampaignDetailParams = {
  address: string
}

const getCampaignDetail = async (
  params: GetCampaignDetailParams,
  options?: Omit<ApiClientRequestOptions, "method">
) => {
  const res = await apiClient.get<CampaignDetailData>(
    `/campaigns/${params.address}`,
    options
  )
  return res.data
}

export { getCampaignDetail }
