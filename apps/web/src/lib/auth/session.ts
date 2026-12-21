import "server-only"

import { env } from "@/lib/env"
import { SignJWT, jwtVerify } from "jose"
import { cookies } from "next/headers"
import { getAddress, isAddress } from "viem"

export const SESSION_COOKIE_NAME = "pawfund_session"
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days

export type SessionPayload = {
  address: `0x${string}`
  chainId: number
}

function getEncodedSecret() {
  return new TextEncoder().encode(env.AUTH_SESSION_SECRET)
}

export async function signSessionToken(
  payload: SessionPayload,
  options?: { ttlSeconds?: number }
): Promise<string> {
  const ttlSeconds = options?.ttlSeconds ?? SESSION_TTL_SECONDS
  const nowSeconds = Math.floor(Date.now() / 1000)

  return new SignJWT({
    chainId: payload.chainId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(getAddress(payload.address))
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ttlSeconds)
    .sign(getEncodedSecret())
}

export async function verifySessionToken(
  token: string | undefined
): Promise<SessionPayload | null> {
  if (!token) {
    return null
  }

  try {
    const { payload } = await jwtVerify(token, getEncodedSecret(), {
      algorithms: ["HS256"],
    })

    if (
      typeof payload.sub !== "string" ||
      !isAddress(payload.sub) ||
      typeof payload.chainId !== "number"
    ) {
      return null
    }

    return {
      address: getAddress(payload.sub),
      chainId: payload.chainId,
    }
  } catch {
    return null
  }
}

export function getSessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  }
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSessionToken(payload)
  const cookieStore = await cookies()

  cookieStore.set(
    SESSION_COOKIE_NAME,
    token,
    getSessionCookieOptions(SESSION_TTL_SECONDS)
  )
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies()

  cookieStore.set(SESSION_COOKIE_NAME, "", getSessionCookieOptions(0))
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value

  return verifySessionToken(token)
}
