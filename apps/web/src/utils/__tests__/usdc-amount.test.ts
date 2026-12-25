import { describe, expect, test } from "bun:test"
import { formatUsdc, isAmountInput, toUsdcBaseUnits } from "../usdc-amount"

describe("USDC amounts", () => {
  test("formats base units exactly", () => {
    expect(formatUsdc(BigInt(0))).toBe("0")
    expect(formatUsdc(BigInt(1))).toBe("0.000001")
    expect(formatUsdc(BigInt(1_234_500_000))).toBe("1,234.5")
    expect(formatUsdc(BigInt("9007199254740993000001"))).toBe(
      "9,007,199,254,740,993.000001"
    )
  })

  test("converts to base units exactly", () => {
    expect(toUsdcBaseUnits("1.")).toBe(BigInt(1_000_000))
    expect(toUsdcBaseUnits("1.000001")).toBe(BigInt(1_000_001))
  })

  test("accepts only text that can become an amount", () => {
    for (const value of ["", "0", "0.", "0.5", "12", "12.3"]) {
      expect(isAmountInput(value)).toBe(true)
    }
    for (const value of ["-1", "01", "1.2.3", "1e3", " 1", "a"]) {
      expect(isAmountInput(value)).toBe(false)
    }
  })
})
