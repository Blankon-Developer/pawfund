import { db } from "@/db"
import { campaigns, fundraisers, users, withdrawals } from "@/db/schema"
import type { CampaignWithdrawalData } from "@/features/campaign"
import type { Pagination } from "@/types/api.types"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { eq, inArray } from "drizzle-orm"
import { NextRequest } from "next/server"
import { GET } from "../route"

const FUNDRAISER = "0xcd3B766CCDd6AE721141F452C550Ca635964ce71"

let campaignId: string
let otherCampaignId: string

async function cleanUp() {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.walletAddress, FUNDRAISER))
  if (!user) return
  const own = db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.fundraiserId, user.id))
  await db.delete(withdrawals).where(inArray(withdrawals.campaignId, own))
  await db.delete(campaigns).where(eq(campaigns.fundraiserId, user.id))
  await db.delete(users).where(eq(users.id, user.id))
}

/** Saves withdrawals of 1, 2, 3... USDC, each one a minute after the previous. */
async function saveWithdrawals(count: number, id = campaignId) {
  await db.insert(withdrawals).values(
    Array.from({ length: count }, (_, i) => ({
      txHash: `0x${id.replaceAll("-", "")}${`${i}`.padStart(32, "0")}`,
      logIndex: i,
      campaignId: id,
      amount: BigInt((i + 1) * 1_000_000),
      blockNumber: BigInt(i),
      withdrawnAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    }))
  )
}

async function list(id = campaignId, query = "") {
  const res = await GET(
    new NextRequest(
      `http://localhost:3000/api/campaigns/${id}/withdrawals${query}`
    ),
    { params: Promise.resolve({ id }) }
  )
  const body = (await res.json()) as {
    data: CampaignWithdrawalData[]
    pagination: Pagination
    errors?: Record<string, string[]>
  }
  return {
    ...body,
    status: res.status,
    amounts: body.data?.map((withdrawal) => withdrawal.amount),
  }
}

beforeEach(async () => {
  await cleanUp()
  const [user] = await db
    .insert(users)
    .values({
      role: "fundraiser",
      email: "campaign-withdrawals-test@pawfund.local",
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
  const campaign = {
    fundraiserId: user.id,
    title: "Help the cats of Bandung",
    shortDescription: "Food and medicine.",
    story: "These cats need your help.",
    imageObjectKey: "campaigns/test/cat.png",
    country: "Indonesia",
    zipCode: "40111",
    status: "active" as const,
    goalAmount: BigInt(100_000_000),
    endAt: new Date("2030-01-01"),
  }
  const rows = await db
    .insert(campaigns)
    .values([campaign, campaign])
    .returning({ id: campaigns.id })
  campaignId = rows[0].id
  otherCampaignId = rows[1].id
})

afterEach(cleanUp)

describe("GET /api/campaigns/{id}/withdrawals", () => {
  test("returns only this campaign's withdrawals, newest first", async () => {
    await saveWithdrawals(3)
    await saveWithdrawals(1, otherCampaignId)

    const res = await list()
    expect(res.status).toBe(200)
    expect(res.amounts).toEqual([3, 2, 1])
    const txHash = `0x${campaignId.replaceAll("-", "")}${"0".repeat(32)}`
    expect(res.data[2]).toEqual({
      id: `${txHash}-0`,
      amount: 1,
      withdrawnOn: "2026-01-01T00:00:00.000Z",
      txHash,
    })
  })

  test("returns an empty page without withdrawals", async () => {
    const res = await list()
    expect(res.status).toBe(200)
    expect(res.data).toEqual([])
    expect(res.pagination.totalItems).toBe(0)
  })

  test("splits withdrawals into pages", async () => {
    await saveWithdrawals(5)
    expect((await list(campaignId, "?pageSize=2")).amounts).toEqual([5, 4])
    const past = await list(campaignId, "?pageSize=2&page=9")
    expect(past.amounts).toEqual([1])
    expect(past.pagination).toEqual({
      current: 3,
      pageSize: 2,
      totalPages: 3,
      totalItems: 5,
    })
  })

  test.each([
    ["pending", 404],
    ["failed", 404],
    ["cancelled", 200],
  ] as const)("returns a %s campaign with %p", async (status, expected) => {
    await saveWithdrawals(1)
    await db
      .update(campaigns)
      .set({ status })
      .where(eq(campaigns.id, campaignId))
    expect((await list()).status).toBe(expected)
  })

  test("returns 404 for an unknown or invalid id", async () => {
    const unknown = "33333333-3333-4333-8333-333333333333"
    expect((await list(unknown)).status).toBe(404)
    expect((await list("1")).status).toBe(404)
  })

  test.each([
    ["page", "0"],
    ["pageSize", "101"],
  ])("rejects %s=%s", async (field, value) => {
    const res = await list(campaignId, `?${field}=${value}`)
    expect(res.status).toBe(422)
    expect(Object.keys(res.errors!)).toEqual([field])
  })
})
