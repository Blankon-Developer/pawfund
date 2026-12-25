import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
} from "@/lib/auth"
import { listPublicCampaigns, listPublicCampaignsSchema } from "@/lib/campaign"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET(request: NextRequest) {
  try {
    const query = listPublicCampaignsSchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    if (!query.success) {
      return jsonValidationError(z.flattenError(query.error).fieldErrors)
    }

    const { campaigns, pagination } = await listPublicCampaigns(query.data)

    return jsonSuccess(campaigns, {
      code: "CAMPAIGNS_RETRIEVED",
      message: "Campaigns retrieved successfully.",
      pagination,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
