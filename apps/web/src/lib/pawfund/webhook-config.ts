import "server-only"

import { env } from "@/lib/env"
import type { Address } from "viem"
import { pawfundAddress } from "./address"

export type WebhookConfig = {
  signingKey: string
  contractAddress: Address
}

/** Returns `null` unless every variable the webhook needs is set. */
export function getWebhookConfig(): WebhookConfig | null {
  const signingKey = env.ALCHEMY_WEBHOOK_SIGNING_KEY

  if (!signingKey || !pawfundAddress) return null

  return { signingKey, contractAddress: pawfundAddress }
}
