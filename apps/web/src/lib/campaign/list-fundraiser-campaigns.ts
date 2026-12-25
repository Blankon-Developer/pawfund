import "server-only"

import { db } from "@/db"
import { campaigns } from "@/db/schema"
import type { FundariserCampaignItemData } from "@/features/campaign"
import { paginate } from "@/lib/pagination"
import { getPublicObjectUrl } from "@/lib/storage"
import type { Pagination } from "@/types/api.types"
import { and, eq } from "drizzle-orm"
import { campaignOrderBy, getStatusCondition } from "./list-query"
import type { ListFundraiserCampaignsInput } from "./schema"
import { getCampaignStatus } from "./status"
import { toUsdc } from "./usdc"

/**
 * Lists a fundraiser's own campaigns in every status. Never expose the result
 * to anyone else: it holds the ids of campaigns that are still `pending`.
 *
 * A `page` past the end returns the last page.
 */
export async function listFundraiserCampaigns(
  fundraiserId: string,
  { sortBy, filter, ...page }: ListFundraiserCampaignsInput
): Promise<{
  campaigns: FundariserCampaignItemData[]
  pagination: Pagination
}> {
  const now = new Date()
  const where = and(
    eq(campaigns.fundraiserId, fundraiserId),
    filter && getStatusCondition(filter, now)
  )

  const totalItems = await db.$count(campaigns, where)
  const { pagination, offset } = paginate(page, totalItems)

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
    .orderBy(...campaignOrderBy[sortBy])
    .limit(pagination.pageSize)
    .offset(offset)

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
    pagination,
  }
}
