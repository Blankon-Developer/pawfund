import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import {
  confirmTransaction,
  ensureAllowance,
  pawfundChainId,
  prepareWallet,
  readUsdcBalance,
  TransactionError,
} from "@/lib/pawfund/transaction"
import type { Address, Hash } from "viem"
import type { Config } from "wagmi"
import {
  getBlock,
  readContract,
  simulateContract,
  writeContract,
} from "wagmi/actions"

export type DonationStep =
  | "preparing"
  | "approving"
  | "confirming-approval"
  | "donating"
  | "confirming-donation"

type SendDonationParams = {
  config: Config
  /** Campaign UUID. */
  campaignId: string
  /** USDC base units. */
  amount: bigint
  onStep?: (step: DonationStep) => void
}

/** Throws before any wallet prompt when the donation could not succeed. */
async function assertCanDonate(
  config: Config,
  params: {
    contract: Address
    donor: Address
    contractCampaignId: Hash
    amount: bigint
  }
) {
  const pawfund = {
    chainId: pawfundChainId,
    address: params.contract,
    abi: pawfundAbi,
  } as const

  const [paused, campaign, balance, block] = await Promise.all([
    readContract(config, { ...pawfund, functionName: "paused" }),
    // Reverts with `CampaignNotFound` when the campaign is not registered.
    readContract(config, {
      ...pawfund,
      functionName: "getCampaign",
      args: [params.contractCampaignId],
    }),
    readUsdcBalance(config, params.donor),
    getBlock(config, { chainId: pawfundChainId }),
  ])

  if (paused) {
    throw new TransactionError(
      "Donations are paused right now. Please try again later."
    )
  }
  if (campaign.cancelled) {
    throw new TransactionError(
      "This campaign has been cancelled and no longer accepts donations."
    )
  }
  if (block.timestamp >= campaign.endAt) {
    throw new TransactionError(
      "This campaign has ended and no longer accepts donations."
    )
  }
  if (balance < params.amount) {
    throw new TransactionError("You don't have enough USDC for this donation.")
  }
}

/**
 * Donates USDC from the connected wallet: approves the amount when needed, then
 * calls `donate`. Resolves with the transaction hash once it is mined.
 */
async function sendDonation({
  config,
  campaignId,
  amount,
  onStep,
}: SendDonationParams): Promise<Hash> {
  onStep?.("preparing")

  const { contract, account: donor } = await prepareWallet(config, {
    unavailable: "Donations are not available yet.",
    disconnected: "Connect your wallet to donate.",
  })
  const contractCampaignId = toContractCampaignId(campaignId)

  await assertCanDonate(config, { contract, donor, contractCampaignId, amount })
  await ensureAllowance(config, {
    contract,
    account: donor,
    amount,
    tooLowMessage:
      "The approved USDC amount is lower than your donation. Please try again and approve the full amount.",
    onStep,
  })

  const { request } = await simulateContract(config, {
    chainId: pawfundChainId,
    account: donor,
    address: contract,
    abi: pawfundAbi,
    functionName: "donate",
    args: [contractCampaignId, amount],
  })

  onStep?.("donating")
  const hash = await writeContract(config, request)

  onStep?.("confirming-donation")
  return confirmTransaction(config, hash)
}

export { sendDonation }
