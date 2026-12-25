import "server-only"

import { db } from "@/db"
import { withdrawals } from "@/db/schema"
import type { CampaignWithdrawalData } from "@/features/campaign"
import { paginate, type PaginationInput } from "@/lib/pagination"
import type { Pagination } from "@/types/api.types"
import { desc, eq } from "drizzle-orm"
import { isPublicCampaign } from "./is-public-campaign"
import { toUsdc } from "./usdc"

/**
 * Lists the withdrawals of a campaign, newest first. A `page` past the end
 * returns the last page.
 *
 * Returns `null` when the campaign is not public.
 */
export async function listCampaignWithdrawals(
  campaignId: string,
  page: PaginationInput
): Promise<{
  withdrawals: CampaignWithdrawalData[]
  pagination: Pagination
} | null> {
  if (!(await isPublicCampaign(campaignId))) return null

  const where = eq(withdrawals.campaignId, campaignId)
  const { pagination, offset } = paginate(
    page,
    await db.$count(withdrawals, where)
  )

  const rows = await db
    .select()
    .from(withdrawals)
    .where(where)
    .orderBy(
      desc(withdrawals.withdrawnAt),
      desc(withdrawals.logIndex),
      desc(withdrawals.txHash)
    )
    .limit(pagination.pageSize)
    .offset(offset)

  return {
    withdrawals: rows.map((row) => ({
      id: `${row.txHash}-${row.logIndex}`,
      amount: toUsdc(row.amount),
      withdrawnOn: row.withdrawnAt.toISOString(),
      txHash: row.txHash,
    })),
    pagination,
  }
}
