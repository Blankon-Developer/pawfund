import { db } from "@/db"
import { authNonces } from "@/db/schema"
import { afterEach, describe, expect, test } from "bun:test"
import { eq } from "drizzle-orm"
import { privateKeyToAccount } from "viem/accounts"
import { AuthError } from "../errors"
import {
  createAuthChallenge,
  verifyAuthChallenge,
  type SiweVerifier,
} from "../siwe"

const TEST_ACCOUNT = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
)
const OTHER_ACCOUNT = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
)

const createdNonces: string[] = []

afterEach(async () => {
  for (const nonce of createdNonces.splice(0)) {
    await db.delete(authNonces).where(eq(authNonces.nonce, nonce))
  }
})

describe("SIWE challenge & verification", () => {
  test("rejects invalid wallet address with 422", async () => {
    await expect(createAuthChallenge("not-an-address")).rejects.toMatchObject({
      status: 422,
      code: "VALIDATION_ERROR",
    })
  })

  test("verifies EOA signature and consumes nonce atomically", async () => {
    const challenge = await createAuthChallenge(
      TEST_ACCOUNT.address.toLowerCase()
    )
    createdNonces.push(challenge.nonce)

    const signature = await TEST_ACCOUNT.signMessage({
      message: challenge.message,
    })

    const verified = await verifyAuthChallenge({
      message: challenge.message,
      signature,
    })

    expect(verified).toEqual({
      address: TEST_ACCOUNT.address,
      chainId: 84532,
    })

    // Replaying the exact same signed message must fail
    await expect(
      verifyAuthChallenge({
        message: challenge.message,
        signature,
      })
    ).rejects.toMatchObject({
      status: 401,
      code: "SIWE_VERIFICATION_FAILED",
    })
  })

  test("prevents concurrent replay race conditions", async () => {
    const challenge = await createAuthChallenge(TEST_ACCOUNT.address)
    createdNonces.push(challenge.nonce)

    const signature = await TEST_ACCOUNT.signMessage({
      message: challenge.message,
    })

    const results = await Promise.allSettled([
      verifyAuthChallenge({ message: challenge.message, signature }),
      verifyAuthChallenge({ message: challenge.message, signature }),
    ])

    const fulfilled = results.filter((r) => r.status === "fulfilled")
    const rejected = results.filter((r) => r.status === "rejected")

    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
  })

  test("rejects signature from a different wallet without burning the nonce", async () => {
    const challenge = await createAuthChallenge(TEST_ACCOUNT.address)
    createdNonces.push(challenge.nonce)

    const wrongSignature = await OTHER_ACCOUNT.signMessage({
      message: challenge.message,
    })

    await expect(
      verifyAuthChallenge({
        message: challenge.message,
        signature: wrongSignature,
      })
    ).rejects.toBeInstanceOf(AuthError)

    // Legitimate owner can still verify the pending nonce
    const validSignature = await TEST_ACCOUNT.signMessage({
      message: challenge.message,
    })
    const verified = await verifyAuthChallenge({
      message: challenge.message,
      signature: validSignature,
    })
    expect(verified.address).toBe(TEST_ACCOUNT.address)
  })

  test("rejects expired challenge", async () => {
    const challenge = await createAuthChallenge(TEST_ACCOUNT.address)
    createdNonces.push(challenge.nonce)

    const signature = await TEST_ACCOUNT.signMessage({
      message: challenge.message,
    })

    const futureTime = new Date(challenge.expiresAt.getTime() + 60_000)

    await expect(
      verifyAuthChallenge(
        { message: challenge.message, signature },
        { now: futureTime }
      )
    ).rejects.toMatchObject({
      status: 401,
      code: "SIWE_VERIFICATION_FAILED",
    })
  })

  test("rejects tampered SIWE message", async () => {
    const challenge = await createAuthChallenge(TEST_ACCOUNT.address)
    createdNonces.push(challenge.nonce)

    const tamperedMessage = challenge.message.replace(
      "Sign in to Pawfund.",
      "Sign in to EvilApp."
    )
    const signature = await TEST_ACCOUNT.signMessage({
      message: tamperedMessage,
    })

    await expect(
      verifyAuthChallenge({ message: tamperedMessage, signature })
    ).rejects.toMatchObject({
      status: 401,
      code: "SIWE_VERIFICATION_FAILED",
    })
  })

  test("accepts ERC-6492 / EIP-1271 smart account signatures longer than 65 bytes", async () => {
    const challenge = await createAuthChallenge(TEST_ACCOUNT.address)
    createdNonces.push(challenge.nonce)

    // Simulated ERC-6492 counterfactual signature (> 65 bytes, ends with ERC-6492 magic suffix)
    const smartAccountSignature =
      `0x${"ab".repeat(160)}6492649264926492649264926492649264926492649264926492649264926492` as `0x${string}`

    let receivedSignature: string | undefined
    const mockVerifier: SiweVerifier = {
      verifySiweMessage: async (params) => {
        receivedSignature = params.signature
        return true
      },
    }

    const verified = await verifyAuthChallenge(
      {
        message: challenge.message,
        signature: smartAccountSignature,
      },
      { verifier: mockVerifier }
    )

    expect(receivedSignature).toBe(smartAccountSignature)
    expect(verified.address).toBe(TEST_ACCOUNT.address)
  })
})
