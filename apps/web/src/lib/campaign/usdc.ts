import { USDC_DECIMALS } from "@/constants/tokens"
import { formatUnits } from "viem"

export function toUsdc(baseUnits: bigint) {
  return Number(formatUnits(baseUnits, USDC_DECIMALS))
}
