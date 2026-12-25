import {
  handleAuthRouteError,
  jsonError,
  jsonSuccess,
  jsonValidationError,
} from "@/lib/auth"
import { activateCampaign } from "@/lib/campaign"
import {
  alchemyWebhookSchema,
  getCampaignCreatedEvents,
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

    let activated = 0
    for (const event of getCampaignCreatedEvents(
      payload.data,
      config.contractAddress
    )) {
      if (await activateCampaign(event)) activated += 1
    }

    return jsonSuccess(
      { activated },
      { code: "WEBHOOK_PROCESSED", message: "Webhook processed successfully." }
    )
  } catch (error) {
    return handleAuthRouteError(error)
  }
}
