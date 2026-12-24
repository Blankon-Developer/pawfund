import { db } from "@/db"
import { campaigns, fundraisers, users } from "@/db/schema"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { eq } from "drizzle-orm"
import { NextRequest } from "next/server"
import { GET } from "../route"

const FUNDRAISER = "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
const EMAIL = "campaign-detail-test@pawfund.local"
const DAY_MS = 24 * 60 * 60 * 1000
const NOT_FOUND = { code: "CAMPAIGN_NOT_FOUND", message: "Campaign not found." }

let fundraiserId: string

async function cleanUp() {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.walletAddress, FUNDRAISER))
  if (!user) return
  await db.delete(campaigns).where(eq(campaigns.fundraiserId, user.id))
  await db.delete(users).where(eq(users.id, user.id))
}

async function insertCampaign(
  values: Partial<typeof campaigns.$inferInsert> = {}
) {
  const [row] = await db
    .insert(campaigns)
    .values({
      fundraiserId,
      title: "Help the cats of Bandung",
      shortDescription: "Food and medicine for forty stray cats.",
      story: "These cats need your help.",
      imageObjectKey: `campaigns/${fundraiserId}/cat.png`,
      country: "Indonesia",
      zipCode: "40111",
      status: "active",
      goalAmount: BigInt(1_234_560_000),
      raisedAmount: BigInt(500_000),
      donorCount: 3,
      endAt: new Date(Date.now() + 7 * DAY_MS),
      ...values,
    })
    .returning()
  return row
}

function get(id: string) {
  return GET(new NextRequest(`http://localhost:3000/api/campaigns/${id}`), {
    params: Promise.resolve({ id }),
  })
}

beforeEach(async () => {
  await cleanUp()
  const [user] = await db
    .insert(users)
    .values({ role: "fundraiser", email: EMAIL, walletAddress: FUNDRAISER })
    .returning({ id: users.id })
  fundraiserId = user.id
  await db.insert(fundraisers).values({
    id: user.id,
    name: "Cat Shelter",
    contactName: "Private Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
})

afterEach(cleanUp)

describe("GET /api/campaigns/[id]", () => {
  test("returns an active campaign with its fundraiser", async () => {
    const row = await insertCampaign()

    const res = await get(row.id)
    expect(res.status).toBe(200)
    const { code, data } = await res.json()

    expect(code).toBe("CAMPAIGN_RETRIEVED")
    expect(data).toMatchObject({
      id: row.id,
      title: row.title,
      goalAmount: 1234.56,
      raisedAmount: 0.5,
      donorCount: 3,
      endAt: row.endAt.toISOString(),
      status: "active",
      fundraiser: {
        id: fundraiserId,
        name: "Cat Shelter",
        address: FUNDRAISER,
        imageUrl: null,
      },
    })
  })

  test("keeps the fundraiser's contact details private", async () => {
    const row = await insertCampaign()
    const body = await (await get(row.id)).text()

    expect(body).not.toContain(EMAIL)
    expect(body).not.toContain("Private Contact")
    expect(body).not.toContain("+620000000")
  })

  test("reports an ended active campaign as completed", async () => {
    const row = await insertCampaign({ endAt: new Date(Date.now() - 1000) })
    expect((await (await get(row.id)).json()).data.status).toBe("completed")
  })

  test("returns a cancelled campaign, also after it ended", async () => {
    const row = await insertCampaign({
      status: "cancelled",
      endAt: new Date(Date.now() - 1000),
    })
    const res = await get(row.id)
    expect(res.status).toBe(200)
    expect((await res.json()).data.status).toBe("cancelled")
  })

  test.each(["pending", "failed"] as const)(
    "hides a %s campaign",
    async (status) => {
      const row = await insertCampaign({ status })
      const res = await get(row.id)
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual(NOT_FOUND)
    }
  )

  test.each(["33333333-3333-4333-8333-333333333333", "not-a-uuid", FUNDRAISER])(
    "returns 404 for unknown id %s",
    async (id) => {
      const res = await get(id)
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual(NOT_FOUND)
    }
  )
})
