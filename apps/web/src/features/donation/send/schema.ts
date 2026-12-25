import { USDC_DECIMALS } from "@/constants/tokens"
import { parseUnits } from "viem"
import { z } from "zod"

/** Same as the contract's `MIN_DONATION`, in whole USDC. */
export const MIN_DONATION_USDC = 1

/** Digits with at most as many decimals as USDC has, such as "5", "5." or "0.5". */
const USDC_AMOUNT = new RegExp(`^\\d+(\\.\\d{0,${USDC_DECIMALS}})?$`)

/** Converts a validated amount such as "10.5" to USDC base units. */
export function toUsdcBaseUnits(amount: string) {
  return parseUnits(amount.replace(/\.$/, ""), USDC_DECIMALS)
}

export const donationFormSchema = z.object({
  amount: z
    .string()
    .min(1, {
      error: "Enter the donation amount you wish to give.",
      abort: true,
    })
    .regex(USDC_AMOUNT, {
      error: `Enter an amount with at most ${USDC_DECIMALS} decimal places.`,
      abort: true,
    })
    .refine(
      (amount) =>
        toUsdcBaseUnits(amount) >= toUsdcBaseUnits(String(MIN_DONATION_USDC)),
      `The minimum donation is ${MIN_DONATION_USDC} USDC.`
    ),
})

export type DonationFormValues = z.infer<typeof donationFormSchema>
