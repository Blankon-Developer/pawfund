import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"
import {
  isAddress,
  isAddressEqual,
  isHash,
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
  type: "CampaignCreated"
  /** Campaign UUID. */
  campaignId: string
  fundraiser: Address
  /** USDC base units. */
  goalAmount: bigint
  /** Unix timestamp in seconds. */
  endAt: bigint
}

export type DonationReceivedEvent = {
  type: "DonationReceived"
  /** Campaign UUID. */
  campaignId: string
  donor: Address
  /** USDC base units. */
  amount: bigint
  /** The campaign's total after this donation, in USDC base units. */
  totalDonated: bigint
  /** The campaign's number of donors after this donation. */
  donorCount: bigint
  txHash: Hex
  logIndex: number
  blockNumber: bigint
  donatedAt: Date
}

export type CampaignCancelledEvent = {
  type: "CampaignCancelled"
  /** Campaign UUID. */
  campaignId: string
  fundraiser: Address
}

export type RefundClaimedEvent = {
  type: "RefundClaimed"
  /** Campaign UUID. */
  campaignId: string
  donor: Address
  /** USDC base units. */
  amount: bigint
  txHash: Hex
  logIndex: number
  blockNumber: bigint
  refundedAt: Date
}

export type WithdrawalEvent = {
  type: "Withdrawal"
  /** Campaign UUID. */
  campaignId: string
  fundraiser: Address
  /** USDC base units. */
  amount: bigint
  txHash: Hex
  logIndex: number
  blockNumber: bigint
  withdrawnAt: Date
}

export type PawfundEvent =
  | CampaignCreatedEvent
  | DonationReceivedEvent
  | CampaignCancelledEvent
  | RefundClaimedEvent
  | WithdrawalEvent

const hex = z.custom<Hex>((value) => isHex(value), "Must be a hex string.")

/** GraphQL servers return these as a number, or as a decimal or hex string. */
const quantity = z
  .union(
    [
      z.number().int().nonnegative(),
      z.string().regex(/^(0x[0-9a-f]+|[0-9]+)$/i),
    ],
    "Must be a whole number."
  )
  .transform((value) => BigInt(value))

/** Result of the GraphQL query in `contracts/README.md`. */
export const alchemyWebhookSchema = z.object({
  event: z.object({
    data: z.object({
      block: z.object({
        number: quantity,
        /** Unix timestamp in seconds. */
        timestamp: quantity,
        logs: z.array(
          z.object({
            index: quantity,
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
            transaction: z.object({
              hash: z.custom<Hex>(
                (value) => isHash(value as string),
                "Must be a transaction hash."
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

/**
 * Returns the events that `contractAddress` emitted and this app stores, in the
 * order they happened.
 */
export function getPawfundEvents(
  payload: AlchemyWebhookPayload,
  contractAddress: Address
): PawfundEvent[] {
  const { block } = payload.event.data

  return block.logs
    .filter((log) => isAddressEqual(log.account.address, contractAddress))
    .sort((a, b) => Number(a.index - b.index))
    .flatMap((log): PawfundEvent[] => {
      const [event] = parseEventLogs({
        abi: pawfundAbi,
        eventName: [
          "CampaignCreated",
          "DonationReceived",
          "CampaignCancelled",
          "RefundClaimed",
          "Withdrawal",
        ],
        // Only `topics` and `data` are read.
        logs: [log as unknown as Log],
      })
      if (!event) return []

      const campaignId = fromContractCampaignId(event.args.campaignId)
      switch (event.eventName) {
        case "CampaignCreated":
          return [{ ...event.args, type: event.eventName, campaignId }]
        case "CampaignCancelled":
          return [
            {
              type: event.eventName,
              campaignId,
              fundraiser: event.args.fundraiser,
            },
          ]
        case "DonationReceived":
          return [
            {
              ...event.args,
              type: event.eventName,
              campaignId,
              txHash: log.transaction.hash,
              logIndex: Number(log.index),
              blockNumber: block.number,
              donatedAt: new Date(Number(block.timestamp) * 1000),
            },
          ]
        case "RefundClaimed":
          return [
            {
              type: event.eventName,
              campaignId,
              donor: event.args.donor,
              amount: event.args.amount,
              txHash: log.transaction.hash,
              logIndex: Number(log.index),
              blockNumber: block.number,
              refundedAt: new Date(Number(block.timestamp) * 1000),
            },
          ]
        case "Withdrawal":
          return [
            {
              type: event.eventName,
              campaignId,
              fundraiser: event.args.fundraiser,
              amount: event.args.amount,
              txHash: log.transaction.hash,
              logIndex: Number(log.index),
              blockNumber: block.number,
              withdrawnAt: new Date(Number(block.timestamp) * 1000),
            },
          ]
      }
    })
}
