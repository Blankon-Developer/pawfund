import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"
import {
  isAddress,
  isAddressEqual,
  isHex,
  parseEventLogs,
  type Address,
  type Hex,
  type Log,
} from "viem"
import { z } from "zod"
import { pawfundAbi } from "./abi"
import { fromContractCampaignId } from "./campaign-id"

export type CampaignCreatedEvent = {
  /** Campaign UUID. */
  campaignId: string
  fundraiser: Address
  /** USDC base units. */
  goalAmount: bigint
  /** Unix timestamp in seconds. */
  endAt: bigint
}

const hex = z.custom<Hex>((value) => isHex(value), "Must be a hex string.")

/** Result of the GraphQL query in `contracts/README.md`. */
export const alchemyWebhookSchema = z.object({
  event: z.object({
    data: z.object({
      block: z.object({
        logs: z.array(
          z.object({
            topics: z.array(hex),
            data: hex,
            account: z.object({
              address: z.custom<Address>(
                (value) =>
                  typeof value === "string" &&
                  isAddress(value, { strict: false }),
                "Must be an EVM address."
              ),
            }),
          })
        ),
      }),
    }),
  }),
})

export type AlchemyWebhookPayload = z.output<typeof alchemyWebhookSchema>

/** `rawBody` must be the request body exactly as received. */
export function isValidWebhookSignature(
  rawBody: string,
  signature: string | null,
  signingKey: string
): boolean {
  if (!signature) return false

  const expected = Buffer.from(
    createHmac("sha256", signingKey).update(rawBody, "utf8").digest("hex")
  )
  const received = Buffer.from(signature)

  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}

/** Returns the `CampaignCreated` events that `contractAddress` emitted. */
export function getCampaignCreatedEvents(
  payload: AlchemyWebhookPayload,
  contractAddress: Address
): CampaignCreatedEvent[] {
  const logs = payload.event.data.block.logs.filter((log) =>
    isAddressEqual(log.account.address, contractAddress)
  )

  return parseEventLogs({
    abi: pawfundAbi,
    eventName: "CampaignCreated",
    // Only `topics` and `data` are read.
    logs: logs as unknown as Log[],
  }).map(({ args }) => ({
    ...args,
    campaignId: fromContractCampaignId(args.campaignId),
  }))
}
