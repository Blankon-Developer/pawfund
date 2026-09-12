import { useStepperContext } from "@/components/steper"
import { Text } from "@/components/typography"
import { Button } from "@/shadcn-ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shadcn-ui/dialog"
import { cn } from "@/utils"

import { ArrowLeftIcon, ArrowRightIcon, Maximize2Icon } from "lucide-react"
import { useShallow } from "zustand/react/shallow"

import { useCreateCampaignValuesStore } from "../../store"
import { CampaignPreview } from "../campaign-preview"
import { useCreateCampaign } from "@/features/campaign/_shared/hooks"
import { toast } from "sonner"
import { useRouter } from "next/navigation"

function CampaignPreviewForm({ className }: { className?: string }) {
  const { previous } = useStepperContext()

  const { getValues, getIsValuesFilled, resetValues } =
    useCreateCampaignValuesStore(
      useShallow((state) => ({
        getValues: state.getCompoundValue,
        getIsValuesFilled: state.getIsValuesFilled,
        resetValues: state.reset,
      }))
    )

  const router = useRouter()

  const { mutate: createCampaign, isPending: createPending } =
    useCreateCampaign({
      onSuccess: () => {
        resetValues()
        router.replace("/my-campaigns")
      },
    })

  const handlePublish = () => {
    const isValuesFilled = getIsValuesFilled({
      onMissing: (message) => {
        toast.error("Some required fields are missing.", {
          description: message,
        })
      },
    })
    if (!isValuesFilled) return

    const { campaignImage, ...values } = getValues()

    createCampaign({
      title: values.title!,
      shortDescription: values.shortDescription!,
      story: values.story!,
      goalAmount: values.goalAmount!,
      endAt: values.endAt!.toISOString(),
      image: campaignImage!.file as File,
      country: values.country!,
      zipCode: values.zipCode!,
    })
  }

  return (
    <>
      <Dialog open={createPending}>
        <DialogContent
          showCloseButton={false}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
            <Text className="shimmer font-medium text-muted-foreground">
              Creating Campaign...
            </Text>
            <Text variant={"caption"}>
              This may take a few seconds, please do not close the window or
              navigate away.
            </Text>
          </div>
        </DialogContent>
      </Dialog>
      <div className={cn("space-y-4", className)}>
        <div className="flex items-center justify-between">
          <Text variant="body-large" className="font-medium">
            Preview
          </Text>

          <Dialog>
            <DialogTrigger asChild>
              <Button variant={"outline"} size={"icon"}>
                <Maximize2Icon />
              </Button>
            </DialogTrigger>
            <DialogContent
              forceMount
              className="flex max-h-[calc(100vh-3rem)]! w-full max-w-[calc(100vw-3rem)]! flex-col"
            >
              <DialogHeader>
                <DialogTitle className="font-bold">
                  Campaign Preview
                </DialogTitle>
              </DialogHeader>
              <div className="h-[calc(100vh-8rem)] grow overflow-clip overflow-y-auto rounded-3xl bg-background ring-1 ring-border/30">
                <CampaignPreview />
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <div className="h-[calc(100svh-16rem)] w-full overflow-y-auto rounded-3xl bg-background ring-1 ring-border/30">
          <CampaignPreview />
        </div>

        <div className="mt-auto flex justify-between">
          <Button variant={"outline"} onClick={previous}>
            <ArrowLeftIcon />
            Previous
          </Button>
          <Button onClick={handlePublish}>
            Publish Campaign
            <ArrowRightIcon />
          </Button>
        </div>
      </div>
    </>
  )
}

export { CampaignPreviewForm }
