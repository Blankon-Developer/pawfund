import "server-only"

import { db } from "@/db"
import { campaigns, fundraisers } from "@/db/schema"
import type { CampaignItemData } from "@/features/campaign"
import { paginate } from "@/lib/pagination"
import { getPublicObjectUrl } from "@/lib/storage"
import type { Pagination } from "@/types/api.types"
import { and, count, eq, ilike, or } from "drizzle-orm"
import { campaignOrderBy, getStatusCondition } from "./list-query"
import type { ListPublicCampaignsInput } from "./schema"
import { toUsdc } from "./usdc"

function getSearchCondition(search: string | undefined) {
  if (!search) return undefined

  // `%`, `_` and `\` have a meaning in LIKE patterns.
  const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`
  return or(
    ilike(campaigns.title, pattern),
    ilike(campaigns.shortDescription, pattern),
    ilike(fundraisers.name, pattern)
  )
}

/**
 * Lists campaigns that are on the contract. `filter` cannot be `pending` or
 * `failed`: nothing may reveal the id of those campaigns.
 *
 * A `page` past the end returns the last page.
 */
export async function listPublicCampaigns({
  search,
  sortBy,
  filter,
  ...page
}: ListPublicCampaignsInput): Promise<{
  campaigns: CampaignItemData[]
  pagination: Pagination
}> {
  const where = and(
    getStatusCondition(filter, new Date()),
    getSearchCondition(search)
  )

  const [{ totalItems }] = await db
    .select({ totalItems: count() })
    .from(campaigns)
    .innerJoin(fundraisers, eq(fundraisers.id, campaigns.fundraiserId))
    .where(where)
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
      fundraiserImageObjectKey: fundraisers.imageObjectKey,
      endAt: campaigns.endAt,
      createdAt: campaigns.createdAt,
    })
    .from(campaigns)
    .innerJoin(fundraisers, eq(fundraisers.id, campaigns.fundraiserId))
    .where(where)
    .orderBy(...campaignOrderBy[sortBy])
    .limit(pagination.pageSize)
    .offset(offset)

  return {
    campaigns: rows.map(
      ({ imageObjectKey, fundraiserImageObjectKey, ...row }) => ({
        ...row,
        goalAmount: toUsdc(row.goalAmount),
        raisedAmount: toUsdc(row.raisedAmount),
        endAt: row.endAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        campaignImageUrl: getPublicObjectUrl(imageObjectKey),
        fundraiserImageUrl: fundraiserImageObjectKey
          ? getPublicObjectUrl(fundraiserImageObjectKey)
          : null,
        status: filter,
      })
    ),
    pagination,
  }
}
