"use client"

import { pawfundAddress } from "@/lib/pawfund"
import { MutationConfig, queryClient } from "@/lib/react-query"
import { useSiweSessionStore } from "@/stores/siwe-session.store"
import { ApiError } from "@/utils/api-error"
import { useMutation } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { toast } from "sonner"
import type { Hash } from "viem"
import { useConfig } from "wagmi"
import { createCampaign } from "../api"
import {
  CampaignRegistrationError,
  prepareRegistration,
  registerCampaign,
} from "../contract"
import type { FundraiserCampaignDetailData } from "../types"
import { useGetMyCampaigns } from "./use-get-my-campaigns"

type CreateCampaignParams = Parameters<typeof createCampaign>[0]

/** `saving` to the database, `signing` in the wallet, `confirming` on-chain. */
type CreateCampaignStep = "saving" | "signing" | "confirming"

type Draft = {
  params: CreateCampaignParams
  account: string
  campaign: FundraiserCampaignDetailData
  hash?: Hash
}

function isSameParams(a: CreateCampaignParams, b: CreateCampaignParams) {
  return (Object.keys(a) as (keyof CreateCampaignParams)[]).every((key) =>
    Object.is(a[key], b[key])
  )
}

/** Saves a campaign, then registers it on the Pawfund contract. */
function useCreateCampaign(
  mutationConfig: MutationConfig<typeof createCampaign> = {}
) {
  const config = useConfig()
  const [step, setStep] = useState<CreateCampaignStep>("saving")
  // The saved campaign that is not registered yet. Retrying with the same
  // values continues with it instead of saving the campaign again.
  const draftRef = useRef<Draft | null>(null)

  const mutation = useMutation({
    ...mutationConfig,
    mutationFn: async (params: CreateCampaignParams) => {
      setStep("saving")
      const registrar = await prepareRegistration(config, {
        contractAddress: pawfundAddress,
        sessionAddress: useSiweSessionStore.getState().session?.address,
      })

      let draft = draftRef.current
      if (
        !draft ||
        draft.account !== registrar.account ||
        !isSameParams(draft.params, params)
      ) {
        const campaign = await createCampaign(params)
        if (!campaign) throw new Error("The API returned no campaign.")
        draft = { params, account: registrar.account, campaign }
        draftRef.current = draft
      }

      const current = draft
      setStep(current.hash ? "confirming" : "signing")
      try {
        await registerCampaign(config, {
          ...registrar,
          campaign: current.campaign,
          pendingHash: current.hash,
          onHashChange: (hash) => {
            current.hash = hash
            setStep(hash ? "confirming" : "signing")
          },
        })
      } catch (error) {
        if (error instanceof CampaignRegistrationError && error.isIdTaken) {
          draftRef.current = null
        }
        throw error
      }

      draftRef.current = null
      return current.campaign
    },
    onSuccess: (data, ...args) => {
      toast.success("Campaign published!", {
        description: "It will be visible to donors shortly.",
      })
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
      } else if (error instanceof CampaignRegistrationError) {
        toast.error("The campaign is not published yet.", {
          description: error.message,
        })
      }
      mutationConfig.onError?.(error, ...args)
    },
  })

  return { ...mutation, step }
}

export { useCreateCampaign, type CreateCampaignStep }
