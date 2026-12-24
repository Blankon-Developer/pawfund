import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireFundraiser,
} from "@/lib/auth"
import { createCampaignSchema, createPendingCampaign } from "@/lib/campaign"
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

    const parsed = createCampaignSchema(fundraiser.id).safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    const campaign = await createPendingCampaign(fundraiser.id, parsed.data)

    return jsonSuccess(campaign, {
      code: "CAMPAIGN_CREATED",
      message: "Campaign created successfully.",
      status: 201,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
