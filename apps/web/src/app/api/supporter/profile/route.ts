import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireAuth,
} from "@/lib/auth"
import {
  getSupporterProfile,
  updateSupporterProfile,
  updateSupporterSchema,
} from "@/lib/user"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET() {
  try {
    const { address } = await requireAuth({ accept: ["supporter"] })

    return jsonSuccess(await getSupporterProfile(address), {
      code: "PROFILE_RETRIEVED",
      message: "Profile retrieved successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { address } = await requireAuth({ accept: ["supporter"] })

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = updateSupporterSchema(address).safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    return jsonSuccess(await updateSupporterProfile(address, parsed.data), {
      code: "PROFILE_UPDATED",
      message: "Profile updated successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
