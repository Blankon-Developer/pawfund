import { db } from "@/db"
import {
  campaignReports,
  campaigns,
  fundraisers,
  supporters,
  users,
} from "@/db/schema"
import { signSessionToken } from "@/lib/auth"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { eq, inArray } from "drizzle-orm"
import { NextRequest } from "next/server"

let sessionToken: string | undefined

mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      sessionToken ? { name, value: sessionToken } : undefined,
  }),
}))

const { POST } = await import("../route")

const FUNDRAISER = "0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f"
const SUPPORTER = "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720"
const UNREGISTERED = "0xdD2FD4581271e230360230F9337D5c0430Bf44C0"

let campaignId: string

async function signIn(address: `0x${string}`) {
  sessionToken = await signSessionToken({ address, chainId: 84532 })
}

async function cleanUp() {
  sessionToken = undefined
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.walletAddress, [FUNDRAISER, SUPPORTER]))
  const ids = rows.map((row) => row.id)
  if (ids.length === 0) return
  await db.delete(campaigns).where(inArray(campaigns.fundraiserId, ids))
  await db.delete(users).where(inArray(users.id, ids))
}

const report = { reason: "scam", details: "The photos are stolen." }

async function send(body: unknown = report, id = campaignId) {
  const res = await POST(
    new NextRequest(`http://localhost:3000/api/campaigns/${id}/reports`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  )
  const { code, errors } = (await res.json()) as {
    code: string
    errors?: Record<string, string[]>
  }
  return { status: res.status, code, errors }
}

const getReports = () =>
  db
    .select({
      reason: campaignReports.reason,
      details: campaignReports.details,
      wallet: users.walletAddress,
    })
    .from(campaignReports)
    .innerJoin(users, eq(users.id, campaignReports.reporterId))
    .where(eq(campaignReports.campaignId, campaignId))

beforeEach(async () => {
  await cleanUp()
  const [fundraiser, supporter] = await db
    .insert(users)
    .values([
      {
        role: "fundraiser",
        email: "campaign-reports-fundraiser@pawfund.local",
        walletAddress: FUNDRAISER,
      },
      {
        role: "supporter",
        email: "campaign-reports@pawfund.local",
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
      status: "active",
      goalAmount: BigInt(100_000_000),
      endAt: new Date("2030-01-01"),
    })
    .returning({ id: campaigns.id })
  campaignId = campaign.id
})

afterEach(cleanUp)

describe("POST /api/campaigns/{id}/reports", () => {
  test("requires a registered user", async () => {
    expect((await send()).status).toBe(401)
    await signIn(UNREGISTERED)
    expect((await send()).status).toBe(403)
    expect(await getReports()).toEqual([])
  })

  test("saves one report per user", async () => {
    await signIn(SUPPORTER)
    expect((await send()).status).toBe(201)
    expect(await send({ reason: "other", details: "Again" })).toMatchObject({
      status: 409,
      code: "ALREADY_REPORTED",
    })
    expect(await getReports()).toEqual([
      { ...report, reason: "scam", wallet: SUPPORTER },
    ])
  })

  test("does not let fundraisers report their own campaign", async () => {
    await signIn(FUNDRAISER)
    expect(await send()).toMatchObject({ status: 403, code: "OWN_CAMPAIGN" })
    expect(await getReports()).toEqual([])
  })

  test.each(["pending", "failed"] as const)(
    "returns 404 for a %s campaign",
    async (status) => {
      await signIn(SUPPORTER)
      await db
        .update(campaigns)
        .set({ status })
        .where(eq(campaigns.id, campaignId))
      expect((await send()).status).toBe(404)
    }
  )

  test("returns 404 for an unknown or invalid id", async () => {
    await signIn(SUPPORTER)
    const unknown = "33333333-3333-4333-8333-333333333333"
    expect((await send(report, unknown)).status).toBe(404)
    expect((await send(report, "1")).status).toBe(404)
  })

  test.each([
    ["an unknown reason", { reason: "spam", details: "" }, "reason"],
    ["no details for other", { reason: "other", details: " " }, "details"],
    ["long details", { reason: "scam", details: "a".repeat(1001) }, "details"],
    ["invalid JSON", "{", "body"],
  ])("rejects %s", async (_, body, field) => {
    await signIn(SUPPORTER)
    const res = await send(body)
    expect(res.status).toBe(422)
    expect(Object.keys(res.errors!)).toEqual([field])
  })
})
