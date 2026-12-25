import { ClaimRefundButton, useRefundableAmount } from "@/features/donation"
import { formatUsdc } from "@/utils/usdc-amount"

/** Offers the connected wallet its refund, if a cancelled campaign owes one. */
export function RefundNotice({ campaignId }: { campaignId: string }) {
  const refundable = useRefundableAmount(campaignId)
  if (!refundable) return null

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-card px-4 py-3">
      <p className="text-sm">
        You can get back{" "}
        <strong className="font-medium">{formatUsdc(refundable)} USDC</strong>{" "}
        that you gave to this campaign.
      </p>
      <ClaimRefundButton campaignId={campaignId} size={"sm"} />
    </div>
  )
}
