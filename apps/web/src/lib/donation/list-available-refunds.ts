import "server-only"

import { db } from "@/db"
import { campaigns, donations, refunds } from "@/db/schema"
import type { AvailableRefundData } from "@/features/donation"
import { and, desc, eq, max, notExists, sum } from "drizzle-orm"

/**
 * Lists the cancelled campaigns whose refund a wallet did not claim yet, the
 * latest donation first. `walletAddress` must be checksummed.
 *
 * One claim returns everything the wallet gave to a campaign. The contract
 * decides the real amount: a claim or donation can be missing here until its
 * webhook arrives.
 */
export async function listAvailableRefunds(
  walletAddress: string
): Promise<AvailableRefundData[]> {
  const rows = await db
    .select({
      id: campaigns.id,
      title: campaigns.title,
      amount: sum(donations.amount),
    })
    .from(donations)
    .innerJoin(campaigns, eq(campaigns.id, donations.campaignId))
    .where(
      and(
        eq(donations.donorAddress, walletAddress),
        eq(campaigns.status, "cancelled"),
        notExists(
          db
            .select({ txHash: refunds.txHash })
            .from(refunds)
            .where(
              and(
                eq(refunds.campaignId, donations.campaignId),
                eq(refunds.donorAddress, walletAddress)
              )
            )
        )
      )
    )
    .groupBy(campaigns.id)
    .orderBy(desc(max(donations.donatedAt)), campaigns.id)

  return rows.map(({ id, title, amount }) => ({
    campaign: { id, title },
    amount: amount ?? "0",
  }))
}
