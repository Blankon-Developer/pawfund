import { db } from "@/db"
import { campaigns, fundraisers, users } from "@/db/schema"
import type { CampaignItemData } from "@/features/campaign"
import type { Pagination } from "@/types/api.types"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { inArray } from "drizzle-orm"
import { NextRequest } from "next/server"
import { GET } from "../route"

const FUNDRAISER = "0xdD2FD4581271e230360230F9337D5c0430Bf44C0"
const OTHER_FUNDRAISER = "0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199"
const DAY_MS = 24 * 60 * 60 * 1000
const FUTURE = new Date(Date.now() + 7 * DAY_MS)
const PAST = new Date(Date.now() - DAY_MS)
/** In every title, so other rows in the database do not matter. */
const TAG = "zq7publiclist"

async function cleanUp() {
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.walletAddress, [FUNDRAISER, OTHER_FUNDRAISER]))
  const ids = rows.map((row) => row.id)
  if (ids.length === 0) return
  await db.delete(campaigns).where(inArray(campaigns.fundraiserId, ids))
  await db.delete(users).where(inArray(users.id, ids))
}

async function createFundraiser(walletAddress: string, name: string) {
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
    name,
    contactName: "Test Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
  return user.id
}

/** Saves active campaigns, each one created a day after the previous one. */
async function saveCampaigns(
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
      status: "active" as const,
      goalAmount: BigInt(100_000_000),
      endAt: FUTURE,
      createdAt: new Date(Date.UTC(2026, 0, 1 + index)),
      ...row,
      title: `${row.title} ${TAG}`,
    }))
  )
}

async function list(params: Record<string, string> = {}) {
  const query = new URLSearchParams({ search: TAG, ...params })
  const res = await GET(
    new NextRequest(`http://localhost:3000/api/campaigns?${query}`)
  )
  const body = (await res.json()) as {
    data: CampaignItemData[]
    pagination: Pagination
    errors?: Record<string, string[]>
  }
  return {
    ...body,
    status: res.status,
    titles: body.data?.map((campaign) => campaign.title.replace(` ${TAG}`, "")),
  }
}

let fundraiserId: string

beforeEach(async () => {
  await cleanUp()
  fundraiserId = await createFundraiser(FUNDRAISER, "Bandung Cat Shelter")
})

afterEach(cleanUp)

describe("GET /api/campaigns", () => {
  test("returns the campaign without private fields", async () => {
    await saveCampaigns([
      {
        title: "Cats",
        goalAmount: BigInt(1_234_560_000),
        raisedAmount: BigInt(500_000),
        donorCount: 1,
      },
    ])

    const res = await list()
    expect(res.status).toBe(200)
    expect(res.data).toHaveLength(1)
    expect(Object.keys(res.data[0]).sort()).toEqual([
      "campaignImageUrl",
      "createdAt",
      "donorCount",
      "endAt",
      "fundraiserImageUrl",
      "goalAmount",
      "id",
      "raisedAmount",
      "shortDescription",
      "status",
      "title",
    ])
    expect(res.data[0]).toMatchObject({
      goalAmount: 1234.56,
      raisedAmount: 0.5,
      donorCount: 1,
      endAt: FUTURE.toISOString(),
      createdAt: "2026-01-01T00:00:00.000Z",
      fundraiserImageUrl: null,
      status: "active",
    })
  })

  test("lists active campaigns unless another status is asked for", async () => {
    await saveCampaigns([
      { title: "pending", status: "pending" },
      { title: "active" },
      { title: "completed", endAt: PAST },
      { title: "cancelled", status: "cancelled" },
      { title: "failed", status: "failed" },
    ])

    expect((await list()).titles).toEqual(["active"])
    for (const filter of ["active", "completed", "cancelled"] as const) {
      const res = await list({ filter })
      expect(res.titles).toEqual([filter])
      expect(res.data[0].status).toBe(filter)
      expect(res.pagination.totalItems).toBe(1)
    }
  })

  test("searches the title, description and fundraiser name", async () => {
    const otherId = await createFundraiser(OTHER_FUNDRAISER, `Paws ${TAG}`)
    await saveCampaigns([
      { title: "100% vaccinated" },
      { title: "100 kittens", shortDescription: "Milk for ORPHANS." },
      { title: "snake_case" },
    ])

    const byTitle = async (search: string) => (await list({ search })).titles
    expect(await byTitle(`KITTENS ${TAG}`)).toEqual(["100 kittens"])
    expect(await byTitle("milk for orphans")).toEqual(["100 kittens"])
    // LIKE wildcards are plain text.
    expect(await byTitle("100% vacc")).toEqual(["100% vaccinated"])
    expect(await byTitle(`100%${TAG}`)).toEqual([])
    expect(await byTitle(`snake_case ${TAG}`)).toEqual(["snake_case"])
    expect(await byTitle(`snake-case ${TAG}`)).toEqual([])
    expect(await byTitle(`\\${TAG}`)).toEqual([])

    await db
      .delete(campaigns)
      .where(inArray(campaigns.fundraiserId, [fundraiserId]))
    await saveCampaigns([{ title: "Dogs", fundraiserId: otherId }])
    expect(await byTitle(`paws ${TAG}`)).toEqual(["Dogs"])
  })

  test.each([
    ["newest", ["C", "B", "A"]],
    ["oldest", ["A", "B", "C"]],
    ["close-to-goal", ["B", "A", "C"]],
    ["most-donated", ["A", "C", "B"]],
  ])("sorts by %s", async (sortBy, titles) => {
    await saveCampaigns([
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
    expect((await list({ sortBy })).titles).toEqual(titles)
  })

  test("returns the last page for a page past the end", async () => {
    await saveCampaigns([{ title: "A" }, { title: "B" }, { title: "C" }])

    expect((await list({ pageSize: "2" })).titles).toEqual(["C", "B"])
    const past = await list({ page: "9", pageSize: "2" })
    expect(past.titles).toEqual(["A"])
    expect(past.pagination).toEqual({
      current: 2,
      pageSize: 2,
      totalPages: 2,
      totalItems: 3,
    })
  })

  test.each([
    ["sortBy", "random"],
    ["filter", "pending"],
    ["filter", "failed"],
    ["search", "a".repeat(201)],
    ["page", "0"],
    ["pageSize", "101"],
  ])("rejects %s=%s", async (field, value) => {
    const res = await list({ [field]: value })
    expect(res.status).toBe(422)
    expect(Object.keys(res.errors!)).toEqual([field])
  })
})
