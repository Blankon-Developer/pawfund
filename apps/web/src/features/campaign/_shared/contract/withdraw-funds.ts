import { pawfundAbi } from "@/lib/pawfund"
import {
  confirmTransaction,
  pawfundChainId,
  TransactionError,
} from "@/lib/pawfund/transaction"
import type { Hash } from "viem"
import type { Config } from "wagmi"
import { simulateContract, writeContract } from "wagmi/actions"
import { prepareFundraiser } from "./prepare-fundraiser"

export type WithdrawStep = "preparing" | "withdrawing" | "confirming"

type WithdrawFundsParams = {
  config: Config
  /** Campaign UUID. */
  campaignId: string
  /** USDC base units. */
  amount: bigint
  onStep?: (step: WithdrawStep) => void
}

/**
 * Sends donations of a campaign to the connected fundraiser wallet. Resolves
 * with the transaction hash once it is mined.
 */
export async function withdrawFunds({
  config,
  campaignId,
  amount,
  onStep,
}: WithdrawFundsParams): Promise<Hash> {
  onStep?.("preparing")
  const { contract, account, contractCampaignId, campaign } =
    await prepareFundraiser(config, campaignId)

  if (campaign.cancelled) {
    throw new TransactionError(
      "This campaign has been cancelled, so its funds are reserved for refunds."
    )
  }
  if (amount > campaign.totalDonated - campaign.totalWithdrawn) {
    throw new TransactionError(
      "The amount is higher than the campaign's available balance."
    )
  }

  const { request } = await simulateContract(config, {
    chainId: pawfundChainId,
    account,
    address: contract,
    abi: pawfundAbi,
    functionName: "withdraw",
    args: [contractCampaignId, amount],
  })

  onStep?.("withdrawing")
  const hash = await writeContract(config, request)

  onStep?.("confirming")
  return confirmTransaction(config, hash)
}
