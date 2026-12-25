import { PawCircular } from "@/assets/icons/paw-circular"
import { CampaignCard, useGetCampaigns } from "@/features/campaign/"
import Link from "next/link"

const MAX_CAMPAIGNS = 4

export function MoreCampaignsSection({ campaignId }: { campaignId: string }) {
  // One extra, because the open campaign can be in the list.
  const { data } = useGetCampaigns({ params: { pageSize: MAX_CAMPAIGNS + 1 } })
  const campaigns = data?.campaigns
    .filter((campaign) => campaign.id !== campaignId)
    .slice(0, MAX_CAMPAIGNS)

  if (!campaigns?.length) return null

  return (
    <>
      <div className="mt-6 flex items-center justify-center gap-6 dark:brightness-80">
        <PawCircular className="size-8" bgColor="#E5E7EB" fgColor="#9CA3AF" />
        <PawCircular bgColor="#E5E7EB" className="size-12" fgColor="#9CA3AF" />
        <PawCircular className="size-14" />
        <PawCircular bgColor="#E5E7EB" className="size-12" fgColor="#9CA3AF" />
        <PawCircular className="size-8" bgColor="#E5E7EB" fgColor="#9CA3AF" />
      </div>
      <h6 className="mt-4 ml-2 text-2xl font-medium">
        More ways to make a difference. Find fundraisers inspired by what you
        care about.
      </h6>
      <div className="mt-2 mb-8 grid grid-cols-1 gap-0.5 sm:grid-cols-2 lg:grid-cols-4">
        {campaigns.map((campaign) => (
          <Link key={campaign.id} href={`/campaign/${campaign.id}`}>
            <CampaignCard {...campaign} />
          </Link>
        ))}
      </div>
    </>
  )
}
