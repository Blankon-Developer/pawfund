import { CampaignDetailPage } from "@/features/campaign"
import { getCampaignDetail } from "@/features/campaign"
import { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

const getCampaign = cache(async (address: string) => {
  const campaign = await getCampaignDetail({ address })
  return campaign
})

export async function generateMetadata(
  props: PageProps<"/campaign/[address]">
): Promise<Metadata> {
  const { address } = await props.params
  const { title, shortDescription } = await getCampaign(address)

  return {
    title: title,
    description: shortDescription,
  }
}

export default async function Page(props: PageProps<"/campaign/[address]">) {
  const { address } = await props.params
  const campaign = await getCampaign(address).catch(() => notFound())

  return <CampaignDetailPage campaign={campaign} />
}
