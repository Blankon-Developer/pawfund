import { db } from "@/db"
import { campaigns, fundraisers, supporters, users } from "@/db/schema"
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

const FUNDRAISER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const SUPPORTER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
const UNREGISTERED = "0x90F79bf6EB2c4f870365E785982E1f101E93b906"
const OTHER_FUNDRAISER_ID = "11111111-1111-4111-8111-111111111111"
const IMAGE_NAME = "22222222-2222-4222-8222-222222222222.png"
const DAY_MS = 24 * 60 * 60 * 1000

let fundraiserId: string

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

function validBody() {
  return {
    title: "Help the cats of Bandung",
    shortDescription: "Food and medicine for forty stray cats in Bandung.",
    story: "These cats need your help. ".repeat(10),
    goalAmount: 1234.56,
    endAt: new Date(Date.now() + 7 * DAY_MS).toISOString(),
    imageObjectKey: `campaigns/${fundraiserId}/${IMAGE_NAME}`,
    country: "Indonesia",
    zipCode: "40111",
  }
}

function post(body: unknown) {
  return POST(
    new NextRequest("http://localhost:3000/api/fundraiser/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  )
}

beforeEach(async () => {
  await cleanUp()

  const [fundraiser, supporter] = await db
    .insert(users)
    .values([
      {
        role: "fundraiser",
        email: "fundraiser-campaign-test@pawfund.local",
        walletAddress: FUNDRAISER,
      },
      {
        role: "supporter",
        email: "supporter-campaign-test@pawfund.local",
        walletAddress: SUPPORTER,
      },
    ])
    .returning({ id: users.id })

  fundraiserId = fundraiser.id
  await db.insert(fundraisers).values({
    id: fundraiser.id,
    name: "Cat Shelter",
    contactName: "Test Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
  await db.insert(supporters).values({ id: supporter.id, name: "Supporter" })
})

afterEach(cleanUp)

describe("POST /api/fundraiser/campaigns", () => {
  test("requires a session", async () => {
    expect((await post(validBody())).status).toBe(401)
  })

  test("rejects supporters and unregistered wallets", async () => {
    await signIn(SUPPORTER)
    expect((await post(validBody())).status).toBe(403)

    await signIn(UNREGISTERED)
    expect((await post(validBody())).status).toBe(403)
  })

  test("rejects a deleted fundraiser", async () => {
    await db
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.id, fundraiserId))
    await signIn(FUNDRAISER)
    expect((await post(validBody())).status).toBe(403)
  })

  test("saves a pending campaign with contract-ready values", async () => {
    await signIn(FUNDRAISER)
    const body = validBody()
    body.endAt = body.endAt.replace(/\.\d{3}Z$/, ".789Z")

    const res = await post(body)
    expect(res.status).toBe(201)
    const { code, data } = await res.json()
    const endAt = body.endAt.replace(".789Z", ".000Z")

    expect(code).toBe("CAMPAIGN_CREATED")
    expect(data).toMatchObject({
      title: body.title,
      goalAmount: 1234.56,
      raisedAmount: 0,
      donorCount: 0,
      endAt,
      contractAddress: null,
      status: "pending",
    })

    const [row] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, data.id))
    expect(row.fundraiserId).toBe(fundraiserId)
    expect(row.goalAmount).toBe(BigInt(1_234_560_000))
    expect(row.endAt.toISOString()).toBe(endAt)
    expect(row.status).toBe("pending")
    expect(row.imageObjectKey).toBe(body.imageObjectKey)
  })

  test("ignores fields the client must not set", async () => {
    await signIn(FUNDRAISER)
    const res = await post({
      ...validBody(),
      status: "active",
      raisedAmount: 999,
      donorCount: 5,
    })
    expect((await res.json()).data).toMatchObject({
      status: "pending",
      raisedAmount: 0,
      donorCount: 0,
    })
  })

  test("keeps the largest accepted goal exact", async () => {
    await signIn(FUNDRAISER)
    const res = await post({ ...validBody(), goalAmount: 999_999_999.999999 })
    const { data } = await res.json()
    expect(data.goalAmount).toBe(999_999_999.999999)

    const [row] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, data.id))
    expect(row.goalAmount).toBe(BigInt("999999999999999"))
  })

  test("rejects malformed JSON", async () => {
    await signIn(FUNDRAISER)
    expect((await post("{")).status).toBe(422)
  })

  test.each([
    ["title", "Too short"],
    ["title", " ".repeat(30)],
    ["title", "a".repeat(101)],
    ["shortDescription", "a".repeat(501)],
    ["story", "a".repeat(99)],
    ["goalAmount", 0],
    ["goalAmount", -1],
    ["goalAmount", "100"],
    ["goalAmount", 0.0000001],
    ["goalAmount", 1.2345678],
    ["goalAmount", 1_000_000_001],
    ["endAt", "tomorrow"],
    ["endAt", new Date(Date.now() + DAY_MS - 60_000).toISOString()],
    ["imageObjectKey", `campaigns/${OTHER_FUNDRAISER_ID}/${IMAGE_NAME}`],
    ["imageObjectKey", "https://example.com/cat.png"],
    ["country", ""],
    ["zipCode", "1".repeat(21)],
  ])("rejects an invalid %s: %p", async (field, value) => {
    await signIn(FUNDRAISER)
    const res = await post({ ...validBody(), [field]: value })
    expect(res.status).toBe(422)
    expect(Object.keys((await res.json()).errors)).toEqual([field])

    const saved = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.fundraiserId, fundraiserId))
    expect(saved).toHaveLength(0)
  })
})
