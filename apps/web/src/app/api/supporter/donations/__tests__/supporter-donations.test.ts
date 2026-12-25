import { db } from "@/db"
import {
  campaigns,
  donations,
  fundraisers,
  refunds,
  supporters,
  users,
} from "@/db/schema"
import type { MyDonationData } from "@/features/donation"
import { signSessionToken } from "@/lib/auth"
import type { Pagination } from "@/types/api.types"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { inArray } from "drizzle-orm"
import { NextRequest } from "next/server"

let sessionToken: string | undefined

mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      sessionToken ? { name, value: sessionToken } : undefined,
  }),
}))

const { GET } = await import("../route")

const FUNDRAISER = "0xBcd4042DE499D14e55001CcbB24a551F3b954096"
const SUPPORTER = "0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
const OTHER_DONOR = "0xFe3B557E8Fb62b89F4916B721be55cEb828dBd73"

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
  txHash: `0x${`${n}`.padStart(64, "e")}`,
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

async function list(query = "") {
  const res = await GET(
    new NextRequest(`http://localhost:3000/api/supporter/donations${query}`)
  )
  const body = (await res.json()) as {
    data: MyDonationData[]
    pagination: Pagination
    errors?: Record<string, string[]>
  }
  return {
    ...body,
    status: res.status,
    entries: body.data?.map((item) => `${item.status} ${item.amount}`),
  }
}

beforeEach(async () => {
  await cleanUp()
  const [fundraiser, supporter] = await db
    .insert(users)
    .values([
      {
        role: "fundraiser",
        email: "supporter-donations-fundraiser@pawfund.local",
        walletAddress: FUNDRAISER,
      },
      {
        role: "supporter",
        email: "supporter-donations@pawfund.local",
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

describe("GET /api/supporter/donations", () => {
  test("requires a signed-in supporter", async () => {
    expect((await list()).status).toBe(401)
    await signIn(FUNDRAISER)
    expect((await list()).status).toBe(403)
  })

  test("returns an empty first page without donations", async () => {
    await signIn(SUPPORTER)
    const res = await list()
    expect(res.status).toBe(200)
    expect(res.data).toEqual([])
    expect(res.pagination).toEqual({
      current: 1,
      pageSize: 12,
      totalPages: 1,
      totalItems: 0,
    })
  })

  test("returns the wallet's own donations and refunds, newest first", async () => {
    await donate(1)
    await donate(2, OTHER_DONOR)
    await donate(3)
    await refund(4)
    await refund(5, OTHER_DONOR)
    await signIn(SUPPORTER)

    const res = await list()
    expect(res.entries).toEqual([
      "refund 4000000",
      "success 3000000",
      "success 1000000",
    ])
    expect(res.pagination.totalItems).toBe(3)
    expect(res.data[0]).toEqual({
      id: `${event(4).txHash}-4`,
      amount: "4000000",
      status: "refund",
      campaign: { id: campaignId, title: "Help the cats of Bandung" },
      donatedOn: minute(4).toISOString(),
      txHash: event(4).txHash,
    })
  })

  test("pages through donations and refunds together", async () => {
    await donate(1)
    await refund(2)
    await donate(3)
    await signIn(SUPPORTER)

    expect((await list("?pageSize=2")).entries).toEqual([
      "success 3000000",
      "refund 2000000",
    ])
    const past = await list("?pageSize=2&page=9")
    expect(past.entries).toEqual(["success 1000000"])
    expect(past.pagination.current).toBe(2)
  })

  test.each([
    ["page", "0"],
    ["pageSize", "101"],
  ])("rejects %s=%s", async (field, value) => {
    await signIn(SUPPORTER)
    const res = await list(`?${field}=${value}`)
    expect(res.status).toBe(422)
    expect(Object.keys(res.errors!)).toEqual([field])
  })
})
