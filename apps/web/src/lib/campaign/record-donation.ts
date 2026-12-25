import "server-only"

import { db } from "@/db"
import { campaigns, donations } from "@/db/schema"
import type { DonationReceivedEvent } from "@/lib/pawfund/webhook"
import { and, eq, lt } from "drizzle-orm"

/**
 * Saves a `DonationReceived` event and updates the campaign's totals.
 *
 * Safe to call again for the same event, and in any order. Returns whether the
 * donation was new. Ignores campaigns that are not saved here.
 */
export async function recordDonation(
  event: DonationReceivedEvent
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.id, event.campaignId))
      .limit(1)
    if (!campaign) return false

    const inserted = await tx
      .insert(donations)
      .values({
        txHash: event.txHash,
        logIndex: event.logIndex,
        campaignId: event.campaignId,
        donorAddress: event.donor,
        amount: event.amount,
        blockNumber: event.blockNumber,
        donatedAt: event.donatedAt,
      })
      .onConflictDoNothing()
      .returning({ txHash: donations.txHash })
    if (inserted.length === 0) return false

    // The event holds the contract's own totals. They only grow, so a smaller
    // total belongs to an older event that arrived late.
    await tx
      .update(campaigns)
      .set({
        raisedAmount: event.totalDonated,
        donorCount: Number(event.donorCount),
      })
      .where(
        and(
          eq(campaigns.id, event.campaignId),
          lt(campaigns.raisedAmount, event.totalDonated)
        )
      )

    return true
  })
}
