import { handleAuthRouteError, jsonError, jsonSuccess } from "@/lib/auth"
import { getPublicCampaignDetail } from "@/lib/campaign"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const id = z.uuid().safeParse((await params).id)
    const campaign = id.success ? await getPublicCampaignDetail(id.data) : null

    if (!campaign) {
      return jsonError({
        code: "CAMPAIGN_NOT_FOUND",
        message: "Campaign not found.",
        status: 404,
      })
    }

    return jsonSuccess(campaign, {
      code: "CAMPAIGN_RETRIEVED",
      message: "Campaign retrieved successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
