import { apiClient, ApiClientRequestOptions } from "@/lib/api-client"
import { FundraiserCampaignDetailData } from "../types"

type CreateCampaignBody = {
  title: string
  shortDescription: string
  story: string
  goalAmount: number
  endAt: string
  imageObjectKey: string
  country: string
  zipCode: string
}

async function getPresignImage(
  params: {
    contentType: "image/jpeg" | "image/png" | "image/webp" | string
    size: number
  },
  options?: Omit<ApiClientRequestOptions, "body" | "method">
) {
  const res = await apiClient.post<{
    objectKey: string
    url: string
  }>("/uploads/campaign-image/presign", params, options)

  return res.data
}

async function uploadImage(image: File) {
  try {
    const { objectKey, url: presignUrl } =
      (await getPresignImage({
        contentType: image.type,
        size: image.size,
      })) || {}

    if (!presignUrl || !objectKey) throw new Error("Failed to get presign URL")

    await fetch(presignUrl, {
      method: "PUT",
      body: image,
      headers: {
        "Content-Type": image.type,
      },
    }).then((res) => {
      if (!res.ok) throw new Error("Failed to upload image")
    })

    return {
      objectKey,
    }
  } catch (error) {
    throw error
  }
}

async function createCampaign(
  params: Omit<CreateCampaignBody, "imageObjectKey"> & {
    image: File
  },
  options?: Omit<ApiClientRequestOptions, "method" | "body">
) {
  const { image, ...body } = params
  const imageObjectKey = (await uploadImage(image)).objectKey

  const res = await apiClient.post<
    FundraiserCampaignDetailData,
    CreateCampaignBody
  >(
    "/fundraiser/campaigns",
    {
      ...body,
      imageObjectKey,
    },
    {
      ...options,
      headers: {
        ...options?.headers,
        "Idempotency-Key": crypto.randomUUID(),
      },
    }
  )

  return res.data
}

export { createCampaign }
