"use client"

import type { DonationStep } from "@/features/donation/_shared/api"
import { useWalletModal } from "@/hooks/wallet-modal"
import { useHookForm } from "@/lib/hook-form"
import { toUsdcBaseUnits } from "@/utils/usdc-amount"
import { useAccount } from "wagmi"
import { donationFormSchema, type DonationFormValues } from "../schema"
import { useSendDonation } from "./use-send-donation"

const STEP_LABELS: Record<DonationStep, string> = {
  preparing: "Preparing...",
  approving: "Approve USDC in wallet...",
  "confirming-approval": "Confirming approval...",
  donating: "Confirm donation in wallet...",
  "confirming-donation": "Confirming donation...",
}

type UseDonationFormOptions = {
  /** Omitted for an unpublished campaign, which cannot receive donations. */
  campaignId?: string
  disabled?: boolean
  /** Called with a valid amount, before any wallet window opens. */
  onSubmit?: () => void
}

/** The amount form shared by every donate button. */
function useDonationForm({
  campaignId,
  disabled,
  onSubmit,
}: UseDonationFormOptions) {
  const { open } = useWalletModal()
  const { isConnected } = useAccount()

  const isDisabled = disabled || !campaignId

  const form = useHookForm({
    disabled: isDisabled,
    schema: donationFormSchema,
    defaultValues: { amount: "" },
  })

  const { mutate, isPending, step } = useSendDonation({
    onSent: () => form.reset(),
  })

  const handleSubmit = form.handleSubmit(({ amount }: DonationFormValues) => {
    if (isPending || !campaignId) return
    onSubmit?.()

    // The amount stays in the form, so the donor only has to submit again.
    if (!isConnected) {
      void open()
      return
    }

    mutate({ campaignId, amount: toUsdcBaseUnits(amount) })
  })

  return {
    form,
    handleSubmit,
    isPending,
    /** Whether the amount and the donate button must not be used now. */
    isLocked: isDisabled || isPending,
    pendingLabel: isPending ? STEP_LABELS[step ?? "preparing"] : null,
  }
}

export { useDonationForm }
