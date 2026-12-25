"use client"

import { usePawfundTransaction } from "@/hooks/pawfund-transaction"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { cancelCampaign, type CancelCampaignStep } from "../contract"
import { useGetMyCampaigns } from "./use-get-my-campaigns"

const POLL_INTERVAL_MS = 5_000
const POLL_ATTEMPTS = 24

type CancelVariables = {
  campaignId: string
  /** Withdrawn USDC that the user agreed to return, in base units. */
  returnAmount: bigint
}

/**
 * Cancels a campaign and reports the result with a toast. The status only
 * changes once the webhook arrives, so this refreshes My Campaigns until then;
 * `isWaiting` is true in the meantime.
 */
export function useCancelCampaign({ isCancelled }: { isCancelled: boolean }) {
  const queryClient = useQueryClient()
  const [isSent, setIsSent] = useState(false)
  const isWaiting = isSent && !isCancelled

  const mutation = usePawfundTransaction<CancelVariables, CancelCampaignStep>({
    send: cancelCampaign,
    messages: {
      success: "Your campaign was cancelled. Donors can now claim refunds.",
      unconfirmed: {
        title: "Your cancellation is still being processed.",
        description: "Check the transaction before cancelling again.",
      },
      failed: "The campaign was not cancelled.",
      reverts: {
        CampaignNotFound: "This campaign is not registered on the contract.",
        CampaignAlreadyCancelled: "This campaign has already been cancelled.",
      },
    },
    onSent: () => setIsSent(true),
  })

  useEffect(() => {
    if (!isWaiting) return

    let attempts = 0
    const timer = setInterval(() => {
      attempts += 1
      if (attempts > POLL_ATTEMPTS) {
        setIsSent(false)
        return
      }
      queryClient.invalidateQueries({
        queryKey: useGetMyCampaigns.getQueryOptions().queryKey,
      })
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [isWaiting, queryClient])

  return { ...mutation, isWaiting }
}
