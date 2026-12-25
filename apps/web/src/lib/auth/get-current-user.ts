import "server-only"

import { db } from "@/db"
import { fundraisers, users } from "@/db/schema"
import { and, eq, isNull } from "drizzle-orm"
import { cache } from "react"
import type { AuthMeData, Role } from "@/features/auth"
import { findAuthProfileByWallet } from "./auth-profile"
import { AuthError } from "./errors"
import { getServerSession } from "./session"

export const getCurrentUser = cache(async (): Promise<AuthMeData | null> => {
  const session = await getServerSession()
  if (!session) {
    return null
  }

  return findAuthProfileByWallet(session.address, session.chainId)
})

export async function requireAuth(options?: {
  accept?: (Role | "unregistered")[]
}): Promise<AuthMeData> {
  const user = await getCurrentUser()
  if (!user) {
    throw new AuthError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (options?.accept) {
    const effectiveRole: Role | "unregistered" = user.role ?? "unregistered"
    if (!options.accept.includes(effectiveRole)) {
      throw new AuthError("Insufficient permissions.", 403, "FORBIDDEN")
    }
  }

  return user
}

/** Like `requireAuth`, but returns the fundraiser's database id. */
export async function requireFundraiser(): Promise<{ id: string }> {
  const session = await getServerSession()
  if (!session) {
    throw new AuthError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const [fundraiser] = await db
    .select({ id: fundraisers.id })
    .from(fundraisers)
    .innerJoin(users, eq(users.id, fundraisers.id))
    .where(
      and(
        eq(users.walletAddress, session.address),
        eq(users.role, "fundraiser"),
        isNull(users.deletedAt)
      )
    )
    .limit(1)

  if (!fundraiser) {
    throw new AuthError("Insufficient permissions.", 403, "FORBIDDEN")
  }

  return fundraiser
}

/** Returns the database id of the signed-in supporter or fundraiser. */
export async function requireRegisteredUser(): Promise<{ id: string }> {
  const session = await getServerSession()
  if (!session) {
    throw new AuthError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(eq(users.walletAddress, session.address), isNull(users.deletedAt))
    )
    .limit(1)

  if (!user) {
    throw new AuthError("Insufficient permissions.", 403, "FORBIDDEN")
  }

  return user
}
