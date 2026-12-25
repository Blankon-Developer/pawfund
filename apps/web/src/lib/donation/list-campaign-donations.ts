import "server-only"

import { db } from "@/db"
import { donations } from "@/db/schema"
import type { CampaignDonationData } from "@/features/campaign"
import { isPublicCampaign, toUsdc } from "@/lib/campaign"
import { paginate, type PaginationInput } from "@/lib/pagination"
import type { Pagination } from "@/types/api.types"
import { desc, eq } from "drizzle-orm"

/**
 * Lists a campaign's donations, newest first. A `page` past the end returns
 * the last page.
 *
 * Returns `null` when the campaign is not public.
 */
export async function listCampaignDonations(
  campaignId: string,
  page: PaginationInput
): Promise<{
  donations: CampaignDonationData[]
  pagination: Pagination
} | null> {
  if (!(await isPublicCampaign(campaignId))) return null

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
