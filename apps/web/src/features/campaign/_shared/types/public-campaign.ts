export type CampaignStatus = "active" | "completed" | "cancelled"

export type CampaignItemData = {
  id: string
  title: string
  shortDescription: string
  goalAmount: number
  raisedAmount: number
  donorCount: number
  campaignImageUrl: string | null
  fundraiserImageUrl: string | null
  /**
   * The date and time when the campaign ends, in ISO 8601 format.
   * Example:
   * "2023-12-31T23:59:59Z"
   */
  endAt: string
  /**
   * The date and time when the campaign was created, in ISO 8601 format.
   * Example:
   * "2023-12-31T23:59:59Z"
   */
  createdAt: string
  status: CampaignStatus
}

export type CampaignDetailData = {
  id: string
  title: string
  shortDescription: string
  story: string
  fundraiser: {
    name: string
    imageUrl: string | null
    address: string
    id: string
  }
  goalAmount: number
  raisedAmount: number
  donorCount: number
  endAt: string
  createdAt: string
  imageUrl: string | null
  country: string
  zipCode: string
  status: CampaignStatus
}

export type CampaignDonationData = {
  id: string
  donorAddress: string
  /** USDC. */
  amount: number
  /** Time of the block, in ISO 8601 format. */
  donatedOn: string
  txHash: string
}

export type CampaignWithdrawalData = {
  id: string
  /** USDC. */
  amount: number
  /** Time of the block, in ISO 8601 format. */
  withdrawnOn: string
  txHash: string
}
