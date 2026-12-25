import "server-only"

import { campaigns } from "@/db/schema"
import type { FundraiserCampaignStatus } from "@/features/campaign"
import { and, asc, desc, eq, gt, lte, sql, type SQL } from "drizzle-orm"
import type { CampaignSortBy } from "./schema"

export function getStatusCondition(
  status: FundraiserCampaignStatus,
  now: Date
): SQL | undefined {
  switch (status) {
    case "active":
      return and(eq(campaigns.status, "active"), gt(campaigns.endAt, now))
    case "completed":
      return and(eq(campaigns.status, "active"), lte(campaigns.endAt, now))
    default:
      return eq(campaigns.status, status)
  }
}

// Every order ends with a unique column, so pages never overlap.
const newestFirst = [desc(campaigns.createdAt), desc(campaigns.id)]
export const campaignOrderBy: Record<CampaignSortBy, SQL[]> = {
  newest: newestFirst,
  oldest: [asc(campaigns.createdAt), asc(campaigns.id)],
  "close-to-goal": [
    sql`${campaigns.raisedAmount}::numeric / ${campaigns.goalAmount} desc`,
    ...newestFirst,
  ],
  "most-donated": [desc(campaigns.donorCount), ...newestFirst],
}
