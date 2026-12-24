export type MyDonationStatus = "success" | "pending" | "failed" | "refund"

export type MyDonationData = {
  amount: number | string
  status: MyDonationStatus
  campaign: {
    id: string
    title: string
  }
  donatedOn: string
  txHash: string
}
