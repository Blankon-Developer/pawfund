import { toUsdcBaseUnits, usdcAmountSchema } from "@/utils/usdc-amount"
import { z } from "zod"

/** Same as the contract's `MIN_DONATION`, in whole USDC. */
export const MIN_DONATION_USDC = 1

export const donationFormSchema = z.object({
  amount: usdcAmountSchema(
    "Enter the donation amount you wish to give."
  ).refine(
    (amount) =>
      toUsdcBaseUnits(amount) >= toUsdcBaseUnits(String(MIN_DONATION_USDC)),
    `The minimum donation is ${MIN_DONATION_USDC} USDC.`
  ),
})

export type DonationFormValues = z.infer<typeof donationFormSchema>
