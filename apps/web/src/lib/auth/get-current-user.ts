import "server-only"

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
