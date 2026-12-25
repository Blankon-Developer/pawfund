import {
  handleAuthRouteError,
  jsonSuccess,
  jsonValidationError,
  requireAuth,
} from "@/lib/auth"
import { listSupporterDonations } from "@/lib/donation"
import { paginationSchema } from "@/lib/pagination"
import type { NextRequest } from "next/server"
import { z } from "zod"

export async function GET(request: NextRequest) {
  try {
    const { address } = await requireAuth({ accept: ["supporter"] })

    const query = paginationSchema.safeParse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    if (!query.success) {
      return jsonValidationError(z.flattenError(query.error).fieldErrors)
    }

    const { donations, pagination } = await listSupporterDonations(
      address,
      query.data
    )

    return jsonSuccess(donations, {
      code: "DONATIONS_RETRIEVED",
      message: "Donations retrieved successfully.",
      pagination,
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
