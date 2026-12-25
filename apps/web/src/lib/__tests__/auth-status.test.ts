import { describe, expect, test } from "bun:test"
import { getAuthStatus } from "../auth-status"

const wallet = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const other = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"

describe("getAuthStatus", () => {
  test("waits for the session", () => {
    expect(getAuthStatus({ isPending: true, walletAddress: wallet })).toBe(
      "loading"
    )
  })

  test("asks a wallet without a session to sign in", () => {
    expect(getAuthStatus({ isPending: false, walletAddress: wallet })).toBe(
      "unauthenticated"
    )
  })

  test("does not accept the session of another wallet", () => {
    expect(
      getAuthStatus({
        isPending: false,
        sessionAddress: other,
        walletAddress: wallet,
      })
    ).toBe("unauthenticated")
  })

  test("accepts the session of the same wallet in any letter case", () => {
    expect(
      getAuthStatus({
        isPending: false,
        sessionAddress: wallet.toLowerCase(),
        walletAddress: wallet,
      })
    ).toBe("authenticated")
  })
})
