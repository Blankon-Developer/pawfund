import "server-only"

import { db } from "@/db"
import { campaigns } from "@/db/schema"
import type { FundraiserCampaignDetailData } from "@/features/campaign"
import { getPublicObjectUrl } from "@/lib/storage"
import { formatUnits, parseUnits } from "viem"
import { USDC_DECIMALS, type CreateCampaignInput } from "./schema"

function toUsdc(baseUnits: bigint) {
  return Number(formatUnits(baseUnits, USDC_DECIMALS))
}

function toFundraiserCampaignDetail(
  row: typeof campaigns.$inferSelect
): FundraiserCampaignDetailData {
  return {
    id: row.id,
    title: row.title,
    shortDescription: row.shortDescription,
    story: row.story,
    goalAmount: toUsdc(row.goalAmount),
    raisedAmount: toUsdc(row.raisedAmount),
    donorCount: row.donorCount,
    // All campaigns share one contract and are identified by `id`.
    contractAddress: null,
    endAt: row.endAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    imageUrl: getPublicObjectUrl(row.imageObjectKey),
    country: row.country,
    zipCode: row.zipCode,
    status: row.status,
  }
}

/** Saves a campaign that still has to be registered on the Pawfund contract. */
export async function createPendingCampaign(
  fundraiserId: string,
  input: CreateCampaignInput
): Promise<FundraiserCampaignDetailData> {
  const { goalAmount, ...content } = input

  const [row] = await db
    .insert(campaigns)
    .values({
      ...content,
      fundraiserId,
      status: "pending",
      goalAmount: parseUnits(goalAmount.toFixed(USDC_DECIMALS), USDC_DECIMALS),
    })
    .returning()

  return toFundraiserCampaignDetail(row)
}
