"use client"

import type { ClaimRefundStep } from "@/features/donation/_shared/api"
import { Button } from "@/shadcn-ui/button"
import { Spinner } from "@/shadcn-ui/spinner"
import { BanknoteArrowDownIcon } from "lucide-react"
import { useClaimRefund } from "../hooks/use-claim-refund"

const STEP_LABELS: Record<ClaimRefundStep, string> = {
  preparing: "Preparing...",
  claiming: "Confirm in wallet...",
  confirming: "Confirming...",
}

/** Claims everything the connected wallet gave to a cancelled campaign. */
function ClaimRefundButton({
  campaignId,
  ...props
}: { campaignId: string } & Omit<
  React.ComponentProps<typeof Button>,
  "onClick" | "disabled" | "children"
>) {
  const { mutate, isPending, step } = useClaimRefund()

  return (
    <Button
      {...props}
      disabled={isPending}
      onClick={() => mutate({ campaignId })}
    >
      {isPending ? <Spinner /> : <BanknoteArrowDownIcon />}
      {isPending ? STEP_LABELS[step ?? "preparing"] : "Claim Refund"}
    </Button>
  )
}

export { ClaimRefundButton }
