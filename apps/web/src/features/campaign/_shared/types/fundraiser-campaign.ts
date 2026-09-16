type FundraiserCampaignStatus = "pending" | "active" | "completed" | "cancelled" | "failed"

type FundraiserCampaignDetailData = {
  id: string
  title: string
  shortDescription: string
  story: string
  goalAmount: number
  raisedAmount: number
  donorCount: number
  contractAddress: string | null
  endAt: string
  createdAt: string
  imageUrl?: string | null
  country: string
  zipCode: string
  status: FundraiserCampaignStatus
}

type FundariserCampaignItemData = {
  id: string
  title: string
  shortDescription: string
  goalAmount: number
  raisedAmount: number
  donorCount: number
  imageUrl: string
  endAt: string
  createdAt: string
  contractAddress: string
  status: FundraiserCampaignStatus
}

export type {
  FundraiserCampaignStatus,
  FundraiserCampaignDetailData,
  FundariserCampaignItemData,
}
