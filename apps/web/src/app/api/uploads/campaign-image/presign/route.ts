import {
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
  jsonValidationError,
  requireFundraiser,
} from "@/lib/auth"
import { getCampaignImagePrefix } from "@/lib/campaign"
import {
  createPresignedUpload,
  imageUploadSchema,
  StorageError,
} from "@/lib/storage"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function POST(request: NextRequest) {
  try {
    const fundraiser = await requireFundraiser()

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = imageUploadSchema.safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    const upload = await createPresignedUpload({
      prefix: getCampaignImagePrefix(fundraiser.id),
      ...parsed.data,
    })

    return jsonSuccess(upload, {
      code: "UPLOAD_URL_CREATED",
      message: "Upload URL created successfully.",
    })
  } catch (error) {
    if (error instanceof StorageError) {
      return jsonError(error)
    }
    return handleAuthRouteError(error)
  }
}
