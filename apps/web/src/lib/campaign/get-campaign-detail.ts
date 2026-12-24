import "server-only"

import { db } from "@/db"
import { campaigns, fundraisers, users } from "@/db/schema"
import type { CampaignDetailData } from "@/features/campaign"
import { getPublicObjectUrl } from "@/lib/storage"
import { and, eq, inArray } from "drizzle-orm"
import { toUsdc } from "./usdc"

function getPublicStatus(
  status: "active" | "cancelled",
  endAt: Date
): CampaignDetailData["status"] {
  if (status === "active" && endAt.getTime() <= Date.now()) return "completed"
  return status
}

/**
 * Returns `null` for `pending` and `failed` campaigns as well as unknown ids:
 * nothing may reveal the id of a campaign that is not on the contract yet.
 */
export async function getPublicCampaignDetail(
  id: string
): Promise<CampaignDetailData | null> {
  const [row] = await db
    .select({
      campaign: campaigns,
      fundraiser: {
        id: fundraisers.id,
        name: fundraisers.name,
        imageObjectKey: fundraisers.imageObjectKey,
        address: users.walletAddress,
      },
    })
    .from(campaigns)
    .innerJoin(fundraisers, eq(fundraisers.id, campaigns.fundraiserId))
    .innerJoin(users, eq(users.id, fundraisers.id))
    .where(
      and(
        eq(campaigns.id, id),
        inArray(campaigns.status, ["active", "cancelled"])
      )
    )
    .limit(1)
  if (!row) return null

  const { campaign, fundraiser } = row

  return {
    id: campaign.id,
    title: campaign.title,
    shortDescription: campaign.shortDescription,
    story: campaign.story,
    fundraiser: {
      id: fundraiser.id,
      name: fundraiser.name,
      address: fundraiser.address,
      imageUrl: fundraiser.imageObjectKey
        ? getPublicObjectUrl(fundraiser.imageObjectKey)
        : null,
    },
    goalAmount: toUsdc(campaign.goalAmount),
    raisedAmount: toUsdc(campaign.raisedAmount),
    donorCount: campaign.donorCount,
    endAt: campaign.endAt.toISOString(),
    createdAt: campaign.createdAt.toISOString(),
    imageUrl: getPublicObjectUrl(campaign.imageObjectKey),
    country: campaign.country,
    zipCode: campaign.zipCode,
    status: getPublicStatus(
      campaign.status as "active" | "cancelled",
      campaign.endAt
    ),
  }
}
