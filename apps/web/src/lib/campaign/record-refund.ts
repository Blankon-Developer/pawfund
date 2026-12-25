import "server-only"

import { db } from "@/db"
import { campaigns, refunds } from "@/db/schema"
import type { RefundClaimedEvent } from "@/lib/pawfund/webhook"
import { eq } from "drizzle-orm"

/**
 * Saves a `RefundClaimed` event. The campaign's totals stay the same: they copy
 * the contract's `totalDonated` and `donorCount`, which refunds do not change.
 *
 * Safe to call again for the same event. Returns whether the refund was new.
 * Ignores campaigns that are not saved here.
 */
export async function recordRefund(
  event: RefundClaimedEvent
): Promise<boolean> {
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.id, event.campaignId))
    .limit(1)
  if (!campaign) return false

  const inserted = await db
    .insert(refunds)
    .values({
      txHash: event.txHash,
      logIndex: event.logIndex,
      campaignId: event.campaignId,
      donorAddress: event.donor,
      amount: event.amount,
      blockNumber: event.blockNumber,
      refundedAt: event.refundedAt,
    })
    .onConflictDoNothing()
    .returning({ txHash: refunds.txHash })

  return inserted.length > 0
}
