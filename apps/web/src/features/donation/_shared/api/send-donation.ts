import { USDC_ADDRESS } from "@/constants/tokens"
import { pawfundAbi, pawfundAddress, toContractCampaignId } from "@/lib/pawfund"
import { erc20Abi, type Address, type Hash } from "viem"
import { baseSepolia } from "viem/chains"
import type { Config } from "wagmi"
import {
  getAccount,
  getBlock,
  getPublicClient,
  readContract,
  simulateContract,
  switchChain,
  writeContract,
} from "wagmi/actions"
import {
  DonationError,
  DonationUnconfirmedError,
} from "../../send/utils/donation-error"

const chainId = baseSepolia.id
const RECEIPT_TIMEOUT_MS = 120_000
const ALLOWANCE_ATTEMPTS = 10
const ALLOWANCE_INTERVAL_MS = 1_000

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

/** Waits for a transaction and returns the hash it was mined with. */
async function waitForSuccess(config: Config, hash: Hash): Promise<Hash> {
  const client = getPublicClient(config, { chainId })
  if (!client) throw new Error(`No RPC client for chain ${chainId}`)

  // Speeding up keeps the same call. Anything else means the wallet dropped it,
  // and the receipt below then belongs to an unrelated transaction.
  let dropped = false
  const receipt = await client.waitForTransactionReceipt({
    hash,
    timeout: RECEIPT_TIMEOUT_MS,
    onReplaced: ({ reason }) => {
      dropped = reason !== "repriced"
    },
  })

  if (dropped) {
    throw new DonationError("The transaction was cancelled in your wallet.")
  }
  if (receipt.status !== "success") {
    throw new DonationError("The transaction failed on the network.")
  }

  return receipt.transactionHash
}

function readAllowance(config: Config, owner: Address, spender: Address) {
  return readContract(config, {
    chainId,
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: [owner, spender],
  })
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
    chainId,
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
    readContract(config, {
      chainId,
      address: USDC_ADDRESS,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [params.donor],
    }),
    getBlock(config, { chainId }),
  ])

  if (paused) {
    throw new DonationError(
      "Donations are paused right now. Please try again later."
    )
  }
  if (campaign.cancelled) {
    throw new DonationError(
      "This campaign has been cancelled and no longer accepts donations."
    )
  }
  if (block.timestamp >= campaign.endAt) {
    throw new DonationError(
      "This campaign has ended and no longer accepts donations."
    )
  }
  if (balance < params.amount) {
    throw new DonationError("You don't have enough USDC for this donation.")
  }
}

/** Lets the contract take exactly `amount`, unless it already can. */
async function ensureAllowance(
  config: Config,
  params: {
    contract: Address
    donor: Address
    amount: bigint
    onStep?: (step: DonationStep) => void
  }
) {
  const { contract, donor, amount, onStep } = params
  if ((await readAllowance(config, donor, contract)) >= amount) return

  onStep?.("approving")
  const hash = await writeContract(config, {
    chainId,
    account: donor,
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "approve",
    args: [contract, amount],
  })

  onStep?.("confirming-approval")
  await waitForSuccess(config, hash)

  // An RPC node can lag behind the receipt, and wallets let users lower the cap.
  for (let attempt = 0; attempt < ALLOWANCE_ATTEMPTS; attempt++) {
    if ((await readAllowance(config, donor, contract)) >= amount) return
    await new Promise((resolve) => setTimeout(resolve, ALLOWANCE_INTERVAL_MS))
  }

  throw new DonationError(
    "The approved USDC amount is lower than your donation. Please try again and approve the full amount."
  )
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

  const contract = pawfundAddress
  if (!contract) {
    throw new DonationError("Donations are not available yet.")
  }

  const { address: donor, chainId: walletChainId } = getAccount(config)
  if (!donor) {
    throw new DonationError("Connect your wallet to donate.")
  }

  const contractCampaignId = toContractCampaignId(campaignId)

  if (walletChainId !== chainId) await switchChain(config, { chainId })

  await assertCanDonate(config, { contract, donor, contractCampaignId, amount })
  await ensureAllowance(config, { contract, donor, amount, onStep })

  const { request } = await simulateContract(config, {
    chainId,
    account: donor,
    address: contract,
    abi: pawfundAbi,
    functionName: "donate",
    args: [contractCampaignId, amount],
  })

  onStep?.("donating")
  const hash = await writeContract(config, request)

  onStep?.("confirming-donation")
  try {
    return await waitForSuccess(config, hash)
  } catch (error) {
    if (error instanceof DonationError) throw error
    throw new DonationUnconfirmedError(hash, { cause: error })
  }
}

export { sendDonation }
