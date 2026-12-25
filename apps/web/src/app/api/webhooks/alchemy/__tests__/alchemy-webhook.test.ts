import { db } from "@/db"
import {
  campaigns,
  donations,
  fundraisers,
  refunds,
  users,
  withdrawals,
} from "@/db/schema"
import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import type { WebhookConfig } from "@/lib/pawfund/webhook-config"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { asc, eq } from "drizzle-orm"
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
const DONOR = "0x1CBd3b2770909D4e10f157cABC84C7264073C9Ec"
const TX_HASH: Hex = `0x${"a1".repeat(32)}`
const BLOCK_TIME = 1_800_000_000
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
    transaction: { hash: TX_HASH },
    topics: topics as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [overrides.goalAmount ?? GOAL, overrides.endAt ?? END_AT]
    ),
    // Alchemy sends lowercase addresses.
    account: { address: (overrides.contract ?? CONTRACT).toLowerCase() },
  }
}

function donationLog(donation: {
  amount: number
  total: number
  donors: number
  index?: number
  txHash?: Hex
  donor?: Address
  id?: string
  contract?: Address
}) {
  return {
    index: donation.index ?? 1,
    transaction: { hash: donation.txHash ?? TX_HASH },
    topics: encodeEventTopics({
      abi: pawfundAbi,
      eventName: "DonationReceived",
      args: {
        campaignId: toContractCampaignId(donation.id ?? campaignId),
        donor: donation.donor ?? DONOR,
      },
    }) as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }],
      [BigInt(donation.amount), BigInt(donation.total), BigInt(donation.donors)]
    ),
    account: { address: (donation.contract ?? CONTRACT).toLowerCase() },
  }
}

function cancelledLog(fundraiser: Address = FUNDRAISER, index = 2) {
  return {
    index,
    transaction: { hash: TX_HASH },
    topics: encodeEventTopics({
      abi: pawfundAbi,
      eventName: "CampaignCancelled",
      args: { campaignId: toContractCampaignId(campaignId), fundraiser },
    }) as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [BigInt(0), BigInt(0)]
    ),
    account: { address: CONTRACT.toLowerCase() },
  }
}

function refundLog(overrides: { id?: string; contract?: Address } = {}) {
  return {
    index: 3,
    transaction: { hash: TX_HASH },
    topics: encodeEventTopics({
      abi: pawfundAbi,
      eventName: "RefundClaimed",
      args: {
        campaignId: toContractCampaignId(overrides.id ?? campaignId),
        donor: DONOR,
      },
    }) as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [BigInt(1_000_000), BigInt(4_000_000)]
    ),
    account: { address: (overrides.contract ?? CONTRACT).toLowerCase() },
  }
}

function withdrawalLog(
  overrides: { id?: string; fundraiser?: Address; contract?: Address } = {}
) {
  return {
    index: 4,
    transaction: { hash: TX_HASH },
    topics: encodeEventTopics({
      abi: pawfundAbi,
      eventName: "Withdrawal",
      args: {
        campaignId: toContractCampaignId(overrides.id ?? campaignId),
        fundraiser: overrides.fundraiser ?? FUNDRAISER,
      },
    }) as Hex[],
    data: encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [BigInt(2_000_000), BigInt(3_000_000)]
    ),
    account: { address: (overrides.contract ?? CONTRACT).toLowerCase() },
  }
}

const getWithdrawals = () =>
  db.select().from(withdrawals).where(eq(withdrawals.campaignId, campaignId))

async function getProcessed(res: Response) {
  expect(res.status).toBe(200)
  return (await res.json()).data
}

const processed = (overrides = {}) => ({
  activated: 0,
  donations: 0,
  cancelled: 0,
  refunded: 0,
  withdrawals: 0,
  ...overrides,
})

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
  event: {
    data: { block: { number: 7, timestamp: BLOCK_TIME, logs } },
    network: "BASE_SEPOLIA",
  },
})

async function getStatus() {
  const [row] = await db
    .select({ status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
  return row.status
}

async function getTotals() {
  const [row] = await db
    .select({ raised: campaigns.raisedAmount, donors: campaigns.donorCount })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
  return { raised: Number(row.raised), donors: row.donors }
}

const getDonations = () =>
  db
    .select()
    .from(donations)
    .where(eq(donations.campaignId, campaignId))
    .orderBy(asc(donations.amount))

async function cleanUp() {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.walletAddress, FUNDRAISER))
  if (!user) return
  if (campaignId) {
    await db.delete(donations).where(eq(donations.campaignId, campaignId))
    await db.delete(refunds).where(eq(refunds.campaignId, campaignId))
    await db.delete(withdrawals).where(eq(withdrawals.campaignId, campaignId))
  }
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
    expect((await first.json()).data).toEqual(processed({ activated: 1 }))
    expect(await getStatus()).toBe("active")

    const second = await post(body)
    expect(second.status).toBe(200)
    expect((await second.json()).data).toEqual(processed())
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
    expect((await res.json()).data).toEqual(processed())
    expect(await getStatus()).toBe("pending")
  })

  test("skips other events in the same block", async () => {
    const unknownLog = {
      index: 3,
      transaction: { hash: TX_HASH },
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

  test("records a donation once and copies the contract totals", async () => {
    // The total is higher than the amount: earlier events were missed.
    const body = payload(
      donationLog({ amount: 5_000_000, total: 25_000_000, donors: 3 })
    )

    expect(await getProcessed(await post(body))).toEqual(
      processed({ donations: 1 })
    )
    expect(await getProcessed(await post(body))).toEqual(processed())

    expect(await getTotals()).toEqual({ raised: 25_000_000, donors: 3 })
    expect(await getDonations()).toEqual([
      {
        txHash: TX_HASH,
        logIndex: 1,
        campaignId,
        donorAddress: DONOR,
        amount: BigInt(5_000_000),
        blockNumber: BigInt(7),
        donatedAt: new Date(BLOCK_TIME * 1000),
      },
    ])
  })

  test("keeps the newest totals when donations arrive out of order", async () => {
    const older = donationLog({
      amount: 1_000_000,
      total: 1_000_000,
      donors: 1,
    })
    const newer = donationLog({
      amount: 2_000_000,
      total: 3_000_000,
      donors: 2,
      txHash: `0x${"b2".repeat(32)}`,
      donor: OTHER_WALLET,
    })

    await post(payload(newer))
    await post(payload(older))

    expect(await getTotals()).toEqual({ raised: 3_000_000, donors: 2 })
    expect(await getDonations()).toHaveLength(2)
  })

  test("records two donations of one transaction", async () => {
    const res = await post(
      payload(
        donationLog({
          amount: 2_000_000,
          total: 3_000_000,
          donors: 1,
          index: 5,
        }),
        donationLog({
          amount: 1_000_000,
          total: 1_000_000,
          donors: 1,
          index: 4,
        })
      )
    )
    expect(await getProcessed(res)).toEqual(processed({ donations: 2 }))
    expect(await getTotals()).toEqual({ raised: 3_000_000, donors: 1 })
  })

  test("does not count the same donation twice in parallel", async () => {
    const body = payload(
      donationLog({ amount: 1_000_000, total: 1_000_000, donors: 1 })
    )
    const results = await Promise.all(
      Array.from({ length: 5 }, async () => getProcessed(await post(body)))
    )
    expect(results.filter((result) => result.donations === 1)).toHaveLength(1)
    expect(await getDonations()).toHaveLength(1)
  })

  test("keeps a donation that arrives before CampaignCreated", async () => {
    await post(
      payload(donationLog({ amount: 1_000_000, total: 1_000_000, donors: 1 }))
    )
    expect(await getStatus()).toBe("pending")

    await post(payload(createdLog()))
    expect(await getStatus()).toBe("active")
    expect(await getTotals()).toEqual({ raised: 1_000_000, donors: 1 })
  })

  test("ignores donations to another contract or an unknown campaign", async () => {
    const donation = { amount: 1_000_000, total: 1_000_000, donors: 1 }
    const res = await post(
      payload(
        donationLog({ ...donation, contract: OTHER_WALLET }),
        donationLog({ ...donation, id: "33333333-3333-4333-8333-333333333333" })
      )
    )
    expect(await getProcessed(res)).toEqual(processed())
    expect(await getTotals()).toEqual({ raised: 0, donors: 0 })
  })

  test("accepts block numbers and times as hex strings", async () => {
    const log = donationLog({ amount: 1_000_000, total: 1_000_000, donors: 1 })
    const res = await post({
      event: {
        data: {
          block: {
            number: "0x7",
            timestamp: `0x${BLOCK_TIME.toString(16)}`,
            logs: [{ ...log, index: "0x1" }],
          },
        },
      },
    })
    expect(await getProcessed(res)).toEqual(processed({ donations: 1 }))
    expect(await getDonations()).toMatchObject([
      {
        logIndex: 1,
        blockNumber: BigInt(7),
        donatedAt: new Date(BLOCK_TIME * 1000),
      },
    ])
  })

  test("cancels an active campaign and keeps its totals", async () => {
    // Listed out of order: they must run in log order.
    const res = await post(
      payload(
        cancelledLog(),
        donationLog({ amount: 1_000_000, total: 1_000_000, donors: 1 }),
        createdLog()
      )
    )
    expect(await getProcessed(res)).toEqual(
      processed({ activated: 1, donations: 1, cancelled: 1 })
    )
    expect(await getStatus()).toBe("cancelled")
    expect(await getTotals()).toEqual({ raised: 1_000_000, donors: 1 })

    expect(await getProcessed(await post(payload(cancelledLog())))).toEqual(
      processed()
    )
  })

  test("stays cancelled when CampaignCreated arrives late", async () => {
    await post(payload(cancelledLog()))
    await post(payload(createdLog()))
    expect(await getStatus()).toBe("cancelled")
  })

  test("ignores a cancellation by another wallet", async () => {
    await post(payload(createdLog()))
    const res = await post(payload(cancelledLog(OTHER_WALLET)))
    expect(await getProcessed(res)).toEqual(processed())
    expect(await getStatus()).toBe("active")
  })

  test("records a refund once and keeps the campaign totals", async () => {
    const body = payload(
      donationLog({ amount: 1_000_000, total: 5_000_000, donors: 2 }),
      cancelledLog(),
      refundLog()
    )
    expect(await getProcessed(await post(body))).toEqual(
      processed({ donations: 1, cancelled: 1, refunded: 1 })
    )
    expect(await getProcessed(await post(body))).toEqual(processed())

    expect(await getTotals()).toEqual({ raised: 5_000_000, donors: 2 })
    expect(
      await db.select().from(refunds).where(eq(refunds.campaignId, campaignId))
    ).toEqual([
      {
        txHash: TX_HASH,
        logIndex: 3,
        campaignId,
        donorAddress: DONOR,
        amount: BigInt(1_000_000),
        blockNumber: BigInt(7),
        refundedAt: new Date(BLOCK_TIME * 1000),
      },
    ])
  })

  test("ignores refunds of another contract or an unknown campaign", async () => {
    const res = await post(
      payload(
        refundLog({ contract: OTHER_WALLET }),
        refundLog({ id: "33333333-3333-4333-8333-333333333333" })
      )
    )
    expect(await getProcessed(res)).toEqual(processed())
  })

  test("records a withdrawal once and keeps the campaign totals", async () => {
    const body = payload(
      donationLog({ amount: 5_000_000, total: 5_000_000, donors: 1 }),
      withdrawalLog()
    )
    expect(await getProcessed(await post(body))).toEqual(
      processed({ donations: 1, withdrawals: 1 })
    )
    expect(await getProcessed(await post(body))).toEqual(processed())

    expect(await getTotals()).toEqual({ raised: 5_000_000, donors: 1 })
    expect(await getWithdrawals()).toEqual([
      {
        txHash: TX_HASH,
        logIndex: 4,
        campaignId,
        amount: BigInt(2_000_000),
        blockNumber: BigInt(7),
        withdrawnAt: new Date(BLOCK_TIME * 1000),
      },
    ])
  })

  test("ignores withdrawals of another wallet, contract or campaign", async () => {
    const res = await post(
      payload(
        withdrawalLog({ fundraiser: OTHER_WALLET }),
        withdrawalLog({ contract: OTHER_WALLET }),
        withdrawalLog({ id: "33333333-3333-4333-8333-333333333333" })
      )
    )
    expect(await getProcessed(res)).toEqual(processed())
    expect(await getWithdrawals()).toEqual([])
  })
})
