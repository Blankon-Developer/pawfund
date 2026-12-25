import "server-only"

import { db } from "@/db"
import { campaigns, donations } from "@/db/schema"
import type { CampaignDonationData } from "@/features/campaign"
import { toUsdc } from "@/lib/campaign"
import { paginate, type PaginationInput } from "@/lib/pagination"
import type { Pagination } from "@/types/api.types"
import { and, desc, eq, inArray } from "drizzle-orm"

/**
 * Lists a campaign's donations, newest first. A `page` past the end returns
 * the last page.
 *
 * Returns `null` for `pending` and `failed` campaigns as well as unknown ids:
 * nothing may reveal the id of a campaign that is not on the contract yet.
 */
export async function listCampaignDonations(
  campaignId: string,
  page: PaginationInput
): Promise<{
  donations: CampaignDonationData[]
  pagination: Pagination
} | null> {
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
  if (!campaign) return null

  const where = eq(donations.campaignId, campaignId)
  const { pagination, offset } = paginate(
    page,
    await db.$count(donations, where)
  )

  const rows = await db
    .select()
    .from(donations)
    .where(where)
    .orderBy(
      desc(donations.donatedAt),
      desc(donations.logIndex),
      desc(donations.txHash)
    )
    .limit(pagination.pageSize)
    .offset(offset)

  return {
    donations: rows.map((row) => ({
      id: `${row.txHash}-${row.logIndex}`,
      donorAddress: row.donorAddress,
      amount: toUsdc(row.amount),
      donatedOn: row.donatedAt.toISOString(),
      txHash: row.txHash,
    })),
    pagination,
  }
}
