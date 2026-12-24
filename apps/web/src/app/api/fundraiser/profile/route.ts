import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireAuth,
} from "@/lib/auth"
import {
  getFundraiserProfile,
  updateFundraiserProfile,
  updateFundraiserSchema,
} from "@/lib/user"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET() {
  try {
    const { address } = await requireAuth({ accept: ["fundraiser"] })

    return jsonSuccess(await getFundraiserProfile(address), {
      code: "PROFILE_RETRIEVED",
      message: "Profile retrieved successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { address } = await requireAuth({ accept: ["fundraiser"] })

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = updateFundraiserSchema(address).safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    return jsonSuccess(await updateFundraiserProfile(address, parsed.data), {
      code: "PROFILE_UPDATED",
      message: "Profile updated successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
