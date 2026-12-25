import { USDC_ADDRESS } from "@/constants/tokens"
import {
  BaseError,
  ContractFunctionRevertedError,
  erc20Abi,
  InsufficientFundsError,
  UserRejectedRequestError,
  type Address,
  type Hash,
} from "viem"
import { baseSepolia } from "viem/chains"
import type { Config } from "wagmi"
import {
  getAccount,
  getPublicClient,
  readContract,
  switchChain,
  writeContract,
} from "wagmi/actions"
import { pawfundAddress } from "./address"

/** The chain that holds the Pawfund contract. */
export const pawfundChainId = baseSepolia.id

const RECEIPT_TIMEOUT_MS = 120_000
const ALLOWANCE_ATTEMPTS = 10
const ALLOWANCE_INTERVAL_MS = 1_000

/** A transaction that cannot go through, with a message meant for the user. */
export class TransactionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "TransactionError"
  }
}

/**
 * The transaction was sent, but its result is unknown. It may still succeed, so
 * the user must not be told to simply try again.
 */
export class TransactionUnconfirmedError extends Error {
  constructor(
    public readonly hash: Hash,
    options?: ErrorOptions
  ) {
    super("The transaction was sent but is not confirmed yet.", options)
    this.name = "TransactionUnconfirmedError"
  }
}

export function getTransactionUrl(hash: string) {
  return `${baseSepolia.blockExplorers.default.url}/tx/${hash}`
}

/**
 * Returns the connected wallet and the Pawfund contract, after switching the
 * wallet to the right network.
 */
export async function prepareWallet(
  config: Config,
  messages: { unavailable: string; disconnected: string }
): Promise<{ contract: Address; account: Address }> {
  if (!pawfundAddress) throw new TransactionError(messages.unavailable)

  const { address: account, chainId } = getAccount(config)
  if (!account) throw new TransactionError(messages.disconnected)

  if (chainId !== pawfundChainId) {
    await switchChain(config, { chainId: pawfundChainId })
  }

  return { contract: pawfundAddress, account }
}

/** Waits for a transaction and returns the hash it was mined with. */
async function waitForSuccess(config: Config, hash: Hash): Promise<Hash> {
  const client = getPublicClient(config, { chainId: pawfundChainId })
  if (!client) throw new Error(`No RPC client for chain ${pawfundChainId}`)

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
    throw new TransactionError("The transaction was cancelled in your wallet.")
  }
  if (receipt.status !== "success") {
    throw new TransactionError("The transaction failed on the network.")
  }

  return receipt.transactionHash
}

/**
 * Like `waitForSuccess`, but throws `TransactionUnconfirmedError` when the
 * result stays unknown. Use this for the transaction that moves the funds.
 */
export async function confirmTransaction(
  config: Config,
  hash: Hash
): Promise<Hash> {
  try {
    return await waitForSuccess(config, hash)
  } catch (error) {
    if (error instanceof TransactionError) throw error
    throw new TransactionUnconfirmedError(hash, { cause: error })
  }
}

export function readUsdcBalance(config: Config, owner: Address) {
  return readContract(config, {
    chainId: pawfundChainId,
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [owner],
  })
}

function readAllowance(config: Config, owner: Address, spender: Address) {
  return readContract(config, {
    chainId: pawfundChainId,
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: [owner, spender],
  })
}

/** Lets the contract take exactly `amount` of USDC, unless it already can. */
export async function ensureAllowance(
  config: Config,
  params: {
    contract: Address
    account: Address
    amount: bigint
    /** Shown when the user approved less than `amount`. */
    tooLowMessage: string
    onStep?: (step: "approving" | "confirming-approval") => void
  }
) {
  const { contract, account, amount, onStep } = params
  if ((await readAllowance(config, account, contract)) >= amount) return

  onStep?.("approving")
  const hash = await writeContract(config, {
    chainId: pawfundChainId,
    account,
    address: USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "approve",
    args: [contract, amount],
  })

  onStep?.("confirming-approval")
  await waitForSuccess(config, hash)

  // An RPC node can lag behind the receipt, and wallets let users lower the cap.
  for (let attempt = 0; attempt < ALLOWANCE_ATTEMPTS; attempt++) {
    if ((await readAllowance(config, account, contract)) >= amount) return
    await new Promise((resolve) => setTimeout(resolve, ALLOWANCE_INTERVAL_MS))
  }

  throw new TransactionError(params.tooLowMessage)
}

/**
 * Returns a message for the user. `revertMessages` maps error names of the
 * contract to messages.
 */
export function getTransactionErrorMessage(
  error: unknown,
  revertMessages: Record<string, string> = {}
): string {
  if (error instanceof TransactionError) return error.message

  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) {
      return "You rejected the request in your wallet."
    }
    if (error.walk((e) => e instanceof InsufficientFundsError)) {
      return "Your wallet does not have enough ETH to pay the network fee."
    }

    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (revert instanceof ContractFunctionRevertedError) {
      const message = revertMessages[revert.data?.errorName ?? ""]
      if (message) return message
    }
  }

  return "Something went wrong. Please try again."
}
