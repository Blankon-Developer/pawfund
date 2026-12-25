"use client"

import {
  getTransactionErrorMessage,
  getTransactionUrl,
  TransactionUnconfirmedError,
} from "@/lib/pawfund/transaction"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import type { Hash } from "viem"
import { useConfig, type Config } from "wagmi"

type UsePawfundTransactionOptions<TVariables, TStep> = {
  /** Resolves with the transaction hash once it is mined. */
  send: (
    params: TVariables & { config: Config; onStep: (step: TStep) => void }
  ) => Promise<Hash>
  messages: {
    success: string
    /** The transaction was sent, but its result is unknown. */
    unconfirmed: { title: string; description: string }
    failed: string
    /** Error names of the contract, with what to tell the user. */
    reverts?: Record<string, string>
  }
  /** Called when the transaction was sent, also if it is not confirmed yet. */
  onSent?: (variables: TVariables) => void
}

const viewTransaction = (hash: Hash) => ({
  label: "View",
  onClick: () =>
    window.open(getTransactionUrl(hash), "_blank", "noopener,noreferrer"),
})

/** Sends a transaction to the contract and reports the result with a toast. */
function usePawfundTransaction<
  TVariables extends object,
  TStep extends string,
>({ send, messages, onSent }: UsePawfundTransactionOptions<TVariables, TStep>) {
  const config = useConfig()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<TStep | null>(null)

  const mutation = useMutation({
    mutationFn: (variables: TVariables) =>
      send({ ...variables, config, onStep: setStep }),
    onSuccess: (hash, variables) => {
      toast.success(messages.success, { action: viewTransaction(hash) })
      onSent?.(variables)
    },
    onError: (error, variables) => {
      if (error instanceof TransactionUnconfirmedError) {
        toast.warning(messages.unconfirmed.title, {
          description: messages.unconfirmed.description,
          action: viewTransaction(error.hash),
          duration: Infinity,
        })
        onSent?.(variables)
        return
      }

      console.error(messages.failed, error)
      toast.error(messages.failed, {
        description: getTransactionErrorMessage(error, messages.reverts),
      })
    },
    onSettled: () => {
      setStep(null)
      // Wagmi's keys for `useReadContract` and `useReadContracts`.
      queryClient.invalidateQueries({ queryKey: ["readContract"] })
      queryClient.invalidateQueries({ queryKey: ["readContracts"] })
    },
  })

  return { ...mutation, step }
}

export { usePawfundTransaction }
