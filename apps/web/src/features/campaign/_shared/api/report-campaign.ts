import type { CampaignReportInput } from "@/constants/campaign-report"
import { apiClient } from "@/lib/api-client"

type ReportCampaignParams = CampaignReportInput & { campaignId: string }

const reportCampaign = async ({
  campaignId,
  ...body
}: ReportCampaignParams) => {
  await apiClient.post<null, CampaignReportInput>(
    `/api/campaigns/${encodeURIComponent(campaignId)}/reports`,
    body
  )
}

export { reportCampaign }
