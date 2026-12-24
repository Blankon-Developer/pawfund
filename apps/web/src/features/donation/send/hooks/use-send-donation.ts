"use client"

import {
  sendDonation,
  type DonationStep,
} from "@/features/donation/_shared/api"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import type { Hash } from "viem"
import { baseSepolia } from "viem/chains"
import { useConfig } from "wagmi"
import {
  DonationUnconfirmedError,
  getDonationErrorMessage,
} from "../utils/donation-error"

type SendDonationVariables = {
  campaignId: string
  /** USDC base units. */
  amount: bigint
}

const viewTransaction = (hash: Hash) => ({
  label: "View",
  onClick: () =>
    window.open(
      `${baseSepolia.blockExplorers.default.url}/tx/${hash}`,
      "_blank",
      "noopener,noreferrer"
    ),
})

/** Sends a donation and reports the result with a toast. */
function useSendDonation({ onSent }: { onSent?: () => void } = {}) {
  const config = useConfig()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<DonationStep | null>(null)

  const mutation = useMutation({
    mutationFn: (variables: SendDonationVariables) =>
      sendDonation({ ...variables, config, onStep: setStep }),
    onSuccess: (hash) => {
      toast.success("Thank you for your donation!", {
        action: viewTransaction(hash),
      })
      onSent?.()
    },
    onError: (error) => {
      if (error instanceof DonationUnconfirmedError) {
        toast.warning("Your donation is still being processed.", {
          description:
            "Check the transaction before donating again, so you don't donate twice.",
          action: viewTransaction(error.hash),
          duration: Infinity,
        })
        onSent?.()
        return
      }

      console.error("Donation failed:", error)
      toast.error("Your donation was not sent.", {
        description: getDonationErrorMessage(error),
      })
    },
    onSettled: () => {
      setStep(null)
      // Wagmi's key for `useReadContracts`, which reads the USDC balance.
      queryClient.invalidateQueries({ queryKey: ["readContracts"] })
    },
  })

  return { ...mutation, step }
}

export { useSendDonation }
