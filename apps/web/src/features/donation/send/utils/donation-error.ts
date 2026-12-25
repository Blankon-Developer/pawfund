import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  UserRejectedRequestError,
  type Hash,
} from "viem"

/** A donation that cannot go through, with a message meant for the donor. */
export class DonationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "DonationError"
  }
}

/**
 * The donation was sent, but its result is unknown. It may still succeed, so
 * the donor must not be told to simply try again.
 */
export class DonationUnconfirmedError extends Error {
  constructor(
    public readonly hash: Hash,
    options?: ErrorOptions
  ) {
    super("The donation was sent but is not confirmed yet.", options)
    this.name = "DonationUnconfirmedError"
  }
}

const REVERT_MESSAGES: Record<string, string> = {
  CampaignNotFound: "This campaign is not registered on the contract yet.",
  CampaignClosed: "This campaign has ended and no longer accepts donations.",
  CampaignIsCancelled:
    "This campaign has been cancelled and no longer accepts donations.",
  DonationBelowMinimum: "The amount is below the minimum donation.",
  EnforcedPause: "Donations are paused right now. Please try again later.",
}

export function getDonationErrorMessage(error: unknown): string {
  if (error instanceof DonationError) return error.message

  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) {
      return "You rejected the request in your wallet."
    }
    if (error.walk((e) => e instanceof InsufficientFundsError)) {
      return "Your wallet does not have enough ETH to pay the network fee."
    }

    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (revert instanceof ContractFunctionRevertedError) {
      const message = REVERT_MESSAGES[revert.data?.errorName ?? ""]
      if (message) return message
    }
  }

  return "Something went wrong. Please try again."
}
