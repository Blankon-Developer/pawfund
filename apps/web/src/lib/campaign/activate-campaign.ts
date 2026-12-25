import "server-only"

import { db } from "@/db"
import { campaigns, users } from "@/db/schema"
import type { CampaignCreatedEvent } from "@/lib/pawfund/webhook"
import { and, eq } from "drizzle-orm"
import { isAddressEqual, type Address } from "viem"

/**
 * Makes a `pending` campaign public after its `CampaignCreated` event.
 *
 * Anyone can register any id on the contract, so the event only counts when it
 * matches the saved campaign. Safe to call again for the same event. Returns
 * whether the campaign was activated.
 */
export async function activateCampaign(
  event: CampaignCreatedEvent
): Promise<boolean> {
  const [saved] = await db
    .select({
      goalAmount: campaigns.goalAmount,
      endAt: campaigns.endAt,
      status: campaigns.status,
      walletAddress: users.walletAddress,
    })
    .from(campaigns)
    .innerJoin(users, eq(users.id, campaigns.fundraiserId))
    .where(eq(campaigns.id, event.campaignId))
    .limit(1)

  if (!saved || saved.status !== "pending") return false

  // Compared as bigint: an event's `endAt` can be too large for a `Date`.
  const matches =
    isAddressEqual(saved.walletAddress as Address, event.fundraiser) &&
    saved.goalAmount === event.goalAmount &&
    BigInt(Math.floor(saved.endAt.getTime() / 1000)) === event.endAt

  if (!matches) {
    console.warn(
      `[pawfund] Campaign ${event.campaignId} was registered with other values by ${event.fundraiser}; it stays pending.`
    )
    return false
  }

  const activated = await db
    .update(campaigns)
    .set({ status: "active" })
    .where(
      and(eq(campaigns.id, event.campaignId), eq(campaigns.status, "pending"))
    )
    .returning({ id: campaigns.id })

  return activated.length > 0
}
