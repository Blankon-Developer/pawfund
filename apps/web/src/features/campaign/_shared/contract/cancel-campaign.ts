import { pawfundAbi } from "@/lib/pawfund"
import {
  confirmTransaction,
  ensureAllowance,
  pawfundChainId,
  readUsdcBalance,
  TransactionError,
} from "@/lib/pawfund/transaction"
import { formatUsdc } from "@/utils/usdc-amount"
import type { Hash } from "viem"
import type { Config } from "wagmi"
import { simulateContract, writeContract } from "wagmi/actions"
import { prepareFundraiser } from "./prepare-fundraiser"

export type CancelCampaignStep =
  | "preparing"
  | "approving"
  | "confirming-approval"
  | "cancelling"
  | "confirming"

type CancelCampaignParams = {
  config: Config
  /** Campaign UUID. */
  campaignId: string
  /** Withdrawn USDC that the user agreed to return, in base units. */
  returnAmount: bigint
  onStep?: (step: CancelCampaignStep) => void
}

/**
 * Cancels a campaign for good, so that donors can claim refunds. The contract
 * takes back everything that was withdrawn, so this approves that amount first.
 * Resolves with the transaction hash once it is mined.
 */
export async function cancelCampaign({
  config,
  campaignId,
  returnAmount,
  onStep,
}: CancelCampaignParams): Promise<Hash> {
  onStep?.("preparing")
  const { contract, account, contractCampaignId, campaign } =
    await prepareFundraiser(config, campaignId)

  if (campaign.cancelled) {
    throw new TransactionError("This campaign has already been cancelled.")
  }

  const withdrawn = campaign.totalWithdrawn
  if (withdrawn !== returnAmount) {
    throw new TransactionError(
      `The amount to return changed to ${formatUsdc(withdrawn)} USDC. Please check it and try again.`
    )
  }
  if (withdrawn > BigInt(0)) {
    if ((await readUsdcBalance(config, account)) < withdrawn) {
      throw new TransactionError(
        `Your wallet needs ${formatUsdc(withdrawn)} USDC to return the withdrawn funds.`
      )
    }
    await ensureAllowance(config, {
      contract,
      account,
      amount: withdrawn,
      tooLowMessage:
        "The approved USDC amount is lower than the withdrawn funds. Please try again and approve the full amount.",
      onStep,
    })
  }

  const { request } = await simulateContract(config, {
    chainId: pawfundChainId,
    account,
    address: contract,
    abi: pawfundAbi,
    functionName: "cancelCampaign",
    args: [contractCampaignId],
  })

  onStep?.("cancelling")
  const hash = await writeContract(config, request)

  onStep?.("confirming")
  return confirmTransaction(config, hash)
}
