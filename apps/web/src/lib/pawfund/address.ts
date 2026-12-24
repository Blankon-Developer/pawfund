import { env } from "@/lib/env"
import type { Address } from "viem"

/**
 * The one Pawfund contract that holds every campaign. Undefined until
 * `NEXT_PUBLIC_PAWFUND_ADDRESS` is set.
 */
export const pawfundAddress = env.NEXT_PUBLIC_PAWFUND_ADDRESS as
  Address | undefined
