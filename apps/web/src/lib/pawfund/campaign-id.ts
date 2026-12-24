import type { Hex } from "viem"

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const BYTES16 =
  /^0x([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i

/** Encodes a campaign UUID as the `bytes16` id the contract uses. */
export function toContractCampaignId(campaignId: string): Hex {
  if (!UUID.test(campaignId)) {
    throw new Error(`Invalid campaign UUID: ${campaignId}`)
  }

  return `0x${campaignId.replaceAll("-", "").toLowerCase()}`
}

/** Decodes the contract's `bytes16` id, such as from an event, to a UUID. */
export function fromContractCampaignId(contractCampaignId: Hex): string {
  const match = BYTES16.exec(contractCampaignId)

  if (!match) {
    throw new Error(`Invalid bytes16 campaign id: ${contractCampaignId}`)
  }

  return match.slice(1).join("-").toLowerCase()
}
