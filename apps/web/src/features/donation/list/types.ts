/** Only events of the contract are saved, so nothing is pending or failed. */
export type MyDonationStatus = "success" | "refund"

export type MyDonationData = {
  /** Unique, also when one transaction holds several donations. */
  id: string
  /** USDC base units. */
  amount: string
  status: MyDonationStatus
  campaign: {
    id: string
    title: string
  }
  /** Time of the donation or refund, in ISO 8601 format. */
  donatedOn: string
  txHash: string
}

/** A cancelled campaign whose refund the donor did not claim yet. */
export type AvailableRefundData = {
  campaign: {
    id: string
    title: string
  }
  /** Everything the donor gave to the campaign, in USDC base units. */
  amount: string
}
