import { signSessionToken } from "@/lib/auth"
import type { StorageConfig } from "@/lib/storage/config"
import { beforeEach, describe, expect, mock, test } from "bun:test"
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

const UNREGISTERED = "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955"

function post(body: unknown) {
  return POST(
    new NextRequest("http://localhost:3000/api/uploads/profile-image/presign", {
      method: "POST",
      body: JSON.stringify(body),
    })
  )
}

beforeEach(async () => {
  sessionToken = await signSessionToken({
    address: UNREGISTERED,
    chainId: 84532,
  })
  storageConfig = {
    endpoint: "https://storage.example.com",
    region: "auto",
    bucket: "pawfund",
    accessKeyId: "test-key",
    secretAccessKey: "test-secret",
  }
})

describe("POST /api/uploads/profile-image/presign", () => {
  test("requires a session", async () => {
    sessionToken = undefined
    const res = await post({ contentType: "image/png", size: 1024 })
    expect(res.status).toBe(401)
  })

  test("returns 503 when storage is not configured", async () => {
    storageConfig = null
    const res = await post({ contentType: "image/png", size: 1024 })
    expect(res.status).toBe(503)
  })

  test("signs an upload under the wallet's prefix before registration", async () => {
    const res = await post({ contentType: "image/png", size: 1024 })
    expect(res.status).toBe(200)
    expect((await res.json()).data.objectKey).toMatch(
      new RegExp(`^profiles/${UNREGISTERED}/[0-9a-f-]{36}\\.png$`)
    )
  })

  test("rejects an unsupported image", async () => {
    const res = await post({ contentType: "image/svg+xml", size: 1024 })
    expect(res.status).toBe(422)
  })
})
