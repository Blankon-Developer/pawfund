import {
  findAuthProfileByWallet,
  getServerSession,
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
} from "@/lib/auth"

export async function GET() {
  try {
    const session = await getServerSession()
    if (!session) {
      return jsonError({
        code: "UNAUTHORIZED",
        message: "Authentication session is missing or expired.",
        status: 401,
      })
    }

    const profile = await findAuthProfileByWallet(
      session.address,
      session.chainId
    )

    return jsonSuccess(profile, {
      code: "PROFILE_RETRIEVED",
      message: "Profile retrieved successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
