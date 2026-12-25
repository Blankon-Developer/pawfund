import { db } from "@/db"
import { campaigns, fundraisers, supporters, users } from "@/db/schema"
import type { FundariserCampaignItemData } from "@/features/campaign"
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

const FUNDRAISER = "0xcd3B766CCDd6AE721141F452C550Ca635964ce71"
const OTHER_FUNDRAISER = "0x2546BcD3c84621e976D8185a91A922aE77ECEc30"
const SUPPORTER = "0xbDA5747bFD65F08deb54cb465eB87D40e51B197E"
const DAY_MS = 24 * 60 * 60 * 1000
const FUTURE = new Date(Date.now() + 7 * DAY_MS)
const PAST = new Date(Date.now() - DAY_MS)

async function signIn(address: `0x${string}`) {
  sessionToken = await signSessionToken({ address, chainId: 84532 })
}

async function cleanUp() {
  sessionToken = undefined
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(
      inArray(users.walletAddress, [FUNDRAISER, OTHER_FUNDRAISER, SUPPORTER])
    )
  const ids = rows.map((row) => row.id)
  if (ids.length === 0) return
  await db.delete(campaigns).where(inArray(campaigns.fundraiserId, ids))
  await db.delete(users).where(inArray(users.id, ids))
}

async function createFundraiser(walletAddress: string) {
  const [user] = await db
    .insert(users)
    .values({
      role: "fundraiser",
      email: `${walletAddress}@pawfund.local`,
      walletAddress,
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
  return user.id
}

/** Saves campaigns, each one created a day after the previous one. */
async function saveCampaigns(
  fundraiserId: string,
  rows: (Partial<typeof campaigns.$inferInsert> & { title: string })[]
) {
  await db.insert(campaigns).values(
    rows.map((row, index) => ({
      fundraiserId,
      shortDescription: "Food and medicine.",
      story: "These cats need your help.",
      imageObjectKey: "campaigns/test/cat.png",
      country: "Indonesia",
      zipCode: "40111",
      goalAmount: BigInt(100_000_000),
      endAt: FUTURE,
      createdAt: new Date(Date.UTC(2026, 0, 1 + index)),
      ...row,
    }))
  )
}

async function list(query = "") {
  const res = await GET(
    new NextRequest(`http://localhost:3000/api/fundraiser/campaigns${query}`)
  )
  const body = (await res.json()) as {
    data: FundariserCampaignItemData[]
    pagination: Pagination
    errors?: Record<string, string[]>
  }
  return {
    ...body,
    status: res.status,
    titles: body.data?.map((campaign) => campaign.title),
  }
}

let fundraiserId: string

beforeEach(async () => {
  await cleanUp()
  fundraiserId = await createFundraiser(FUNDRAISER)
})

afterEach(cleanUp)

describe("GET /api/fundraiser/campaigns", () => {
  test("requires a signed-in fundraiser", async () => {
    expect((await list()).status).toBe(401)

    const [user] = await db
      .insert(users)
      .values({
        role: "supporter",
        email: "supporter-list-test@pawfund.local",
        walletAddress: SUPPORTER,
      })
      .returning({ id: users.id })
    await db.insert(supporters).values({ id: user.id, name: "Supporter" })
    await signIn(SUPPORTER)
    expect((await list()).status).toBe(403)
  })

  test("returns an empty first page without campaigns", async () => {
    await signIn(FUNDRAISER)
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

  test("returns only the fundraiser's own campaigns", async () => {
    const otherId = await createFundraiser(OTHER_FUNDRAISER)
    await saveCampaigns(otherId, [{ title: "Not mine" }])
    await saveCampaigns(fundraiserId, [
      {
        title: "Mine",
        goalAmount: BigInt(1_234_560_000),
        raisedAmount: BigInt(500_000),
        donorCount: 1,
      },
    ])
    await signIn(FUNDRAISER)

    const res = await list()
    expect(res.pagination.totalItems).toBe(1)
    expect(res.data).toHaveLength(1)
    expect(res.data[0]).toMatchObject({
      title: "Mine",
      goalAmount: 1234.56,
      raisedAmount: 0.5,
      donorCount: 1,
      endAt: FUTURE.toISOString(),
      createdAt: "2026-01-01T00:00:00.000Z",
      status: "pending",
    })
    expect(res.data[0]).not.toHaveProperty("imageObjectKey")
  })

  test("reports and filters every status", async () => {
    await saveCampaigns(fundraiserId, [
      { title: "pending", status: "pending" },
      { title: "active", status: "active" },
      { title: "completed", status: "active", endAt: PAST },
      { title: "cancelled", status: "cancelled", endAt: PAST },
      { title: "failed", status: "failed" },
    ])
    await signIn(FUNDRAISER)

    const all = await list("?sortBy=oldest")
    expect(all.data).toHaveLength(5)
    for (const campaign of all.data) {
      expect(campaign.status).toBe(
        campaign.title as FundariserCampaignItemData["status"]
      )
      const filtered = await list(`?filter=${campaign.title}`)
      expect(filtered.titles).toEqual([campaign.title])
      expect(filtered.pagination.totalItems).toBe(1)
    }
  })

  test.each([
    ["", ["C", "B", "A"]],
    ["?sortBy=newest", ["C", "B", "A"]],
    ["?sortBy=oldest", ["A", "B", "C"]],
    ["?sortBy=close-to-goal", ["B", "A", "C"]],
    ["?sortBy=most-donated", ["A", "C", "B"]],
  ])("sorts with %p", async (query, titles) => {
    await saveCampaigns(fundraiserId, [
      { title: "A", raisedAmount: BigInt(50_000_000), donorCount: 9 },
      {
        // Raised less than A, but is closer to its goal.
        title: "B",
        raisedAmount: BigInt(9_000_000),
        goalAmount: BigInt(10_000_000),
        donorCount: 1,
      },
      { title: "C", donorCount: 5 },
    ])
    await signIn(FUNDRAISER)
    expect((await list(query)).titles).toEqual(titles)
  })

  test("splits equal campaigns into pages without overlap", async () => {
    const createdAt = new Date()
    await saveCampaigns(
      fundraiserId,
      Array.from({ length: 5 }, (_, i) => ({ title: `${i}`, createdAt }))
    )
    await signIn(FUNDRAISER)

    const pages = await Promise.all(
      [1, 2, 3].map((page) =>
        list(`?sortBy=most-donated&page=${page}&pageSize=2`)
      )
    )
    expect(pages.map((page) => page.titles.length)).toEqual([2, 2, 1])
    expect(new Set(pages.flatMap((page) => page.titles)).size).toBe(5)

    const past = await list("?sortBy=most-donated&page=99&pageSize=2")
    expect(past.titles).toEqual(pages[2].titles)
    expect(past.pagination).toEqual({
      current: 3,
      pageSize: 2,
      totalPages: 3,
      totalItems: 5,
    })
  })

  test.each([
    ["sortBy", "random"],
    ["filter", "unknown"],
    ["page", "0"],
    ["page", "1.5"],
    ["page", "abc"],
    ["pageSize", "0"],
    ["pageSize", "101"],
  ])("rejects %s=%s", async (field, value) => {
    await signIn(FUNDRAISER)
    const res = await list(`?${field}=${value}`)
    expect(res.status).toBe(422)
    expect(Object.keys(res.errors!)).toEqual([field])
  })
})
