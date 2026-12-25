import "server-only"

import type { CampaignReportInput } from "@/constants/campaign-report"
import { db } from "@/db"
import { campaignReports, campaigns } from "@/db/schema"
import { eq } from "drizzle-orm"
import { isPublicCampaign } from "./is-public-campaign"

type CreateCampaignReportResult =
  "created" | "campaign-not-found" | "own-campaign" | "already-reported"

/** Saves a report. Each user can report a campaign once. */
export async function createCampaignReport(
  reporterId: string,
  campaignId: string,
  { reason, details }: CampaignReportInput
): Promise<CreateCampaignReportResult> {
  if (!(await isPublicCampaign(campaignId))) return "campaign-not-found"

  const [campaign] = await db
    .select({ fundraiserId: campaigns.fundraiserId })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1)
  if (campaign.fundraiserId === reporterId) return "own-campaign"

  const inserted = await db
    .insert(campaignReports)
    .values({ campaignId, reporterId, reason, details })
    .onConflictDoNothing()
    .returning({ id: campaignReports.id })

  return inserted.length > 0 ? "created" : "already-reported"
}
