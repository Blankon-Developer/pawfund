import { describe, expect, test } from "bun:test"
import { decodeFunctionData, encodeFunctionData } from "viem"
import { pawfundAbi } from "../abi"
import { fromContractCampaignId, toContractCampaignId } from "../campaign-id"

const uuid = "550e8400-e29b-41d4-a716-446655440000"
const bytes16 = "0x550e8400e29b41d4a716446655440000"

describe("campaign id", () => {
  test("converts between UUID and bytes16", () => {
    expect(toContractCampaignId(uuid)).toBe(bytes16)
    expect(toContractCampaignId(uuid.toUpperCase())).toBe(bytes16)
    expect(fromContractCampaignId(bytes16)).toBe(uuid)
  })

  test("rejects malformed ids", () => {
    expect(() => toContractCampaignId("not-a-uuid")).toThrow()
    expect(() => fromContractCampaignId("0x1234")).toThrow()
    // An indexed bytes16 is padded to 32 bytes in a raw log topic.
    expect(() =>
      fromContractCampaignId(`${bytes16}${"0".repeat(32)}`)
    ).toThrow()
  })
})

test("the ABI encodes a donation for a campaign", () => {
  const data = encodeFunctionData({
    abi: pawfundAbi,
    functionName: "donate",
    args: [toContractCampaignId(uuid), BigInt(10_000_000)],
  })

  expect(decodeFunctionData({ abi: pawfundAbi, data })).toEqual({
    functionName: "donate",
    args: [bytes16, BigInt(10_000_000)],
  })
})
