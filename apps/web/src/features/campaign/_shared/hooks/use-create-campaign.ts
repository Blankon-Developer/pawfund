import { MutationConfig, queryClient } from "@/lib/react-query"
import { useMutation } from "@tanstack/react-query"
import { createCampaign } from "../api"
import { useGetMyCampaigns } from "./use-get-my-campaigns"
import { ApiError } from "@/utils/api-error"
import { toast } from "sonner"

function useCreateCampaign(
  mutationConfig: MutationConfig<typeof createCampaign> = {}
) {
  return useMutation({
    mutationFn: (params) => createCampaign(params),
    ...mutationConfig,
    onSuccess: (data, ...args) => {
      toast.success("Campaign created successfully!")
      queryClient.invalidateQueries({
        queryKey: useGetMyCampaigns.getQueryOptions().queryKey,
      })
      mutationConfig.onSuccess?.(data, ...args)
    },
    onError: (error, ...args) => {
      if (error instanceof ApiError) {
        error.showToast({
          title: "An error occurred while creating the campaign.",
          description: error.message,
        })
      }
      mutationConfig.onError?.(error, ...args)
    },
  })
}

export { useCreateCampaign }
