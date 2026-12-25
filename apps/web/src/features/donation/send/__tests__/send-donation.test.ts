import { pawfundAbi } from "@/lib/pawfund/abi"
import {
  getTransactionErrorMessage,
  TransactionError,
} from "@/lib/pawfund/transaction"
import { describe, expect, test } from "bun:test"
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  encodeErrorResult,
  InsufficientFundsError,
  UserRejectedRequestError,
} from "viem"
import { donationFormSchema, toUsdcBaseUnits } from "../schema"
import { DONATION_REVERT_MESSAGES } from "../utils/donation-error"

const getDonationErrorMessage = (error: unknown) =>
  getTransactionErrorMessage(error, DONATION_REVERT_MESSAGES)

const isValid = (amount: string) =>
  donationFormSchema.safeParse({ amount }).success

const donateCall = {
  abi: pawfundAbi,
  functionName: "donate",
  args: ["0x550e8400e29b41d4a716446655440000", BigInt(1_000_000)],
}

function reverted(data: `0x${string}`) {
  return new ContractFunctionExecutionError(
    new ContractFunctionRevertedError({
      abi: pawfundAbi,
      data,
      functionName: "donate",
    }),
    donateCall
  )
}

describe("donation amount", () => {
  test("accepts at least 1 USDC with up to 6 decimals", () => {
    for (const amount of ["1", "1.", "1.000001", "25"]) {
      expect(isValid(amount)).toBe(true)
    }
  })

  test("rejects empty, too small, too precise and malformed amounts", () => {
    for (const amount of ["", "0", "0.999999", "1.0000001", "-5", "1e3"]) {
      expect(isValid(amount)).toBe(false)
    }
  })

  test("converts to base units exactly", () => {
    expect(toUsdcBaseUnits("1.")).toBe(BigInt(1_000_000))
    expect(toUsdcBaseUnits("1.000001")).toBe(BigInt(1_000_001))
  })
})

describe("donation error message", () => {
  test("explains contract reverts", () => {
    const paused = encodeErrorResult({
      abi: pawfundAbi,
      errorName: "EnforcedPause",
    })
    const closed = encodeErrorResult({
      abi: pawfundAbi,
      errorName: "CampaignClosed",
      args: [BigInt(1)],
    })

    expect(getDonationErrorMessage(reverted(paused))).toContain("paused")
    expect(getDonationErrorMessage(reverted(closed))).toContain("ended")
  })

  test("recognizes a rejected wallet request", () => {
    const error = new ContractFunctionExecutionError(
      new UserRejectedRequestError(new Error("denied")),
      donateCall
    )

    expect(getDonationErrorMessage(error)).toContain("rejected")
  })

  test("explains a missing network fee", () => {
    const error = new ContractFunctionExecutionError(
      new InsufficientFundsError(),
      donateCall
    )

    expect(getDonationErrorMessage(error)).toContain("ETH")
  })

  test("keeps donor messages and hides unknown errors", () => {
    expect(getDonationErrorMessage(new TransactionError("No USDC"))).toBe(
      "No USDC"
    )
    expect(getDonationErrorMessage(new Error("0xdeadbeef"))).not.toContain(
      "0xdeadbeef"
    )
  })
})
