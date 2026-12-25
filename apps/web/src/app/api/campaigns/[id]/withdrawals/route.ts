import {
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
  jsonValidationError,
} from "@/lib/auth"
import { listCampaignWithdrawals } from "@/lib/campaign"
import { paginationSchema } from "@/lib/pagination"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const query = paginationSchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    if (!query.success) {
      return jsonValidationError(z.flattenError(query.error).fieldErrors)
    }

    const id = z.uuid().safeParse((await params).id)
    const result = id.success
      ? await listCampaignWithdrawals(id.data, query.data)
      : null

    if (!result) {
      return jsonError({
        code: "CAMPAIGN_NOT_FOUND",
        message: "Campaign not found.",
        status: 404,
      })
    }

    return jsonSuccess(result.withdrawals, {
      code: "WITHDRAWALS_RETRIEVED",
      message: "Withdrawals retrieved successfully.",
      pagination: result.pagination,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
