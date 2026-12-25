# Web3 Stack

## Overview

Pawfund interacts with the EVM (Ethereum Virtual Machine) using a layered stack:

```
AppKit (UI modal, SIWE/SIWX, wallet discovery)
    └── Wagmi (React hooks: accounts, contracts, transactions)
            └── Viem (low-level EVM: encoding, decoding, contract calls)
```

---

## Blockchain & Network

| Property | Value |
|---|---|
| Target network (MVP) | Base Sepolia (testnet) |
| Chain ID | 84532 |
| CAIP-2 | `eip155:84532` |
| Future | Base mainnet |

Network is configured in [`src/lib/wagmi-adapter.ts`](../src/lib/wagmi-adapter.ts):

```ts
import { baseSepolia } from '@reown/appkit/networks'

export const networks = [baseSepolia]  // First element = default network
```

> **MVP:** Only Base Sepolia is enabled. To add Base mainnet later, import `base` from `@reown/appkit/networks` and add it to the array.

---

## Libraries

### Reown AppKit (`@reown/appkit`)

The wallet connection layer. Provides:
- A pre-built wallet modal (supports MetaMask, Coinbase Wallet, WalletConnect, Smart Wallet, etc.)
- SIWE / SIWX sign-in orchestration
- Network switching UI
- Token balance display in modal

**Config location:** [`src/components/provider/reown.provider.tsx`](../src/components/provider/reown.provider.tsx)

Key hooks from `@reown/appkit/react`:
```ts
import { useAppKit, useAppKitAccount } from '@reown/appkit/react'

const { open } = useAppKit()           // Open the wallet modal
const { status, address } = useAppKitAccount()  // 'connected' | 'disconnected' | 'connecting'
```

**Reown Project ID:** `env.NEXT_PUBLIC_REOWN_PROJECT_ID` — get one at [dashboard.reown.com](https://dashboard.reown.com)

---

### Wagmi (`wagmi`)

React hooks for EVM interactions. Wraps Viem with React Query integration.

**Config:** `wagmiConfig` from [`src/lib/wagmi-adapter.ts`](../src/lib/wagmi-adapter.ts) — a `WagmiAdapter` from `@reown/appkit-adapter-wagmi`.

**SSR support:** Uses `cookieStorage` + `createStorage` so wallet state survives SSR (initial state hydrated from cookies via `cookieToInitialState`).

Commonly used hooks:
```ts
import { useAccount, useReadContract, useWriteContract, useReadContracts } from 'wagmi'

const { address, isConnected, chainId } = useAccount()
```

---

### Viem (`viem`)

Low-level EVM utilities. Used for:
- ABI types (`erc20Abi`)
- Unit conversion (`parseUnits`, `formatUnits`)
- Address types (`0x${string}`)

```ts
import { erc20Abi, parseUnits, formatUnits } from 'viem'
```

---

## USDC Token

| Property | Value |
|---|---|
| Token | USDC (USD Coin) |
| Standard | ERC-20 |
| Decimals | **6** (important: not 18) |
| Base Sepolia address | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |

> **Critical:** USDC uses 6 decimals. Always use `parseUnits(amount.toString(), 6)` when encoding amounts for contract calls.

Use `USDC_ADDRESS` and `USDC_DECIMALS` from [`src/constants/tokens.ts`](../src/constants/tokens.ts). Never hardcode them.

---

## Reading ERC-20 Balances

Custom hook: [`src/hooks/erc20-token-balance.ts`](../src/hooks/erc20-token-balance.ts)

Uses `useReadContracts` to batch-read `balanceOf`, `decimals`, and `symbol` in a single multicall:

```ts
import { useErc20TokenBalance } from '@/hooks/erc20-token-balance'

const { data, isLoading } = useErc20TokenBalance({
  tokenAddress: '0x036CbD53842c5426634e7929541eC2318f3dCF7e', // USDC Base Sepolia
  balanceOf: address,  // The wallet address to check
})

// data.balance     — raw bigint
// data.decimals    — token decimals (6 for USDC)
// data.symbol      — 'USDC'
// data.formatedBalance — human-readable string (e.g. "1,234.56")
```

---

## Smart Contract Architecture

All campaigns share **one** `Pawfund` contract (`NEXT_PUBLIC_PAWFUND_ADDRESS`). A campaign is identified by its UUID (`campaign.id`), encoded as `bytes16` for contract calls. A contract address never identifies a campaign.

```ts
import { pawfundAbi, pawfundAddress, toContractCampaignId } from '@/lib/pawfund'

// 'xxxxxxxx-xxxx-...' → '0xxxxxxxxxxxxx...' (bytes16)
const campaignId = toContractCampaignId(campaign.id)
```

All on-chain interactions (donations, withdrawals, refunds) call the shared contract and pass `campaignId`. The examples below use these imports. `pawfundAddress` is `undefined` when `NEXT_PUBLIC_PAWFUND_ADDRESS` is not set, so handle that before sending a transaction.

### Updating the ABI

`src/lib/pawfund/abi.ts` is generated from `contracts/src/Pawfund.sol`. Never edit it by hand. After changing the contract, run this in `apps/web/` (it needs Foundry and the contract's Soldeer dependencies) and commit the result:

```sh
bun run abi:sync
```

CI runs `bun run abi:check` and fails when the file is out of date.

---

## Smart Contract Interaction Patterns

### Pattern: Read from a contract

Use `useReadContract` (single call) or `useReadContracts` (multicall batch):

```ts
import { useReadContract } from 'wagmi'

const { data } = useReadContract({
  address: pawfundAddress,
  abi: pawfundAbi,
  functionName: 'getCampaign',
  args: [campaignId],
})
```

### Pattern: Write to a contract (transaction)

Use `useSimulateContract` + `useWriteContract` (recommended — simulates first to catch errors):

```ts
import { useSimulateContract, useWriteContract } from 'wagmi'
import { parseUnits } from 'viem'

// Step 1: Simulate to check for errors and get request
const { data: simulateData } = useSimulateContract({
  address: pawfundAddress,
  abi: pawfundAbi,
  functionName: 'donate',
  args: [campaignId, parseUnits('10', 6)],  // 10 USDC (6 decimals)
})

// Step 2: Execute the transaction
const { writeContract, isPending, isSuccess } = useWriteContract()

writeContract(simulateData!.request)
```

---

## Create Campaign Flow

`useCreateCampaign` (behind the **Publish Campaign** button) saves the campaign, then registers it on the contract. The Alchemy webhook makes it public.

```mermaid
sequenceDiagram
    participant Fundraiser
    participant Frontend
    participant API
    participant Pawfund Contract
    participant Alchemy

    Frontend->>Frontend: Check contract address, wallet and network
    Frontend->>API: POST /api/fundraiser/campaigns
    API-->>Frontend: Campaign with status pending
    Frontend->>Fundraiser: Wallet prompt
    Fundraiser->>Pawfund Contract: createCampaign(campaignId, goalAmount, endAt)
    Pawfund Contract-->>Frontend: Receipt with CampaignCreated
    Alchemy->>API: POST /api/webhooks/alchemy
    API->>API: pending → active when the event matches
```

- Send the `goalAmount` and `endAt` that the API returned, not the form values. The webhook only activates a campaign when the event's fundraiser, goal and end time equal the saved ones.
- The connected wallet must be the signed-in wallet, because the contract makes the sender the fundraiser.
- If registration fails, publishing again with the same values continues with the saved campaign. This is kept in memory only, so a page reload leaves the `pending` campaign unused.
- The webhook needs `NEXT_PUBLIC_PAWFUND_ADDRESS` and `ALCHEMY_WEBHOOK_SIGNING_KEY`. Setup steps are in [`contracts/README.md`](../../../contracts/README.md#alchemy-custom-webhook). It handles `CampaignCreated`, `DonationReceived`, `CampaignCancelled`, `RefundClaimed` and `Withdrawal`, and ignores every other event.

The contract calls live in `src/features/campaign/_shared/contract/`.

---

## Donation Flow

Implemented in [`src/features/donation/_shared/api/send-donation.ts`](../src/features/donation/_shared/api/send-donation.ts). Donate buttons use it through `useDonationForm` from `@/features/donation`.

Donating USDC to a campaign takes up to **two sequential transactions**:

```mermaid
sequenceDiagram
    participant Supporter
    participant Frontend
    participant USDC Contract
    participant Pawfund Contract

    Supporter->>Frontend: Enter donation amount
    Frontend->>USDC Contract: approve(pawfundAddress, amount)
    USDC Contract-->>Supporter: Wallet prompt to sign approval
    Supporter->>USDC Contract: Signs ✅
    Frontend->>Pawfund Contract: donate(campaignId, amount)
    Pawfund Contract-->>Supporter: Wallet prompt to sign donation
    Supporter->>Pawfund Contract: Signs ✅
    Pawfund Contract->>Pawfund Contract: Transfers USDC from donor to contract
    Frontend-->>Supporter: Donation confirmed 🎉
```

- **Before any wallet prompt**, the flow switches to Base Sepolia and checks that the contract is not paused, the campaign is registered and open, and the donor has enough USDC.
- **Approve** covers exactly the donated amount, and is skipped when the current allowance is enough.
- **Donate** is simulated first. The minimum is 1 USDC (`MIN_DONATION`).
- If the donation was sent but cannot be confirmed in time, it throws `TransactionUnconfirmedError`. Never show that as a failure: the donor could donate twice.
- Campaign totals come from the database. The Alchemy webhook saves each `DonationReceived` event in the `donations` table and copies the event's `totalDonated` and `donorCount` to the campaign, so an open page shows the new totals only after a reload.
- Alchemy can deliver an event twice or out of order. A donation is identified by its transaction hash and log index, and totals never go down. A donation that a chain reorganization removes is not removed from the database.
- Each `RefundClaimed` event is saved in the `refunds` table. It does not change the campaign totals, as on the contract. My Donations lists it as its own entry, because one refund returns everything the donor gave to that campaign.

---

## Fund Withdrawal Flow

The **Withdraw** button in My Campaigns opens a dialog with the campaign's `withdrawableBalance`, read from the contract, and calls `withdraw(campaignId, amount)`. The code is in [`src/features/campaign/_shared/contract/withdraw-funds.ts`](../src/features/campaign/_shared/contract/withdraw-funds.ts).

- Only the wallet that created the campaign can withdraw. The flow checks this before any wallet prompt.
- A fundraiser can withdraw while the campaign is active and after it ended, but not once it is cancelled.
- The webhook saves each `Withdrawal` event in the `withdrawals` table. `GET /api/campaigns/{id}/withdrawals` makes them public.

---

## Cancel Campaign Flow

**Cancel campaign** in the menu of a My Campaigns card calls `cancelCampaign(campaignId)`, for active and ended campaigns. The code is in [`src/features/campaign/_shared/contract/cancel-campaign.ts`](../src/features/campaign/_shared/contract/cancel-campaign.ts).

- Cancelling is permanent and lets every donor claim a refund, so the fundraiser must type the campaign title.
- The contract takes back everything that was withdrawn (`totalWithdrawn`). The dialog shows that amount, and the flow checks the balance and approves exactly that amount first.
- The status changes when the webhook receives `CampaignCancelled`. Until then the card shows "Cancelling...".

---

## Refund Flow

Donors of a cancelled campaign call `claimRefund(campaignId)`. The code is in [`src/features/donation/_shared/api/claim-refund.ts`](../src/features/donation/_shared/api/claim-refund.ts).

- One claim returns everything the wallet gave to that campaign, so there is one button per campaign, not per donation.
- My Donations lists the refunds from `GET /api/supporter/refunds`. The amount comes from the contract's `refundableAmount`, which already leaves out a claim whose webhook did not arrive yet.
- The page of a cancelled campaign shows the same button to any connected wallet with a refund. Fundraisers and unregistered donors cannot open My Donations.

---

## Sending Transactions

Every flow that sends a transaction uses the helpers in [`src/lib/pawfund/transaction.ts`](../src/lib/pawfund/transaction.ts) and the `usePawfundTransaction` hook, which reports the result with a toast. Never show `TransactionUnconfirmedError` as a failure.

---

## Wallet Support

AppKit is configured to support:
- **Injected wallets:** MetaMask, Coinbase Wallet, any EIP-1193 provider
- **WalletConnect:** All WalletConnect-compatible mobile/desktop wallets
- **Smart Wallet:** Coinbase Smart Wallet (ERC-4337 account abstraction)
- **Social login (via Reown):** Google, GitHub, Apple, X, Discord, Farcaster

`reownAuthentication: false` disables Reown's native authentication — SIWE handles auth instead.
