import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireAuth,
} from "@/lib/auth"
import { registerFundraiser, registerFundraiserSchema } from "@/lib/user"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function POST(request: NextRequest) {
  try {
    // Registered wallets get a 409 from `registerFundraiser`, not a 403.
    const { address } = await requireAuth()

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = registerFundraiserSchema(address).safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    const fundraiser = await registerFundraiser(address, parsed.data)

    return jsonSuccess(fundraiser, {
      code: "FUNDRAISER_REGISTERED",
      message: "Fundraiser registered successfully.",
      status: 201,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
