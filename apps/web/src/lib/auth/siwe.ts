import "server-only"

import { db } from "@/db"
import { authNonces } from "@/db/schema"
import { env } from "@/lib/env"
import { and, eq, gt, lt } from "drizzle-orm"
import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  isHex,
} from "viem"
import { base, baseSepolia } from "viem/chains"
import {
  createSiweMessage,
  generateSiweNonce,
  parseSiweMessage,
} from "viem/siwe"
import { AuthError } from "./errors"

export const CHALLENGE_TTL_MS = 5 * 60 * 1000 // 5 minutes

export type SiweVerifier = {
  verifySiweMessage: (params: {
    address?: `0x${string}`
    domain?: string
    message: string
    nonce?: string
    signature: `0x${string}`
    time?: Date
  }) => Promise<boolean>
}

function getTargetChain() {
  if (env.AUTH_CHAIN_ID === base.id) {
    return base
  }
  return baseSepolia
}

let cachedPublicClient: SiweVerifier | undefined

export function getAuthPublicClient(): SiweVerifier {
  if (!cachedPublicClient) {
    cachedPublicClient = createPublicClient({
      chain: getTargetChain(),
      transport: http(env.BASE_RPC_URL),
    })
  }
  return cachedPublicClient
}

export function getSiweOriginConfig() {
  const parsedUrl = new URL(env.NEXT_PUBLIC_BASE_URL)

  return {
    domain: parsedUrl.host,
    uri: parsedUrl.origin,
    chainId: env.AUTH_CHAIN_ID,
  }
}

export async function createAuthChallenge(rawAddress: string): Promise<{
  message: string
  nonce: string
  expiresAt: Date
}> {
  const trimmedAddress = rawAddress.trim()
  if (!isAddress(trimmedAddress)) {
    throw new AuthError("Validation failed.", 422, "VALIDATION_ERROR", {
      address: ["Address must be a valid Ethereum address."],
    })
  }

  const walletAddress = getAddress(trimmedAddress)
  const { domain, uri, chainId } = getSiweOriginConfig()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS)
  const nonce = generateSiweNonce()

  const message = createSiweMessage({
    address: walletAddress,
    chainId,
    domain,
    nonce,
    statement: "Sign in to Pawfund.",
    uri,
    version: "1",
    issuedAt: now,
    expirationTime: expiresAt,
  })

  // Clean up expired challenges before storing the new one
  await db.delete(authNonces).where(lt(authNonces.expiresAt, now))

  await db.insert(authNonces).values({
    nonce,
    walletAddress,
    message,
    expiresAt,
  })

  return {
    message,
    nonce,
    expiresAt,
  }
}

export async function verifyAuthChallenge(
  params: {
    message: string
    signature: string
  },
  deps?: {
    verifier?: SiweVerifier
    now?: Date
  }
): Promise<{
  address: `0x${string}`
  chainId: number
}> {
  const rawMessage = params.message
  const signature = params.signature.trim()

  if (!rawMessage.trim()) {
    throw new AuthError("Validation failed.", 422, "VALIDATION_ERROR", {
      message: ["Message is required."],
    })
  }

  if (!isHex(signature)) {
    throw new AuthError("Validation failed.", 422, "VALIDATION_ERROR", {
      signature: ["Signature must be a valid hex string."],
    })
  }

  let parsed: ReturnType<typeof parseSiweMessage>
  try {
    parsed = parseSiweMessage(rawMessage)
  } catch {
    throw new AuthError(
      "The SIWE message format is invalid.",
      401,
      "SIWE_VERIFICATION_FAILED"
    )
  }

  const expected = getSiweOriginConfig()
  if (
    !parsed.address ||
    !isAddress(parsed.address) ||
    !parsed.nonce ||
    parsed.domain !== expected.domain ||
    parsed.uri !== expected.uri ||
    parsed.chainId !== expected.chainId
  ) {
    throw new AuthError(
      "The SIWE message or signature is invalid or expired.",
      401,
      "SIWE_VERIFICATION_FAILED"
    )
  }

  const walletAddress = getAddress(parsed.address)
  const now = deps?.now ?? new Date()

  // Verify the challenge exists and matches the exact message before invoking RPC verification
  const [storedChallenge] = await db
    .select()
    .from(authNonces)
    .where(
      and(
        eq(authNonces.nonce, parsed.nonce),
        eq(authNonces.walletAddress, walletAddress),
        gt(authNonces.expiresAt, now)
      )
    )
    .limit(1)

  if (!storedChallenge || storedChallenge.message !== rawMessage) {
    throw new AuthError(
      "The SIWE message or signature is invalid or expired.",
      401,
      "SIWE_VERIFICATION_FAILED"
    )
  }

  const verifier = deps?.verifier ?? getAuthPublicClient()
  const isSignatureValid = await verifier.verifySiweMessage({
    address: walletAddress,
    domain: expected.domain,
    message: rawMessage,
    nonce: parsed.nonce,
    signature,
    time: now,
  })

  if (!isSignatureValid) {
    throw new AuthError(
      "The SIWE message or signature is invalid or expired.",
      401,
      "SIWE_VERIFICATION_FAILED"
    )
  }

  // Atomically consume the nonce so concurrent replays cannot succeed twice
  const consumed = await db
    .delete(authNonces)
    .where(
      and(
        eq(authNonces.nonce, parsed.nonce),
        eq(authNonces.walletAddress, walletAddress),
        gt(authNonces.expiresAt, now)
      )
    )
    .returning({ nonce: authNonces.nonce })

  if (consumed.length === 0) {
    throw new AuthError(
      "The SIWE message or signature is invalid or expired.",
      401,
      "SIWE_VERIFICATION_FAILED"
    )
  }

  return {
    address: walletAddress,
    chainId: expected.chainId,
  }
}
