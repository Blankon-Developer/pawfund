"use client"

import {
  claimRefund,
  type ClaimRefundStep,
} from "@/features/donation/_shared/api"
import { usePawfundTransaction } from "@/hooks/pawfund-transaction"
import { pawfundAbi, pawfundAddress, toContractCampaignId } from "@/lib/pawfund"
import { pawfundChainId } from "@/lib/pawfund/transaction"
import { useAccount, useReadContract } from "wagmi"

/**
 * What the connected wallet can claim back from a campaign, in USDC base units.
 * `undefined` while that is unknown, `0` when there is nothing to claim.
 */
function useRefundableAmount(campaignId: string) {
  const { address } = useAccount()
  const { data } = useReadContract({
    chainId: pawfundChainId,
    address: pawfundAddress,
    abi: pawfundAbi,
    functionName: "refundableAmount",
    args: address && [toContractCampaignId(campaignId), address],
    query: { staleTime: 0 },
  })
  return data
}

/** Claims a refund and reports the result with a toast. */
function useClaimRefund() {
  return usePawfundTransaction<{ campaignId: string }, ClaimRefundStep>({
    send: claimRefund,
    messages: {
      success: "Your refund was sent to your wallet.",
      unconfirmed: {
        title: "Your refund is still being processed.",
        description: "Check the transaction before claiming again.",
      },
      failed: "Your refund was not claimed.",
      reverts: {
        CampaignNotFound: "This campaign is not registered on the contract.",
        RefundsNotEnabled: "This campaign has not been cancelled.",
        NoRefundAvailable:
          "This wallet has no refund to claim for this campaign.",
      },
    },
  })
}

export { useClaimRefund, useRefundableAmount }
