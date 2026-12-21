import {
  clearSessionCookie,
  handleAuthRouteError,
  jsonSuccess,
} from "@/lib/auth"

export async function POST() {
  try {
    await clearSessionCookie()

    return jsonSuccess(null, {
      code: "AUTH_LOGGED_OUT",
      message: "Logged out successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
