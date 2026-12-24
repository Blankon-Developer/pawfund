import { formatUnits } from "viem"
import { USDC_DECIMALS } from "./schema"

export function toUsdc(baseUnits: bigint) {
  return Number(formatUnits(baseUnits, USDC_DECIMALS))
}
