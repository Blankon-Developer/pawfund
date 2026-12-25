import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { CampaignDonationData } from "../types"

type GetCampaignDonationsParams = {
  campaignId: string
  page?: number
  pageSize?: number
}

const getCampaignDonations = async (
  { campaignId, ...params }: GetCampaignDonationsParams,
  options?: Omit<ApiClientRequestOptions, "method" | "params">
) => {
  const res = await apiClient.get<CampaignDonationData[]>(
    `/api/campaigns/${encodeURIComponent(campaignId)}/donations`,
    { ...options, params }
  )
  return { donations: res.data, pagination: res.pagination }
}

export { getCampaignDonations }
