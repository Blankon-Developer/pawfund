"use client"

import { H6, Text } from "@/components/typography"
import { ClaimRefundButton, useRefundableAmount } from "@/features/donation"
import { formatUsdc } from "@/utils/usdc-amount"
import Link from "next/link"
import { useGetAvailableRefunds } from "../hooks/use-available-refunds"
import type { AvailableRefundData } from "../types"

/** Refunds of cancelled campaigns, or nothing when there are none. */
function AvailableRefunds() {
  const { data: refunds, isError } = useGetAvailableRefunds()

  if (isError && !refunds) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Could not check for refunds. Please refresh to try again.
      </p>
    )
  }

  return (
    // The heading would be left alone while a claimed refund has no event yet.
    <section className="grid gap-2 [&:not(:has(article))]:hidden">
      <Text className="font-medium">Refunds available</Text>
      {refunds?.map((refund) => (
        <AvailableRefund key={refund.campaign.id} {...refund} />
      ))}
    </section>
  )
}

function AvailableRefund({ campaign, amount }: AvailableRefundData) {
  // The contract knows about a claim before its webhook arrives.
  const refundable = useRefundableAmount(campaign.id) ?? BigInt(amount)
  if (refundable === BigInt(0)) return null

  return (
    <article className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-card p-4">
      <div className="min-w-0 space-y-1">
        <H6 className="line-clamp-2 font-medium hover:underline">
          <Link href={`/campaign/${campaign.id}`}>{campaign.title}</Link>
        </H6>
        <Text variant={"caption-sm"}>
          This campaign was cancelled. You can get back{" "}
          <span className="font-medium text-foreground">
            {formatUsdc(refundable)} USDC
          </span>
          .
        </Text>
      </div>
      <ClaimRefundButton campaignId={campaign.id} size={"sm"} />
    </article>
  )
}

export { AvailableRefunds }
