import {
  findAuthProfileByWallet,
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  setSessionCookie,
  verifyAuthChallenge,
} from "@/lib/auth"
import type { NextRequest } from "next/server"
import { z } from "zod"

const verifySignatureSchema = z.object({
  message: z.string().min(1, "Message is required."),
  signature: z.string().trim().min(1, "Signature is required."),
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

    const parsed = verifySignatureSchema.safeParse(body)
    if (!parsed.success) {
      const fieldErrors = z.flattenError(parsed.error).fieldErrors
      return jsonValidationError(fieldErrors)
    }

    const verified = await verifyAuthChallenge({
      message: parsed.data.message,
      signature: parsed.data.signature,
    })

    const profile = await findAuthProfileByWallet(
      verified.address,
      verified.chainId
    )

    await setSessionCookie({
      address: verified.address,
      chainId: verified.chainId,
    })

    return jsonSuccess(profile, {
      code: "AUTH_VERIFIED",
      message: "Wallet signature verified successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
