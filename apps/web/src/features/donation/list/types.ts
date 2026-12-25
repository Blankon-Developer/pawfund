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
