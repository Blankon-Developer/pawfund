import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import {
  confirmTransaction,
  pawfundChainId,
  prepareWallet,
  TransactionError,
} from "@/lib/pawfund/transaction"
import type { Hash } from "viem"
import type { Config } from "wagmi"
import { readContract, simulateContract, writeContract } from "wagmi/actions"

export type ClaimRefundStep = "preparing" | "claiming" | "confirming"

type ClaimRefundParams = {
  config: Config
  /** Campaign UUID. */
  campaignId: string
  onStep?: (step: ClaimRefundStep) => void
}

/**
 * Returns everything the connected wallet gave to a cancelled campaign.
 * Resolves with the transaction hash once it is mined.
 */
async function claimRefund({
  config,
  campaignId,
  onStep,
}: ClaimRefundParams): Promise<Hash> {
  onStep?.("preparing")
  const { contract, account } = await prepareWallet(config, {
    unavailable: "Refunds are not available yet.",
    disconnected: "Connect the wallet that you donated with.",
  })
  const call = {
    chainId: pawfundChainId,
    address: contract,
    abi: pawfundAbi,
  } as const
  const contractCampaignId = toContractCampaignId(campaignId)

  const amount = await readContract(config, {
    ...call,
    functionName: "refundableAmount",
    args: [contractCampaignId, account],
  })
  if (amount === BigInt(0)) {
    throw new TransactionError(
      "This wallet has no refund to claim for this campaign."
    )
  }

  const { request } = await simulateContract(config, {
    ...call,
    account,
    functionName: "claimRefund",
    args: [contractCampaignId],
  })

  onStep?.("claiming")
  const hash = await writeContract(config, request)

  onStep?.("confirming")
  return confirmTransaction(config, hash)
}

export { claimRefund }
