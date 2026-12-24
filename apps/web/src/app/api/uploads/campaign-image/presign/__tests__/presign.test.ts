import { db } from "@/db"
import { fundraisers, users } from "@/db/schema"
import { signSessionToken } from "@/lib/auth"
import type { StorageConfig } from "@/lib/storage/config"
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { eq } from "drizzle-orm"
import { NextRequest } from "next/server"

let sessionToken: string | undefined
let storageConfig: StorageConfig | null = null

mock.module("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      sessionToken ? { name, value: sessionToken } : undefined,
  }),
}))
mock.module("@/lib/storage/config", () => ({
  getStorageConfig: () => storageConfig,
  getStoragePublicUrl: () => null,
}))

const { POST } = await import("../route")

const FUNDRAISER = "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65"

let fundraiserId: string

async function cleanUp() {
  sessionToken = undefined
  storageConfig = null
  await db.delete(users).where(eq(users.walletAddress, FUNDRAISER))
}

function post(body: unknown) {
  return POST(
    new NextRequest(
      "http://localhost:3000/api/uploads/campaign-image/presign",
      { method: "POST", body: JSON.stringify(body) }
    )
  )
}

beforeEach(async () => {
  await cleanUp()
  const [user] = await db
    .insert(users)
    .values({
      role: "fundraiser",
      email: "fundraiser-presign-test@pawfund.local",
      walletAddress: FUNDRAISER,
    })
    .returning({ id: users.id })
  fundraiserId = user.id
  await db.insert(fundraisers).values({
    id: user.id,
    name: "Cat Shelter",
    contactName: "Test Contact",
    contactPhone: "+620000000",
    country: "Indonesia",
    zipCode: "40111",
  })
  sessionToken = await signSessionToken({ address: FUNDRAISER, chainId: 84532 })
  storageConfig = {
    endpoint: "https://storage.example.com",
    region: "auto",
    bucket: "pawfund",
    accessKeyId: "test-key",
    secretAccessKey: "test-secret",
  }
})

afterEach(cleanUp)

describe("POST /api/uploads/campaign-image/presign", () => {
  test("requires a session", async () => {
    sessionToken = undefined
    const res = await post({ contentType: "image/png", size: 1024 })
    expect(res.status).toBe(401)
  })

  test("returns 503 when storage is not configured", async () => {
    storageConfig = null
    const res = await post({ contentType: "image/png", size: 1024 })
    expect(res.status).toBe(503)
    expect((await res.json()).code).toBe("STORAGE_NOT_CONFIGURED")
  })

  test("signs the content type and size under the fundraiser's prefix", async () => {
    const res = await post({ contentType: "image/webp", size: 1024 })
    expect(res.status).toBe(200)
    const { data } = await res.json()
    expect(data.objectKey).toMatch(
      new RegExp(`^campaigns/${fundraiserId}/[0-9a-f-]{36}\\.webp$`)
    )

    const url = new URL(data.url)
    expect(url.pathname).toBe(`/pawfund/${data.objectKey}`)
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300")
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host"
    )
    expect(data.url).not.toContain("test-secret")
  })

  test.each([
    ["contentType", { contentType: "image/svg+xml", size: 1024 }],
    ["size", { contentType: "image/png", size: 0 }],
    ["size", { contentType: "image/png", size: 3 * 1024 * 1024 + 1 }],
  ])("rejects an invalid %s: %p", async (field, body) => {
    const res = await post(body)
    expect(res.status).toBe(422)
    expect(Object.keys((await res.json()).errors)).toEqual([field])
  })
})
