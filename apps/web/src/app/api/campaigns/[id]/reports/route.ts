import { campaignReportSchema } from "@/constants/campaign-report"
import {
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
  jsonValidationError,
  requireRegisteredUser,
} from "@/lib/auth"
import { createCampaignReport } from "@/lib/campaign"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRegisteredUser()

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const parsed = campaignReportSchema.safeParse(body)
    if (!parsed.success) {
      return jsonValidationError(z.flattenError(parsed.error).fieldErrors)
    }

    const id = z.uuid().safeParse((await params).id)
    const result = id.success
      ? await createCampaignReport(user.id, id.data, parsed.data)
      : "campaign-not-found"

    switch (result) {
      case "campaign-not-found":
        return jsonError({
          code: "CAMPAIGN_NOT_FOUND",
          message: "Campaign not found.",
          status: 404,
        })
      case "own-campaign":
        return jsonError({
          code: "OWN_CAMPAIGN",
          message: "You cannot report your own campaign.",
          status: 403,
        })
      case "already-reported":
        return jsonError({
          code: "ALREADY_REPORTED",
          message: "You have already reported this campaign.",
          status: 409,
        })
      case "created":
        return jsonSuccess(null, {
          code: "REPORT_CREATED",
          message: "Report sent successfully.",
          status: 201,
        })
    }
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
