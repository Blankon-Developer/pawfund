import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { CampaignWithdrawalData } from "../types"

type GetCampaignWithdrawalsParams = {
  campaignId: string
  page?: number
  pageSize?: number
}

const getCampaignWithdrawals = async (
  { campaignId, ...params }: GetCampaignWithdrawalsParams,
  options?: Omit<ApiClientRequestOptions, "method" | "params">
) => {
  const res = await apiClient.get<CampaignWithdrawalData[]>(
    `/api/campaigns/${encodeURIComponent(campaignId)}/withdrawals`,
    { ...options, params }
  )
  return { withdrawals: res.data, pagination: res.pagination }
}

export { getCampaignWithdrawals }
