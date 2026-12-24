import { db } from "@/db"
import { fundraisers, supporters, users } from "@/db/schema"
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
mock.module("@/lib/storage/config", () => ({
  getStorageConfig: () => null,
  getStoragePublicUrl: () => "https://images.example.com",
}))

const routes = {
  supporter: await import("../supporter/profile/route"),
  fundraiser: await import("../fundraiser/profile/route"),
}
type TestRole = keyof typeof routes
const ROLES: TestRole[] = ["supporter", "fundraiser"]

const WALLETS = {
  supporter: "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955",
  fundraiser: "0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f",
  unregistered: "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720",
} as const
const EMAILS = {
  supporter: "profile-supporter@pawfund.local",
  fundraiser: "profile-fundraiser@pawfund.local",
}
const imageKey = (wallet: string, digit = "3") =>
  `profiles/${wallet}/${"00000000-0000-0000-0000-000000000000".replaceAll("0", digit)}.png`

const bodies = {
  supporter: { name: "Alice Updated", email: "profile-new@pawfund.local" },
  fundraiser: {
    name: "Dog Shelter",
    email: "profile-new@pawfund.local",
    contactPerson: { name: "Siti", phone: "+14161234567" },
    socialUrl: "https://example.com/dogs",
    country: "Canada",
    zipCode: "M5V 2T6",
  },
}

async function signIn(address: `0x${string}`) {
  sessionToken = await signSessionToken({ address, chainId: 84532 })
}

async function cleanUp() {
  sessionToken = undefined
  await db
    .delete(users)
    .where(inArray(users.walletAddress, Object.values(WALLETS)))
}

const get = (role: TestRole) => routes[role].GET()

const put = (role: TestRole, body: unknown) =>
  routes[role].PUT(
    new NextRequest(`http://localhost:3000/api/${role}/profile`, {
      method: "PUT",
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  )

const readData = async (res: Response) => (await res.json()).data

beforeEach(async () => {
  await cleanUp()
  const [supporter] = await db
    .insert(users)
    .values({
      role: "supporter",
      email: EMAILS.supporter,
      walletAddress: WALLETS.supporter,
    })
    .returning()
  await db.insert(supporters).values({
    id: supporter.id,
    name: "Alice",
    imageObjectKey: imageKey(WALLETS.supporter),
  })
  const [fundraiser] = await db
    .insert(users)
    .values({
      role: "fundraiser",
      email: EMAILS.fundraiser,
      walletAddress: WALLETS.fundraiser,
    })
    .returning()
  await db.insert(fundraisers).values({
    id: fundraiser.id,
    name: "Cat Shelter",
    imageObjectKey: imageKey(WALLETS.fundraiser),
    contactName: "Budi",
    contactPhone: "+628123456789",
    country: "Indonesia",
    zipCode: "40111",
  })
})
afterEach(cleanUp)

describe("GET /api/*/profile", () => {
  test("returns the supporter's profile", async () => {
    await signIn(WALLETS.supporter)
    const res = await get("supporter")
    expect(res.status).toBe(200)
    expect(await readData(res)).toEqual({
      name: "Alice",
      email: EMAILS.supporter,
      walletAddress: WALLETS.supporter,
      imageUrl: `https://images.example.com/${imageKey(WALLETS.supporter)}`,
    })
  })

  test("returns the fundraiser's profile", async () => {
    await signIn(WALLETS.fundraiser)
    const res = await get("fundraiser")
    expect(res.status).toBe(200)
    expect(await readData(res)).toEqual({
      name: "Cat Shelter",
      email: EMAILS.fundraiser,
      contactPerson: { name: "Budi", phone: "+628123456789" },
      socialUrl: null,
      country: "Indonesia",
      zipCode: "40111",
      walletAddress: WALLETS.fundraiser,
      imageUrl: `https://images.example.com/${imageKey(WALLETS.fundraiser)}`,
    })
  })
})

describe("PUT /api/*/profile", () => {
  test.each(ROLES)("updates only the signed-in %s", async (role) => {
    await signIn(WALLETS[role])
    const res = await put(role, {
      ...bodies[role],
      email: " Profile-New@Pawfund.local ",
      role: "admin",
      walletAddress: WALLETS.unregistered,
    })
    expect(res.status).toBe(200)
    const data = await readData(res)
    expect(data).toEqual({
      ...bodies[role],
      walletAddress: WALLETS[role],
      // An omitted image is kept.
      imageUrl: `https://images.example.com/${imageKey(WALLETS[role])}`,
    })
    expect(await readData(await get(role))).toEqual(data)

    const other = role === "supporter" ? "fundraiser" : "supporter"
    await signIn(WALLETS[other])
    expect((await readData(await get(other))).email).toBe(EMAILS[other])
  })

  test.each(ROLES)("replaces and removes the %s's image", async (role) => {
    await signIn(WALLETS[role])
    const newKey = imageKey(WALLETS[role], "4")
    const replaced = await put(role, {
      ...bodies[role],
      imageObjectKey: newKey,
    })
    expect((await readData(replaced)).imageUrl).toBe(
      `https://images.example.com/${newKey}`
    )

    // Also covers saving again with the user's own, unchanged email.
    const removed = await put(role, { ...bodies[role], imageObjectKey: null })
    expect(removed.status).toBe(200)
    expect((await readData(removed)).imageUrl).toBeNull()
  })

  test.each(ROLES)("rejects an email in use, for a %s", async (role) => {
    await signIn(WALLETS[role])
    const before = await readData(await get(role))
    const other = role === "supporter" ? "fundraiser" : "supporter"
    const res = await put(role, {
      ...bodies[role],
      email: EMAILS[other].toUpperCase(),
    })
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe("EMAIL_ALREADY_REGISTERED")
    expect(await readData(await get(role))).toEqual(before)
  })

  test.each([
    ["name", " "],
    ["email", "not-an-email"],
    ["email", undefined],
    ["imageObjectKey", imageKey(WALLETS.supporter)],
    ["contactPerson", { name: "Siti", phone: "0812" }],
    ["socialUrl", "javascript:alert(1)"],
    ["country", ""],
    ["zipCode", "1".repeat(21)],
  ])("rejects an invalid %s: %p", async (field, value) => {
    await signIn(WALLETS.fundraiser)
    const before = await readData(await get("fundraiser"))
    const res = await put("fundraiser", {
      ...bodies.fundraiser,
      [field]: value,
    })
    expect(res.status).toBe(422)
    expect(Object.keys((await res.json()).errors)).toEqual([field])
    expect(await readData(await get("fundraiser"))).toEqual(before)
  })

  test.each(ROLES)("rejects invalid JSON from a %s", async (role) => {
    await signIn(WALLETS[role])
    expect((await put(role, "{")).status).toBe(422)
  })
})

describe("access to /api/*/profile", () => {
  const statuses = async (role: TestRole) => [
    (await get(role)).status,
    (await put(role, bodies[role])).status,
  ]

  test.each(ROLES)("limits the %s profile to its role", async (role) => {
    expect(await statuses(role)).toEqual([401, 401])

    await signIn(WALLETS.unregistered)
    expect(await statuses(role)).toEqual([403, 403])

    await signIn(WALLETS[role === "supporter" ? "fundraiser" : "supporter"])
    expect(await statuses(role)).toEqual([403, 403])
  })

  test.each(ROLES)("rejects a deleted %s", async (role) => {
    await db
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.walletAddress, WALLETS[role]))
    await signIn(WALLETS[role])
    expect(await statuses(role)).toEqual([403, 403])
  })
})
