"use client"

import { usePawfundTransaction } from "@/hooks/pawfund-transaction"
import { withdrawFunds, type WithdrawStep } from "../contract"

type WithdrawVariables = {
  campaignId: string
  /** USDC base units. */
  amount: bigint
}

/** Withdraws campaign funds and reports the result with a toast. */
export function useWithdrawFunds() {
  return usePawfundTransaction<WithdrawVariables, WithdrawStep>({
    send: withdrawFunds,
    messages: {
      success: "The funds were sent to your wallet.",
      unconfirmed: {
        title: "Your withdrawal is still being processed.",
        description:
          "Check the transaction before withdrawing again, so you don't withdraw twice.",
      },
      failed: "The funds were not withdrawn.",
      reverts: {
        CampaignNotFound: "This campaign is not registered on the contract.",
        InsufficientBalance:
          "The amount is higher than the campaign's available balance.",
      },
    },
  })
}
