import "server-only"

import { db } from "@/db"
import { campaigns, users } from "@/db/schema"
import type { CampaignCancelledEvent } from "@/lib/pawfund/webhook"
import { and, eq, inArray } from "drizzle-orm"

/**
 * Marks a campaign as cancelled after its `CampaignCancelled` event.
 *
 * Only counts when the saved fundraiser cancelled it, because anyone can
 * register any id on the contract. Includes `pending` campaigns, so that a
 * `CampaignCreated` event that arrives late does not make it active. Returns
 * whether the status changed.
 */
export async function cancelCampaign(
  event: CampaignCancelledEvent
): Promise<boolean> {
  const cancelled = await db
    .update(campaigns)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(campaigns.id, event.campaignId),
        inArray(campaigns.status, ["pending", "active"]),
        inArray(
          campaigns.fundraiserId,
          db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.walletAddress, event.fundraiser))
        )
      )
    )
    .returning({ id: campaigns.id })

  return cancelled.length > 0
}
