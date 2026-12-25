import { USDC_DECIMALS } from "@/constants/tokens"
import { formatUnits, parseUnits } from "viem"
import { z } from "zod"

/** Digits with at most as many decimals as USDC has, such as "5", "5." or "0.5". */
const USDC_AMOUNT = new RegExp(`^\\d+(\\.\\d{0,${USDC_DECIMALS}})?$`)

/** Converts a validated amount such as "10.5" to USDC base units. */
export function toUsdcBaseUnits(amount: string) {
  return parseUnits(amount.replace(/\.$/, ""), USDC_DECIMALS)
}

/** Formats USDC base units exactly, such as "1,234.5". */
export function formatUsdc(baseUnits: bigint) {
  const [whole, decimals] = formatUnits(baseUnits, USDC_DECIMALS).split(".")
  const grouped = BigInt(whole).toLocaleString("en-US")
  return decimals ? `${grouped}.${decimals}` : grouped
}

/**
 * Whether an amount field may hold this text while the user types: digits with
 * one decimal point, and only one zero before it.
 */
export function isAmountInput(value: string) {
  return /^0(\.\d*)?$|^[1-9]\d*(\.\d*)?$|^$/.test(value)
}

/** An amount typed by the user, in whole USDC. */
export const usdcAmountSchema = (requiredMessage: string) =>
  z
    .string()
    .min(1, { error: requiredMessage, abort: true })
    .regex(USDC_AMOUNT, {
      error: `Enter an amount with at most ${USDC_DECIMALS} decimal places.`,
      abort: true,
    })
