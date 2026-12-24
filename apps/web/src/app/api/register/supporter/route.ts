import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireAuth,
} from "@/lib/auth"
import { registerSupporter, registerSupporterSchema } from "@/lib/user"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function POST(request: NextRequest) {
  try {
    // Registered wallets get a 409 from `registerSupporter`, not a 403.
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

    const parsed = registerSupporterSchema(address).safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    const supporter = await registerSupporter(address, parsed.data)

    return jsonSuccess(supporter, {
      code: "SUPPORTER_REGISTERED",
      message: "Supporter registered successfully.",
      status: 201,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
