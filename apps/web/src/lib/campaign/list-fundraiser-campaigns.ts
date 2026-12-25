import "server-only"

import { db } from "@/db"
import { campaigns } from "@/db/schema"
import type { FundariserCampaignItemData } from "@/features/campaign"
import { getPublicObjectUrl } from "@/lib/storage"
import type { Pagination } from "@/types/api.types"
import { and, asc, desc, eq, gt, lte, sql, type SQL } from "drizzle-orm"
import type { ListFundraiserCampaignsInput } from "./schema"
import { getCampaignStatus } from "./status"
import { toUsdc } from "./usdc"

function getStatusCondition(
  filter: ListFundraiserCampaignsInput["filter"],
  now: Date
): SQL | undefined {
  switch (filter) {
    case undefined:
      return undefined
    case "active":
      return and(eq(campaigns.status, "active"), gt(campaigns.endAt, now))
    case "completed":
      return and(eq(campaigns.status, "active"), lte(campaigns.endAt, now))
    default:
      return eq(campaigns.status, filter)
  }
}

// Every order ends with a unique column, so pages never overlap.
const newestFirst = [desc(campaigns.createdAt), desc(campaigns.id)]
const orderBy: Record<ListFundraiserCampaignsInput["sortBy"], SQL[]> = {
  newest: newestFirst,
  oldest: [asc(campaigns.createdAt), asc(campaigns.id)],
  "close-to-goal": [
    sql`${campaigns.raisedAmount}::numeric / ${campaigns.goalAmount} desc`,
    ...newestFirst,
  ],
  "most-donated": [desc(campaigns.donorCount), ...newestFirst],
}

/**
 * Lists a fundraiser's own campaigns in every status. Never expose the result
 * to anyone else: it holds the ids of campaigns that are still `pending`.
 *
 * A `page` past the end returns the last page.
 */
export async function listFundraiserCampaigns(
  fundraiserId: string,
  { sortBy, filter, page, pageSize }: ListFundraiserCampaignsInput
): Promise<{
  campaigns: FundariserCampaignItemData[]
  pagination: Pagination
}> {
  const now = new Date()
  const where = and(
    eq(campaigns.fundraiserId, fundraiserId),
    getStatusCondition(filter, now)
  )

  const totalItems = await db.$count(campaigns, where)
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const current = Math.min(page, totalPages)

  const rows = await db
    .select({
      id: campaigns.id,
      title: campaigns.title,
      shortDescription: campaigns.shortDescription,
      goalAmount: campaigns.goalAmount,
      raisedAmount: campaigns.raisedAmount,
      donorCount: campaigns.donorCount,
      imageObjectKey: campaigns.imageObjectKey,
      endAt: campaigns.endAt,
      createdAt: campaigns.createdAt,
      status: campaigns.status,
    })
    .from(campaigns)
    .where(where)
    .orderBy(...orderBy[sortBy])
    .limit(pageSize)
    .offset((current - 1) * pageSize)

  return {
    campaigns: rows.map(({ imageObjectKey, ...row }) => ({
      ...row,
      goalAmount: toUsdc(row.goalAmount),
      raisedAmount: toUsdc(row.raisedAmount),
      endAt: row.endAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      imageUrl: getPublicObjectUrl(imageObjectKey),
      status: getCampaignStatus(row.status, row.endAt, now),
    })),
    pagination: { current, pageSize, totalPages, totalItems },
  }
}
