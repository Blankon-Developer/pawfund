"use client"

import { Button } from "@/shadcn-ui/button"
import { Share } from "lucide-react"
import { toast } from "sonner"

type ShareButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "onClick" | "disabled" | "children"
> & {
  /** Omitted for an unpublished campaign, which has no page to share. */
  campaignId?: string
}

/** Opens the device's share menu, or copies the link where there is none. */
export function ShareButton({ campaignId, ...props }: ShareButtonProps) {
  const handleShare = async () => {
    const url = `${window.location.origin}/campaign/${campaignId}`

    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, url })
        return
      } catch (error) {
        // The user closed the share menu.
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }

    try {
      await navigator.clipboard.writeText(url)
      toast.success("Campaign link copied!")
    } catch {
      toast.error("Could not copy the link.", { description: url })
    }
  }

  return (
    <Button {...props} disabled={!campaignId} onClick={handleShare}>
      <Share />
      Share
    </Button>
  )
}
