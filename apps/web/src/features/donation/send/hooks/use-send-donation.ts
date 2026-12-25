"use client"

import {
  sendDonation,
  type DonationStep,
} from "@/features/donation/_shared/api"
import { usePawfundTransaction } from "@/hooks/pawfund-transaction"
import { DONATION_REVERT_MESSAGES } from "../utils/donation-error"

type SendDonationVariables = {
  campaignId: string
  /** USDC base units. */
  amount: bigint
}

/** Sends a donation and reports the result with a toast. */
function useSendDonation({ onSent }: { onSent?: () => void } = {}) {
  return usePawfundTransaction<SendDonationVariables, DonationStep>({
    send: sendDonation,
    messages: {
      success: "Thank you for your donation!",
      unconfirmed: {
        title: "Your donation is still being processed.",
        description:
          "Check the transaction before donating again, so you don't donate twice.",
      },
      failed: "Your donation was not sent.",
      reverts: DONATION_REVERT_MESSAGES,
    },
    onSent,
  })
}

export { useSendDonation }
