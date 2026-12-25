import "server-only"

import { db } from "@/db"
import { campaigns, donations, refunds } from "@/db/schema"
import type { MyDonationData, MyDonationStatus } from "@/features/donation"
import { paginate, type PaginationInput } from "@/lib/pagination"
import type { Pagination } from "@/types/api.types"
import { desc, eq, sql } from "drizzle-orm"
import { unionAll } from "drizzle-orm/pg-core"

/**
 * Lists the donations that a wallet made and the refunds it claimed, newest
 * first. `walletAddress` must be checksummed.
 *
 * A `page` past the end returns the last page.
 */
export async function listSupporterDonations(
  walletAddress: string,
  page: PaginationInput
): Promise<{ donations: MyDonationData[]; pagination: Pagination }> {
  const isDonor = eq(donations.donorAddress, walletAddress)
  const isRefunded = eq(refunds.donorAddress, walletAddress)

  const [donationCount, refundCount] = await Promise.all([
    db.$count(donations, isDonor),
    db.$count(refunds, isRefunded),
  ])
  const { pagination, offset } = paginate(page, donationCount + refundCount)

  const entries = unionAll(
    db
      .select({
        status: sql<MyDonationStatus>`'success'`.as("entry_status"),
        txHash: donations.txHash,
        logIndex: donations.logIndex,
        campaignId: donations.campaignId,
        amount: donations.amount,
        happenedAt: donations.donatedAt,
      })
      .from(donations)
      .where(isDonor),
    db
      .select({
        status: sql<MyDonationStatus>`'refund'`.as("entry_status"),
        txHash: refunds.txHash,
        logIndex: refunds.logIndex,
        campaignId: refunds.campaignId,
        amount: refunds.amount,
        happenedAt: refunds.refundedAt,
      })
      .from(refunds)
      .where(isRefunded)
  ).as("entries")

  const rows = await db
    .select({
      status: entries.status,
      txHash: entries.txHash,
      logIndex: entries.logIndex,
      amount: entries.amount,
      happenedAt: entries.happenedAt,
      campaign: { id: campaigns.id, title: campaigns.title },
    })
    .from(entries)
    .innerJoin(campaigns, eq(campaigns.id, entries.campaignId))
    .orderBy(
      desc(entries.happenedAt),
      desc(entries.logIndex),
      desc(entries.txHash)
    )
    .limit(pagination.pageSize)
    .offset(offset)

  return {
    donations: rows.map((row) => ({
      id: `${row.txHash}-${row.logIndex}`,
      amount: row.amount.toString(),
      status: row.status,
      campaign: row.campaign,
      donatedOn: row.happenedAt.toISOString(),
      txHash: row.txHash,
    })),
    pagination,
  }
}
