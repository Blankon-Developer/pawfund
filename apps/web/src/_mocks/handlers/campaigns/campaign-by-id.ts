import { CampaignDetailData } from "@/features/campaign"
import { ApiSuccessType } from "@/types/api.types"
import { http, HttpResponse } from "msw"

export const getCampaignById = http.get<{ id: string }>(
  "*/api/campaigns/:id",
  (req) => {
    const { id } = req.params
    return HttpResponse.json<ApiSuccessType<CampaignDetailData>>(
      {
        code: "CAMPAIGN_RETRIEVED",
        message: "Campaign retrieved successfully.",
        data: {
          id,
          title: `Campaign ${id} - Lorem ipsum dolor sit amet, consectetur adipiscing elit.`,
          shortDescription: `This is the description for campaign ${id}. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.`,
          goalAmount: 10_000_000,
          raisedAmount: 5_000_000,
          donorCount: 500,
          fundraiser: {
            name: `Fundraiser ${id}`,
            imageUrl: `https://picsum.photos/seed/fundraiser-${id}/200/200`,
            address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
            id: `fundraiser-${id}`,
          },
          imageUrl: `https://picsum.photos/seed/campaign-${id}/800/600`,
          endAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          createdAt: new Date(
            Date.now() - 7 * 24 * 60 * 60 * 1000
          ).toISOString(),
          status: "active",
          country: "Indonesia",
          zipCode: "12345",
          story: `This is the story for campaign ${id}. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.`,
        },
      },
      { status: 200 }
    )
  }
)
