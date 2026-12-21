import { describe, expect, test } from "bun:test"
import { signSessionToken, verifySessionToken } from "../session"

describe("session JWT helpers", () => {
  const testAddress = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266"
  const checksummedAddress = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"

  test("signs and verifies a valid session token with checksummed address", async () => {
    const token = await signSessionToken({
      address: testAddress as `0x${string}`,
      chainId: 84532,
    })

    const session = await verifySessionToken(token)
    expect(session).toEqual({
      address: checksummedAddress,
      chainId: 84532,
    })
  })

  test("rejects missing or malformed tokens", async () => {
    expect(await verifySessionToken(undefined)).toBeNull()
    expect(await verifySessionToken("")).toBeNull()
    expect(await verifySessionToken("not-a-jwt")).toBeNull()
  })

  test("rejects tampered tokens", async () => {
    const token = await signSessionToken({
      address: checksummedAddress,
      chainId: 84532,
    })
    const parts = token.split(".")
    const tampered = `${parts[0]}.${parts[1]}.tampered_signature`

    expect(await verifySessionToken(tampered)).toBeNull()
  })

  test("rejects expired tokens", async () => {
    const token = await signSessionToken(
      {
        address: checksummedAddress,
        chainId: 84532,
      },
      { ttlSeconds: -10 }
    )

    expect(await verifySessionToken(token)).toBeNull()
  })
})
