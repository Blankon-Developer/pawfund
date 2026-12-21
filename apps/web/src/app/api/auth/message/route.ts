import {
  createAuthChallenge,
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
} from "@/lib/auth"
import type { NextRequest } from "next/server"
import { z } from "zod"

const createMessageSchema = z.object({
  address: z.string().trim().min(1, "Address is required."),
})

export async function POST(request: NextRequest) {
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = createMessageSchema.safeParse(body)
    if (!parsed.success) {
      const fieldErrors = z.flattenError(parsed.error).fieldErrors
      return jsonValidationError(fieldErrors)
    }

    const { message } = await createAuthChallenge(parsed.data.address)

    return jsonSuccess(
      { message },
      {
        code: "AUTH_MESSAGE_CREATED",
        message: "Authentication message created successfully.",
      }
    )
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
