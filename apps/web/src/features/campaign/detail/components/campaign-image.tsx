import { Skeleton } from "@/shadcn-ui/skeleton"
import { ImageOffIcon } from "lucide-react"
import Image from "next/image"

export function CampaignImage(props: {
  isLoading?: boolean
  imageUrl: string | null
}) {
  return (
    <>
      {props.isLoading ? (
        <Skeleton className="aspect-video w-full rounded-3xl bg-gray-200" />
      ) : !props.imageUrl ? (
        <div className="flex aspect-video w-full items-center justify-center rounded-3xl bg-gray-200 text-muted-foreground dark:bg-neutral-800">
          <ImageOffIcon aria-label="No campaign image" />
        </div>
      ) : (
        <Image
          className="aspect-video w-full rounded-3xl bg-gray-200 object-cover"
          src={props.imageUrl}
          alt="Campaign Image"
          width={720}
          height={512}
        />
      )}
    </>
  )
}
