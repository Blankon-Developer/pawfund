import { db } from "@/db"
import {
  campaigns,
  donations,
  fundraisers,
  refunds,
  supporters,
  users,
} from "@/db/schema"
import type { AvailableRefundData } from "@/features/donation"
import { signSessionToken } from "@/lib/auth"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { eq, inArray } from "drizzle-orm"

let sessionToken: string | undefined

mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      sessionToken ? { name, value: sessionToken } : undefined,
  }),
}))

const { GET } = await import("../route")

const FUNDRAISER = "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955"
const SUPPORTER = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"
const OTHER_DONOR = "0x976EA74026E726554dB657fA54763abd0C3a0aa9"

let campaignId: string

async function signIn(address: `0x${string}`) {
  sessionToken = await signSessionToken({ address, chainId: 84532 })
}

async function cleanUp() {
  sessionToken = undefined
  const donors = [SUPPORTER, OTHER_DONOR]
  await db.delete(donations).where(inArray(donations.donorAddress, donors))
  await db.delete(refunds).where(inArray(refunds.donorAddress, donors))
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.walletAddress, [FUNDRAISER, SUPPORTER]))
  const ids = rows.map((row) => row.id)
  if (ids.length === 0) return
  await db.delete(campaigns).where(inArray(campaigns.fundraiserId, ids))
  await db.delete(users).where(inArray(users.id, ids))
}

const minute = (value: number) => new Date(Date.UTC(2026, 0, 1, 0, value))

/** `n` is the block number, the minute and the amount in USDC. */
const event = (n: number, donorAddress = SUPPORTER) => ({
  txHash: `0x${`${n}`.padStart(64, "d")}`,
  logIndex: n,
  campaignId,
  donorAddress,
  amount: BigInt(n * 1_000_000),
  blockNumber: BigInt(n),
})

const donate = (n: number, donor?: string) =>
  db.insert(donations).values({ ...event(n, donor), donatedAt: minute(n) })

const refund = (n: number, donor?: string) =>
  db.insert(refunds).values({ ...event(n, donor), refundedAt: minute(n) })

async function list() {
  const res = await GET()
  const body = (await res.json()) as { data: AvailableRefundData[] }
  return { ...body, status: res.status }
}

beforeEach(async () => {
  await cleanUp()
  const [fundraiser, supporter] = await db
    .insert(users)
    .values([
      {
        role: "fundraiser",
        email: "supporter-refunds-fundraiser@pawfund.local",
        walletAddress: FUNDRAISER,
      },
      {
        role: "supporter",
        email: "supporter-refunds@pawfund.local",
        walletAddress: SUPPORTER,
      },
    ])
    .returning({ id: users.id })
  await db.insert(supporters).values({ id: supporter.id, name: "Supporter" })
  await db.insert(fundraisers).values({
    id: fundraiser.id,
    name: "Cat Shelter",
    contactName: "Test Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
  const [campaign] = await db
    .insert(campaigns)
    .values({
      fundraiserId: fundraiser.id,
      title: "Help the cats of Bandung",
      shortDescription: "Food and medicine.",
      story: "These cats need your help.",
      imageObjectKey: "campaigns/test/cat.png",
      country: "Indonesia",
      zipCode: "40111",
      status: "cancelled",
      goalAmount: BigInt(100_000_000),
      endAt: new Date("2030-01-01"),
    })
    .returning({ id: campaigns.id })
  campaignId = campaign.id
})

afterEach(cleanUp)

describe("GET /api/supporter/refunds", () => {
  test("requires a signed-in supporter", async () => {
    expect((await list()).status).toBe(401)
    await signIn(FUNDRAISER)
    expect((await list()).status).toBe(403)
  })

  test("adds up the donations to a cancelled campaign", async () => {
    await signIn(SUPPORTER)
    expect((await list()).data).toEqual([])

    await donate(1)
    await donate(2)
    await donate(4, OTHER_DONOR)

    expect((await list()).data).toEqual([
      {
        campaign: { id: campaignId, title: "Help the cats of Bandung" },
        amount: "3000000",
      },
    ])
  })

  test("leaves out a refund that this wallet claimed", async () => {
    await signIn(SUPPORTER)
    await donate(1)
    await refund(5, OTHER_DONOR)
    expect((await list()).data).toHaveLength(1)

    await refund(6)
    expect((await list()).data).toEqual([])
  })

  test("leaves out campaigns that are not cancelled", async () => {
    await signIn(SUPPORTER)
    await donate(1)
    await db
      .update(campaigns)
      .set({ status: "active" })
      .where(eq(campaigns.id, campaignId))
    expect((await list()).data).toEqual([])
  })
})
