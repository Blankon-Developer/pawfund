import "server-only"

import { db } from "@/db"
import { campaigns } from "@/db/schema"
import { and, eq, inArray } from "drizzle-orm"

/**
 * `false` for `pending` and `failed` campaigns as well as unknown ids: nothing
 * may reveal the id of a campaign that is not on the contract yet.
 */
export async function isPublicCampaign(campaignId: string): Promise<boolean> {
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(
      and(
        eq(campaigns.id, campaignId),
        inArray(campaigns.status, ["active", "cancelled"])
      )
    )
    .limit(1)

  return !!campaign
}
