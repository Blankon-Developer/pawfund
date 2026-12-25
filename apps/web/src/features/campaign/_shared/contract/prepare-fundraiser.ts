import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import {
  pawfundChainId,
  prepareWallet,
  TransactionError,
} from "@/lib/pawfund/transaction"
import { isAddressEqual } from "viem"
import type { Config } from "wagmi"
import { readContract } from "wagmi/actions"

/**
 * Prepares the connected wallet for a call that only the campaign's fundraiser
 * may make, and reads the campaign from the contract. Throws before any wallet
 * prompt when the call could not succeed.
 */
export async function prepareFundraiser(config: Config, campaignId: string) {
  const { contract, account } = await prepareWallet(config, {
    unavailable: "The contract address is not configured.",
    disconnected: "Connect the wallet that created this campaign.",
  })
  const contractCampaignId = toContractCampaignId(campaignId)

  // Reverts with `CampaignNotFound` when the campaign is not registered.
  const campaign = await readContract(config, {
    chainId: pawfundChainId,
    address: contract,
    abi: pawfundAbi,
    functionName: "getCampaign",
    args: [contractCampaignId],
  })
  if (!isAddressEqual(campaign.fundraiser, account)) {
    throw new TransactionError(
      "The connected wallet is not the one that created this campaign."
    )
  }

  return { contract, account, contractCampaignId, campaign }
}
