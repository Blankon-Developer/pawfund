import { ApiError } from "@/utils/api-error"
import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { reportCampaign } from "../api"

/** Sends a report and tells the user how it went. */
export function useReportCampaign({ onDone }: { onDone: () => void }) {
  return useMutation({
    mutationFn: reportCampaign,
    onSuccess: () => {
      toast.success("Thank you for your report.", {
        description: "Our team will review this campaign.",
      })
      onDone()
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "ALREADY_REPORTED") {
        toast.info(error.message)
        onDone()
        return
      }
      toast.error("Your report was not sent.", {
        description:
          error instanceof ApiError
            ? error.message
            : "Please check your connection and try again.",
      })
    },
  })
}
