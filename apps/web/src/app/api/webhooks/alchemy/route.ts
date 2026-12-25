import {
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
  jsonValidationError,
} from "@/lib/auth"
import {
  activateCampaign,
  cancelCampaign,
  recordDonation,
  recordRefund,
  recordWithdrawal,
} from "@/lib/campaign"
import {
  alchemyWebhookSchema,
  getPawfundEvents,
  isValidWebhookSignature,
} from "@/lib/pawfund/webhook"
import { getWebhookConfig } from "@/lib/pawfund/webhook-config"
import type { NextRequest } from "next/server"

/**
 * Receives Pawfund contract events from an Alchemy Custom Webhook. Alchemy
 * retries every non-2xx response, so handling an event twice must be safe.
 */
export async function POST(request: NextRequest) {
  try {
    const config = getWebhookConfig()
    if (!config) {
      return jsonError({
        code: "WEBHOOK_NOT_CONFIGURED",
        message: "The webhook is not configured.",
        status: 503,
      })
    }

    const rawBody = await request.text()
    const signature = request.headers.get("x-alchemy-signature")
    if (!isValidWebhookSignature(rawBody, signature, config.signingKey)) {
      return jsonError({
        code: "INVALID_SIGNATURE",
        message: "The webhook signature is invalid.",
        status: 401,
      })
    }

    let body: unknown
    try {
      body = JSON.parse(rawBody)
    } catch {
      return jsonValidationError(
        { body: ["Request body must be valid JSON."] },
        "Invalid JSON payload."
      )
    }

    const payload = alchemyWebhookSchema.safeParse(body)
    if (!payload.success) {
      return jsonValidationError({
        body: payload.error.issues.map(
          (issue) => `${issue.path.join(".")}: ${issue.message}`
        ),
      })
    }

    const processed = {
      activated: 0,
      donations: 0,
      cancelled: 0,
      refunded: 0,
      withdrawals: 0,
    }
    // One at a time, in the order they happened on the contract.
    for (const event of getPawfundEvents(
      payload.data,
      config.contractAddress
    )) {
      switch (event.type) {
        case "CampaignCreated":
          if (await activateCampaign(event)) processed.activated += 1
          break
        case "DonationReceived":
          if (await recordDonation(event)) processed.donations += 1
          break
        case "CampaignCancelled":
          if (await cancelCampaign(event)) processed.cancelled += 1
          break
        case "RefundClaimed":
          if (await recordRefund(event)) processed.refunded += 1
          break
        case "Withdrawal":
          if (await recordWithdrawal(event)) processed.withdrawals += 1
          break
      }
    }

    return jsonSuccess(processed, {
      code: "WEBHOOK_PROCESSED",
      message: "Webhook processed successfully.",
    })
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
