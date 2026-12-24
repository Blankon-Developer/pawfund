import { USDC_DECIMALS } from "@/constants/tokens"
import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  isAddressEqual,
  parseEventLogs,
  parseUnits,
  UserRejectedRequestError,
  WaitForTransactionReceiptTimeoutError,
  type Address,
  type Hash,
  type TransactionReceipt,
} from "viem"
import type { Config } from "wagmi"
import {
  getAccount,
  getPublicClient,
  readContract,
  simulateContract,
  switchChain,
  writeContract,
} from "wagmi/actions"
import type { FundraiserCampaignDetailData } from "../types"

/** An error whose message can be shown to the user. */
class CampaignRegistrationError extends Error {
  /** Another wallet owns the id, so the campaign needs a new one. */
  readonly isIdTaken: boolean

  constructor(
    message: string,
    options: ErrorOptions & { isIdTaken?: boolean } = {}
  ) {
    super(message, options)
    this.name = "CampaignRegistrationError"
    this.isIdTaken = options.isIdTaken ?? false
  }
}

type Registrar = {
  contractAddress: Address
  account: Address
  chainId: number
}

function getRevertName(error: unknown) {
  if (!(error instanceof BaseError)) return undefined
  const revert = error.walk((e) => e instanceof ContractFunctionRevertedError)
  return revert instanceof ContractFunctionRevertedError
    ? revert.data?.errorName
    : undefined
}

function toRegistrationError(error: unknown) {
  if (error instanceof CampaignRegistrationError) return error

  const fail = (message: string) =>
    new CampaignRegistrationError(message, { cause: error })

  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) {
      return fail("You rejected the request in your wallet.")
    }
    if (error.walk((e) => e instanceof InsufficientFundsError)) {
      return fail(
        "Your wallet does not have enough ETH to pay the network fee."
      )
    }
    if (error.walk((e) => e instanceof WaitForTransactionReceiptTimeoutError)) {
      return fail(
        "The transaction is taking longer than usual. Publish again to keep waiting for it."
      )
    }
  }

  switch (getRevertName(error)) {
    case "EnforcedPause":
      return fail("New campaigns are paused right now. Please try again later.")
    case "InvalidEndAt":
      return fail("The end date has passed. Please choose a later one.")
    case "InvalidGoalAmount":
      return fail("The goal amount is not valid.")
  }

  return fail(
    error instanceof BaseError
      ? error.shortMessage
      : "The campaign could not be registered on the blockchain."
  )
}

/**
 * Checks that the connected wallet can register campaigns, and switches it to
 * the right network. Run this before saving a campaign.
 */
async function prepareRegistration(
  config: Config,
  params: { contractAddress?: Address; sessionAddress?: string }
): Promise<Registrar> {
  const { contractAddress, sessionAddress } = params

  if (!contractAddress) {
    throw new CampaignRegistrationError(
      "Publishing is not available yet: the contract address is not configured."
    )
  }

  const { address: account, chainId: walletChainId } = getAccount(config)
  if (!account || !sessionAddress) {
    throw new CampaignRegistrationError(
      "Connect your wallet and sign in before publishing."
    )
  }
  // The contract makes the sending wallet the fundraiser, and the campaign is
  // only activated when that is the wallet of the signed-in fundraiser.
  if (!isAddressEqual(account, sessionAddress as Address)) {
    throw new CampaignRegistrationError(
      "The connected wallet is not the one you signed in with."
    )
  }

  const chainId = config.chains[0].id
  if (walletChainId !== chainId) {
    try {
      await switchChain(config, { chainId })
    } catch (error) {
      throw toRegistrationError(error)
    }
  }

  return { contractAddress, account, chainId }
}

type RegisterCampaignParams = Registrar & {
  campaign: Pick<FundraiserCampaignDetailData, "id" | "goalAmount" | "endAt">
  /** Transaction of an earlier attempt whose result is still unknown. */
  pendingHash?: Hash
  /** Called with the sent transaction, and with `undefined` once it failed. */
  onHashChange?: (hash: Hash | undefined) => void
}

/** Registers a saved campaign on the Pawfund contract and waits for it. */
async function registerCampaign(
  config: Config,
  params: RegisterCampaignParams
): Promise<void> {
  const { contractAddress, account, chainId, campaign, onHashChange } = params
  const campaignId = toContractCampaignId(campaign.id)
  const contract = {
    address: contractAddress,
    abi: pawfundAbi,
    chainId,
  } as const

  const waitUntilRegistered = async (hash: Hash) => {
    const client = getPublicClient(config, { chainId })
    if (!client) throw new Error(`No client for chain ${chainId}`)

    const receipt = await client.waitForTransactionReceipt({ hash })
    // A wallet can replace the transaction, such as when the user cancels it,
    // so a successful receipt alone does not prove the registration.
    return hasRegistered(receipt)
  }

  const hasRegistered = (receipt: TransactionReceipt) =>
    parseEventLogs({
      abi: pawfundAbi,
      eventName: "CampaignCreated",
      logs: receipt.logs,
      args: { campaignId, fundraiser: account },
    }).some((log) => isAddressEqual(log.address, contractAddress))

  try {
    if (params.pendingHash) {
      if (await waitUntilRegistered(params.pendingHash)) return
      onHashChange?.(undefined)
    }

    let request
    try {
      ;({ request } = await simulateContract(config, {
        ...contract,
        account,
        functionName: "createCampaign",
        // Must equal the saved values, or the campaign is never activated.
        args: [
          campaignId,
          parseUnits(campaign.goalAmount.toFixed(USDC_DECIMALS), USDC_DECIMALS),
          BigInt(Math.floor(Date.parse(campaign.endAt) / 1000)),
        ],
      }))
    } catch (error) {
      if (getRevertName(error) !== "CampaignAlreadyExists") throw error

      const { fundraiser } = await readContract(config, {
        ...contract,
        functionName: "getCampaign",
        args: [campaignId],
      })
      // An earlier attempt went through after all.
      if (isAddressEqual(fundraiser, account)) return

      throw new CampaignRegistrationError(
        "This campaign could not be registered. Publish again to retry with a new campaign ID.",
        { cause: error, isIdTaken: true }
      )
    }

    const hash = await writeContract(config, request)
    onHashChange?.(hash)

    if (!(await waitUntilRegistered(hash))) {
      onHashChange?.(undefined)
      throw new CampaignRegistrationError(
        "The transaction did not go through. Please try again."
      )
    }
  } catch (error) {
    throw toRegistrationError(error)
  }
}

export { CampaignRegistrationError, prepareRegistration, registerCampaign }
