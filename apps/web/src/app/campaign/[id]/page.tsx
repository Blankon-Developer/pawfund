import { CampaignDetailPage } from "@/features/campaign"
import { getCampaignDetail } from "@/features/campaign"
import { ApiError } from "@/utils/api-error"
import { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

const getCampaign = cache(async (id: string) => {
  try {
    return await getCampaignDetail({ id })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  }
})

export async function generateMetadata(
  props: PageProps<"/campaign/[id]">
): Promise<Metadata> {
  const { id } = await props.params
  const { title, shortDescription } = await getCampaign(id)

  return {
    title: title,
    description: shortDescription,
  }
}

export default async function Page(props: PageProps<"/campaign/[id]">) {
  const { id } = await props.params
  const campaign = await getCampaign(id)

  return <CampaignDetailPage campaign={campaign} />
}
