import { db } from "@/db"
import { authNonces, supporters, users } from "@/db/schema"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { eq } from "drizzle-orm"
import { NextRequest } from "next/server"
import { privateKeyToAccount } from "viem/accounts"

type StoredCookie = {
  value: string
  options?: Record<string, unknown>
}

const cookieJar = new Map<string, StoredCookie>()

mock.module("@/lib/storage/config", () => ({
  getStorageConfig: () => null,
  getStoragePublicUrl: () => "https://images.example.com",
}))
mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = cookieJar.get(name)
      return entry ? { name, value: entry.value } : undefined
    },
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (options?.maxAge === 0 || value === "") {
        cookieJar.delete(name)
        return
      }
      cookieJar.set(name, { value, options })
    },
    delete: (name: string) => {
      cookieJar.delete(name)
    },
  }),
}))

const { POST: postMessage } = await import("../message/route")
const { POST: postVerify } = await import("../verify/route")
const { GET: getMe } = await import("../me/route")
const { POST: postLogout } = await import("../logout/route")

const TEST_ACCOUNT = privateKeyToAccount(
  "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6"
)

beforeEach(() => {
  cookieJar.clear()
})

afterEach(async () => {
  cookieJar.clear()
  await db
    .delete(authNonces)
    .where(eq(authNonces.walletAddress, TEST_ACCOUNT.address))
  await db.delete(users).where(eq(users.walletAddress, TEST_ACCOUNT.address))
})

describe("/api/auth/* route handlers", () => {
  test("POST /api/auth/message returns 422 on invalid address", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: "invalid" }),
    })

    const res = await postMessage(req)
    expect(res.status).toBe(422)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
  })

  test("full SIWE lifecycle: message -> verify (HttpOnly cookie) -> me -> logout -> me (401)", async () => {
    // 1. Request challenge message
    const msgRes = await postMessage(
      new NextRequest("http://localhost:3000/api/auth/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: TEST_ACCOUNT.address }),
      })
    )
    expect(msgRes.status).toBe(200)
    const msgBody = await msgRes.json()
    expect(msgBody.code).toBe("AUTH_MESSAGE_CREATED")
    expect(typeof msgBody.data.message).toBe("string")

    // 2. Sign and verify
    const signature = await TEST_ACCOUNT.signMessage({
      message: msgBody.data.message,
    })
    const verifyRes = await postVerify(
      new NextRequest("http://localhost:3000/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msgBody.data.message,
          signature,
        }),
      })
    )
    expect(verifyRes.status).toBe(200)
    const verifyBody = await verifyRes.json()
    expect(verifyBody.code).toBe("AUTH_VERIFIED")
    expect(verifyBody.data).toEqual({
      address: TEST_ACCOUNT.address,
      chainId: 84532,
      name: null,
      role: null,
      imageUrl: null,
      isNotRegistered: true,
    })
    expect(verifyBody.data.accessToken).toBeUndefined()

    const sessionCookie = cookieJar.get("pawfund_session")
    expect(sessionCookie).toBeDefined()
    expect(sessionCookie?.options?.httpOnly).toBe(true)
    expect(sessionCookie?.options?.sameSite).toBe("lax")

    // 3. GET /api/auth/me returns unregistered profile
    const meRes = await getMe()
    expect(meRes.status).toBe(200)
    const meBody = await meRes.json()
    expect(meBody.data.isNotRegistered).toBe(true)
    expect(meBody.data.address).toBe(TEST_ACCOUNT.address)

    // 4. Register user in DB and verify /api/auth/me reflects fresh DB profile immediately
    const [insertedUser] = await db
      .insert(users)
      .values({
        role: "supporter",
        email: "supporter-test@pawfund.local",
        walletAddress: TEST_ACCOUNT.address,
      })
      .returning({ id: users.id })

    await db.insert(supporters).values({
      id: insertedUser.id,
      name: "Supporter Alice",
      imageObjectKey: "profiles/alice.png",
    })

    const registeredMeRes = await getMe()
    expect(registeredMeRes.status).toBe(200)
    const registeredMeBody = await registeredMeRes.json()
    expect(registeredMeBody.data).toEqual({
      address: TEST_ACCOUNT.address,
      chainId: 84532,
      name: "Supporter Alice",
      role: "supporter",
      imageUrl: "https://images.example.com/profiles/alice.png",
      isNotRegistered: false,
    })

    // 5. Logout clears session cookie
    const logoutRes = await postLogout()
    expect(logoutRes.status).toBe(200)
    expect(cookieJar.has("pawfund_session")).toBe(false)

    // 6. GET /api/auth/me returns 401 after logout
    const afterLogoutRes = await getMe()
    expect(afterLogoutRes.status).toBe(401)
  })
})
