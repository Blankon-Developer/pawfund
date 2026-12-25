import "server-only"

import { db } from "@/db"
import { campaigns, users, withdrawals } from "@/db/schema"
import type { WithdrawalEvent } from "@/lib/pawfund/webhook"
import { and, eq } from "drizzle-orm"

/**
 * Saves a `Withdrawal` event. Only counts when the saved fundraiser made it,
 * because anyone can register any id on the contract.
 *
 * Safe to call again for the same event. Returns whether the withdrawal was
 * new.
 */
export async function recordWithdrawal(
  event: WithdrawalEvent
): Promise<boolean> {
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .innerJoin(users, eq(users.id, campaigns.fundraiserId))
    .where(
      and(
        eq(campaigns.id, event.campaignId),
        eq(users.walletAddress, event.fundraiser)
      )
    )
    .limit(1)
  if (!campaign) return false

  const inserted = await db
    .insert(withdrawals)
    .values({
      txHash: event.txHash,
      logIndex: event.logIndex,
      campaignId: event.campaignId,
      amount: event.amount,
      blockNumber: event.blockNumber,
      withdrawnAt: event.withdrawnAt,
    })
    .onConflictDoNothing()
    .returning({ txHash: withdrawals.txHash })

  return inserted.length > 0
}
