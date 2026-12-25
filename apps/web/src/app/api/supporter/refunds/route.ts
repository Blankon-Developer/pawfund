import { handleAuthRouteError, jsonSuccess, requireAuth } from "@/lib/auth"
import { listAvailableRefunds } from "@/lib/donation"

export async function GET() {
  try {
    const { address } = await requireAuth({ accept: ["supporter"] })

    return jsonSuccess(await listAvailableRefunds(address), {
      code: "REFUNDS_RETRIEVED",
      message: "Available refunds retrieved successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
