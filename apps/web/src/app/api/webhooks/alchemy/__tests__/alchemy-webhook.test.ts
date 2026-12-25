import { db } from "@/db"
import { campaigns, fundraisers, users } from "@/db/schema"
import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import type { WebhookConfig } from "@/lib/pawfund/webhook-config"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { eq } from "drizzle-orm"
import { NextRequest } from "next/server"
import { createHmac } from "node:crypto"
import {
  encodeAbiParameters,
  encodeEventTopics,
  type Address,
  type Hex,
} from "viem"

const SIGNING_KEY = "whsec_test"
const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3"
const FUNDRAISER = "0x71bE63f3384f5fb98995898A86B02Fb2426c5788"
const OTHER_WALLET = "0xFABB0ac9d68B0B445fB7357272Ff202C5651694a"
const GOAL = BigInt(1_234_560_000)
const END_AT = BigInt(1_900_000_000)

let config: WebhookConfig | null

mock.module("@/lib/pawfund/webhook-config", () => ({
  getWebhookConfig: () => config,
}))

const { POST } = await import("../route")

let campaignId: string

function createdLog(
  overrides: Partial<{
    id: string
    fundraiser: Address
    goalAmount: bigint
    endAt: bigint
    contract: Address
  }> = {}
) {
  const topics = encodeEventTopics({
    abi: pawfundAbi,
    eventName: "CampaignCreated",
    args: {
      campaignId: toContractCampaignId(overrides.id ?? campaignId),
      fundraiser: overrides.fundraiser ?? FUNDRAISER,
    },
  })

  return {
    index: 0,
    topics: topics as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [overrides.goalAmount ?? GOAL, overrides.endAt ?? END_AT]
    ),
    // Alchemy sends lowercase addresses.
    account: { address: (overrides.contract ?? CONTRACT).toLowerCase() },
  }
}

function post(body: unknown, signature?: string) {
  const rawBody = typeof body === "string" ? body : JSON.stringify(body)
  return POST(
    new NextRequest("http://localhost:3000/api/webhooks/alchemy", {
      method: "POST",
      headers: {
        "X-Alchemy-Signature":
          signature ??
          createHmac("sha256", SIGNING_KEY).update(rawBody).digest("hex"),
      },
      body: rawBody,
    })
  )
}

const payload = (...logs: unknown[]) => ({
  webhookId: "wh_test",
  event: { data: { block: { number: 1, logs } }, network: "BASE_SEPOLIA" },
})

async function getStatus() {
  const [row] = await db
    .select({ status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
  return row.status
}

async function cleanUp() {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.walletAddress, FUNDRAISER))
  if (!user) return
  await db.delete(campaigns).where(eq(campaigns.fundraiserId, user.id))
  await db.delete(users).where(eq(users.id, user.id))
}

beforeEach(async () => {
  config = { signingKey: SIGNING_KEY, contractAddress: CONTRACT }
  await cleanUp()

  const [user] = await db
    .insert(users)
    .values({
      role: "fundraiser",
      email: "alchemy-webhook-test@pawfund.local",
      walletAddress: FUNDRAISER,
    })
    .returning({ id: users.id })
  await db.insert(fundraisers).values({
    id: user.id,
    name: "Cat Shelter",
    contactName: "Test Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
  const [campaign] = await db
    .insert(campaigns)
    .values({
      fundraiserId: user.id,
      title: "Help the cats of Bandung",
      shortDescription: "Food and medicine.",
      story: "These cats need your help.",
      imageObjectKey: "campaigns/test/cat.png",
      country: "Indonesia",
      zipCode: "40111",
      goalAmount: GOAL,
      endAt: new Date(Number(END_AT) * 1000),
    })
    .returning({ id: campaigns.id })
  campaignId = campaign.id
})

afterEach(cleanUp)

describe("POST /api/webhooks/alchemy", () => {
  test("returns 503 until it is configured", async () => {
    config = null
    expect((await post(payload(createdLog()))).status).toBe(503)
    expect(await getStatus()).toBe("pending")
  })

  test.each(["", "00", "0".repeat(64)])(
    "rejects the signature %p",
    async (signature) => {
      expect((await post(payload(createdLog()), signature)).status).toBe(401)
      expect(await getStatus()).toBe("pending")
    }
  )

  test("rejects a signed body with the wrong shape", async () => {
    expect((await post("{")).status).toBe(422)
    expect((await post({ event: {} })).status).toBe(422)
  })

  test("activates the campaign, and accepts the same event again", async () => {
    const body = payload(createdLog())

    const first = await post(body)
    expect(first.status).toBe(200)
    expect((await first.json()).data).toEqual({ activated: 1 })
    expect(await getStatus()).toBe("active")

    const second = await post(body)
    expect(second.status).toBe(200)
    expect((await second.json()).data).toEqual({ activated: 0 })
    expect(await getStatus()).toBe("active")
  })

  test("does not reactivate a cancelled campaign", async () => {
    await db
      .update(campaigns)
      .set({ status: "cancelled" })
      .where(eq(campaigns.id, campaignId))
    expect((await post(payload(createdLog()))).status).toBe(200)
    expect(await getStatus()).toBe("cancelled")
  })

  test.each([
    ["fundraiser", { fundraiser: OTHER_WALLET }],
    ["goal", { goalAmount: GOAL + BigInt(1) }],
    ["end time", { endAt: END_AT + BigInt(1) }],
    ["end time too large for a Date", { endAt: BigInt(2) ** BigInt(62) }],
    ["contract", { contract: OTHER_WALLET }],
    ["campaign id", { id: "33333333-3333-4333-8333-333333333333" }],
  ] as const)("ignores an event with another %s", async (_, overrides) => {
    const res = await post(payload(createdLog(overrides)))
    expect(res.status).toBe(200)
    expect((await res.json()).data).toEqual({ activated: 0 })
    expect(await getStatus()).toBe("pending")
  })

  test("skips other events in the same block", async () => {
    const unknownLog = {
      topics: [`0x${"ab".repeat(32)}`],
      data: "0x",
      account: { address: CONTRACT },
    }
    const res = await post(
      payload(
        unknownLog,
        createdLog({ fundraiser: OTHER_WALLET }),
        createdLog()
      )
    )
    expect(res.status).toBe(200)
    expect(await getStatus()).toBe("active")
  })
})
