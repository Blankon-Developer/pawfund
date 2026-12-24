import { db } from "@/db"
import { fundraisers, supporters, users } from "@/db/schema"
import { findAuthProfileByWallet, signSessionToken } from "@/lib/auth"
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
  supporter: (await import("../supporter/route")).POST,
  fundraiser: (await import("../fundraiser/route")).POST,
}

const WALLET = "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc"
const OTHER_WALLET = "0x976EA74026E726554dB657fA54763abd0C3a0aa9"
const IMAGE_NAME = "22222222-2222-4222-8222-222222222222.png"
const IMAGE_KEY = `profiles/${WALLET}/${IMAGE_NAME}`
const EMAIL = "register-test@pawfund.local"

const supporterBody = {
  name: "Alice",
  email: EMAIL,
  imageObjectKey: IMAGE_KEY,
}
const fundraiserBody = {
  ...supporterBody,
  name: "Cat Shelter",
  contactPerson: { name: "Budi", phone: "+628123456789" },
  socialUrl: "https://example.com/shelter",
  country: "Indonesia",
  zipCode: "40111",
}

async function signIn(address: `0x${string}`) {
  sessionToken = await signSessionToken({ address, chainId: 84532 })
}

async function cleanUp() {
  sessionToken = undefined
  await db
    .delete(users)
    .where(inArray(users.walletAddress, [WALLET, OTHER_WALLET]))
}

function post(role: keyof typeof routes, body: unknown) {
  return routes[role](
    new NextRequest(`http://localhost:3000/api/register/${role}`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  )
}

const findUsers = () =>
  db
    .select()
    .from(users)
    .where(inArray(users.walletAddress, [WALLET, OTHER_WALLET]))

beforeEach(async () => {
  await cleanUp()
  await signIn(WALLET)
})
afterEach(cleanUp)

describe("POST /api/register/*", () => {
  test("requires a session and valid JSON", async () => {
    expect((await post("supporter", "{")).status).toBe(422)
    expect((await post("fundraiser", "{")).status).toBe(422)

    sessionToken = undefined
    expect((await post("supporter", supporterBody)).status).toBe(401)
    expect((await post("fundraiser", fundraiserBody)).status).toBe(401)
  })

  test("registers a supporter for the session wallet", async () => {
    const res = await post("supporter", {
      ...supporterBody,
      email: " Register-Test@Pawfund.local ",
      role: "fundraiser",
      walletAddress: OTHER_WALLET,
    })
    expect(res.status).toBe(201)
    const imageUrl = `https://images.example.com/${IMAGE_KEY}`
    expect((await res.json()).data).toEqual({
      name: "Alice",
      email: EMAIL,
      walletAddress: WALLET,
      role: "supporter",
      imageUrl,
    })

    const [user] = await findUsers()
    expect(user).toMatchObject({
      role: "supporter",
      email: EMAIL,
      walletAddress: WALLET,
    })
    const [profile] = await db
      .select()
      .from(supporters)
      .where(eq(supporters.id, user.id))
    expect(profile).toMatchObject({ name: "Alice", imageObjectKey: IMAGE_KEY })

    expect(await findAuthProfileByWallet(WALLET, 84532)).toMatchObject({
      name: "Alice",
      role: "supporter",
      imageUrl,
      isNotRegistered: false,
    })
  })

  test("registers a fundraiser without an image", async () => {
    const res = await post("fundraiser", {
      ...fundraiserBody,
      imageObjectKey: undefined,
    })
    expect(res.status).toBe(201)
    const { data } = await res.json()
    expect(data).toMatchObject({
      role: "fundraiser",
      walletAddress: WALLET,
      contactPerson: fundraiserBody.contactPerson,
    })
    expect(data.imageUrl).toBeUndefined()

    const [user] = await findUsers()
    const [profile] = await db
      .select()
      .from(fundraisers)
      .where(eq(fundraisers.id, user.id))
    expect(profile).toEqual({
      id: user.id,
      name: "Cat Shelter",
      imageObjectKey: null,
      contactName: "Budi",
      contactPhone: "+628123456789",
      socialUrl: "https://example.com/shelter",
      country: "Indonesia",
      zipCode: "40111",
    })
  })

  test("rejects a wallet that is already registered", async () => {
    await post("supporter", supporterBody)
    const res = await post("fundraiser", fundraiserBody)
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe("WALLET_ALREADY_REGISTERED")
    expect(await findUsers()).toHaveLength(1)
  })

  test("rejects an email in use, whatever its casing", async () => {
    await post("supporter", supporterBody)
    await signIn(OTHER_WALLET)
    const res = await post("supporter", {
      name: "Bob",
      email: EMAIL.toUpperCase(),
    })
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe("EMAIL_ALREADY_REGISTERED")
    expect(await findUsers()).toHaveLength(1)
  })

  test("registers once when requests arrive together", async () => {
    const responses = await Promise.all(
      [1, 2, 3, 4].map((n) =>
        post("supporter", { name: "Alice", email: `${n}-${EMAIL}` })
      )
    )
    expect(responses.map((res) => res.status).sort()).toEqual([
      201, 409, 409, 409,
    ])
    expect(await findUsers()).toHaveLength(1)
  })

  test("lets a deleted user's wallet and email register again", async () => {
    await post("supporter", supporterBody)
    await db
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.walletAddress, WALLET))
    expect((await post("fundraiser", fundraiserBody)).status).toBe(201)
  })

  test.each([
    ["name", "  "],
    ["name", "a".repeat(256)],
    ["email", "not-an-email"],
    ["imageObjectKey", `profiles/${OTHER_WALLET}/${IMAGE_NAME}`],
    ["imageObjectKey", "https://example.com/cat.png"],
    ["contactPerson", undefined],
    ["contactPerson", { name: "Budi", phone: "08123456789" }],
    ["socialUrl", "javascript:alert(1)"],
    ["country", ""],
    ["zipCode", "1".repeat(21)],
  ])("rejects an invalid %s: %p", async (field, value) => {
    const res = await post("fundraiser", { ...fundraiserBody, [field]: value })
    expect(res.status).toBe(422)
    expect(Object.keys((await res.json()).errors)).toEqual([field])
    expect(await findUsers()).toHaveLength(0)
  })
})
