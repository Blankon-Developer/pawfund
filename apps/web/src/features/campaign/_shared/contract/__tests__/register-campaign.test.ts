import { pawfundAbi, toContractCampaignId } from "@/lib/pawfund"
import { connect, createConfig, disconnect } from "@wagmi/core"
import { mock as mockConnector } from "@wagmi/connectors"
import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  decodeFunctionData,
  encodeAbiParameters,
  encodeErrorResult,
  encodeEventTopics,
  encodeFunctionResult,
  http,
  type Address,
  type Hash,
  type Hex,
} from "viem"
import { baseSepolia } from "viem/chains"
import {
  CampaignRegistrationError,
  prepareRegistration,
  registerCampaign,
} from "../register-campaign"

const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3"
const ACCOUNT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
const OTHER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
const HASH: Hash = `0x${"11".repeat(32)}`
const OLD_HASH: Hash = `0x${"22".repeat(32)}`
const campaign = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  goalAmount: 1234.56,
  endAt: "2030-03-17T17:46:40.000Z",
}
const campaignId = toContractCampaignId(campaign.id)

/** What the fake node answers. */
type Node = {
  /** Fundraiser that already owns the id. */
  owner?: Address
  revert?: "EnforcedPause" | "InvalidEndAt"
  sendError?: { code: number; message: string }
  receipts: Record<Hash, { status: "0x1" | "0x0"; registered: boolean }>
}
let node: Node
let sent: { to: Address; data: Hex }[]

function receipt(hash: Hash) {
  const result = node.receipts[hash]
  if (!result) return null
  const block = {
    blockHash: `0x${"33".repeat(32)}`,
    blockNumber: "0x1",
    transactionHash: hash,
    transactionIndex: "0x0",
  }
  return {
    ...block,
    status: result.status,
    from: ACCOUNT,
    to: CONTRACT,
    contractAddress: null,
    cumulativeGasUsed: "0x1",
    effectiveGasPrice: "0x1",
    gasUsed: "0x1",
    logsBloom: "0x",
    type: "0x2",
    logs: result.registered
      ? [
          {
            ...block,
            address: CONTRACT,
            logIndex: "0x0",
            removed: false,
            topics: encodeEventTopics({
              abi: pawfundAbi,
              eventName: "CampaignCreated",
              args: { campaignId, fundraiser: ACCOUNT },
            }),
            data: encodeAbiParameters(
              [{ type: "uint256" }, { type: "uint256" }],
              [BigInt(1), BigInt(1)]
            ),
          },
        ]
      : [],
  }
}

function call(data: Hex): { result: Hex } | { error: object } {
  const { functionName } = decodeFunctionData({ abi: pawfundAbi, data })
  if (functionName === "getCampaign") {
    return {
      result: encodeFunctionResult({
        abi: pawfundAbi,
        functionName: "getCampaign",
        result: {
          fundraiser: node.owner!,
          cancelled: false,
          endAt: BigInt(1),
          goalAmount: BigInt(1),
          totalDonated: BigInt(0),
          totalWithdrawn: BigInt(0),
          totalRefunded: BigInt(0),
          donorCount: BigInt(0),
        },
      }),
    }
  }

  const revert = (errorData: Hex) => ({
    error: { code: 3, message: "execution reverted", data: errorData },
  })
  if (node.owner) {
    return revert(
      encodeErrorResult({
        abi: pawfundAbi,
        errorName: "CampaignAlreadyExists",
        args: [campaignId],
      })
    )
  }
  if (node.revert === "InvalidEndAt") {
    return revert(
      encodeErrorResult({
        abi: pawfundAbi,
        errorName: "InvalidEndAt",
        args: [BigInt(1)],
      })
    )
  }
  if (node.revert) {
    return revert(
      encodeErrorResult({ abi: pawfundAbi, errorName: node.revert })
    )
  }
  return { result: "0x" }
}

type RpcRequest = { id: number; method: string; params: never[] }

function answer({ method, params }: RpcRequest) {
  switch (method) {
    case "eth_chainId":
      return { result: "0x14a34" }
    case "eth_blockNumber":
      return { result: "0x1" }
    case "eth_call":
      return call((params[0] as { data: Hex }).data)
    case "eth_sendTransaction":
      if (node.sendError) return { error: node.sendError }
      sent.push(params[0])
      return { result: HASH }
    case "eth_getTransactionReceipt":
      return { result: receipt(params[0]) }
    default:
      return { error: { code: -32601, message: `Unexpected ${method}` } }
  }
}

const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const body = (await request.json()) as RpcRequest | RpcRequest[]
    const respond = (item: RpcRequest) => ({
      jsonrpc: "2.0",
      id: item.id,
      ...answer(item),
    })
    return Response.json(
      Array.isArray(body) ? body.map(respond) : respond(body)
    )
  },
})
server.unref()

const url = server.url.href
const chain = {
  ...baseSepolia,
  rpcUrls: { default: { http: [url] } },
  // Without Multicall3, reads reach the fake node one by one.
  contracts: undefined,
}
const config = createConfig({
  chains: [chain],
  connectors: [mockConnector({ accounts: [ACCOUNT] })],
  transports: { [baseSepolia.id]: http(url, { retryCount: 0 }) },
  pollingInterval: 20,
  storage: null,
})

const registrar = {
  contractAddress: CONTRACT,
  account: ACCOUNT,
  chainId: baseSepolia.id,
} as const

async function register(pendingHash?: Hash) {
  const hashes: (Hash | undefined)[] = []
  const error = await registerCampaign(config, {
    ...registrar,
    campaign,
    pendingHash,
    onHashChange: (hash) => hashes.push(hash),
  }).then(
    () => undefined,
    (e: unknown) => e as CampaignRegistrationError
  )
  if (error) expect(error).toBeInstanceOf(CampaignRegistrationError)
  return { error, hashes }
}

beforeEach(async () => {
  sent = []
  node = { receipts: { [HASH]: { status: "0x1", registered: true } } }
  await connect(config, { connector: config.connectors[0] })
})

afterEach(async () => {
  await disconnect(config)
})

describe("prepareRegistration", () => {
  const prepare = (contractAddress?: Address, sessionAddress?: string) =>
    prepareRegistration(config, { contractAddress, sessionAddress })

  test("returns the connected wallet", async () => {
    expect(await prepare(CONTRACT, ACCOUNT.toLowerCase())).toEqual(registrar)
  })

  test("needs a contract address, a wallet and a session", async () => {
    await expect(prepare(undefined, ACCOUNT)).rejects.toThrow("not configured")
    await expect(prepare(CONTRACT, undefined)).rejects.toThrow(
      "Connect your wallet"
    )
    await disconnect(config)
    await expect(prepare(CONTRACT, ACCOUNT)).rejects.toThrow(
      "Connect your wallet"
    )
  })

  test("rejects a wallet other than the signed-in one", async () => {
    await expect(prepare(CONTRACT, OTHER)).rejects.toThrow("not the one")
  })
})

describe("registerCampaign", () => {
  test("sends the saved values in contract units", async () => {
    expect(await register()).toEqual({ error: undefined, hashes: [HASH] })
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe(CONTRACT)
    expect(decodeFunctionData({ abi: pawfundAbi, data: sent[0].data })).toEqual(
      {
        functionName: "createCampaign",
        args: [campaignId, BigInt(1_234_560_000), BigInt(1_900_000_000)],
      }
    )
  })

  test("reports a rejected signature", async () => {
    node.sendError = { code: 4001, message: "User rejected the request." }
    const { error, hashes } = await register()
    expect(error?.message).toContain("You rejected")
    expect(hashes).toEqual([])
  })

  test.each([
    ["EnforcedPause", "paused"],
    ["InvalidEndAt", "end date"],
  ] as const)("explains %s without sending", async (revert, message) => {
    node.revert = revert
    expect((await register()).error?.message).toContain(message)
    expect(sent).toHaveLength(0)
  })

  test("succeeds when this wallet already registered the campaign", async () => {
    node.owner = ACCOUNT
    expect((await register()).error).toBeUndefined()
    expect(sent).toHaveLength(0)
  })

  test("flags an id that another wallet took", async () => {
    node.owner = OTHER
    expect((await register()).error?.isIdTaken).toBe(true)
    expect(sent).toHaveLength(0)
  })

  test.each([
    ["reverted", "0x0"],
    ["was replaced by another one", "0x1"],
  ] as const)("fails when the transaction %s", async (_, status) => {
    node.receipts[HASH] = { status, registered: false }
    const { error, hashes } = await register()
    expect(error?.message).toContain("did not go through")
    expect(hashes).toEqual([HASH, undefined])
  })

  test("waits for the earlier transaction instead of sending again", async () => {
    node.receipts[OLD_HASH] = { status: "0x1", registered: true }
    expect(await register(OLD_HASH)).toEqual({ error: undefined, hashes: [] })
    expect(sent).toHaveLength(0)
  })

  test("sends again when the earlier transaction failed", async () => {
    node.receipts[OLD_HASH] = { status: "0x0", registered: false }
    const { error, hashes } = await register(OLD_HASH)
    expect(error).toBeUndefined()
    expect(hashes).toEqual([undefined, HASH])
    expect(sent).toHaveLength(1)
  })
})
