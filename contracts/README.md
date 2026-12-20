# Pawfund Smart Contracts (Monolith)

Pawfund is a USDC-based crowdfunding system for animal donations on Base. This project replaces the
factory design in [`sc-pawfund`](https://github.com/Blankon-Developer/sc-pawfund) (one
`PawfundCampaign` contract per campaign, also kept in this folder's git history) with a single
`Pawfund` contract that registers every campaign, holds every donation, and keeps a separate ledger
per campaign.

Because every campaign event is emitted from one address, the backend can follow all activity with
a single Alchemy Custom Webhook instead of scanning many contract addresses.

## Architecture

### Roles

| Role | Holder | Can do |
| --- | --- | --- |
| `DEFAULT_ADMIN_ROLE` | Cold wallet | `pause`, `unpause`, grant/revoke `OPERATOR_ROLE`, `recoverToken` |
| `OPERATOR_ROLE` | Backend hot wallet | `createCampaign` only |
| Campaign fundraiser | Wallet set at creation | `withdraw`, `cancelCampaign` for that campaign |
| Donor | Anyone | `donate`, `donateFor`, `claimRefund` |

- Admin management uses OpenZeppelin `AccessControlDefaultAdminRules`: there is exactly one admin,
  transfers are two-step (`beginDefaultAdminTransfer`, then `acceptDefaultAdminTransfer` by the new
  admin after `defaultAdminDelay()` seconds), and renouncing requires a scheduled transfer to the
  zero address.
- The operator never has access to funds. If its key leaks, the admin revokes it and grants a new
  operator.
- The contract is not upgradeable. A new version is a new deployment at a new address.

### Campaigns

- `campaignId` is the backend UUID as `bytes16`. Each id can be registered once
  (`CampaignAlreadyExists`).
- `createCampaign(bytes16 campaignId, address fundraiser, uint256 goalAmount, uint256 endAt)` keeps
  the same parameters as the old factory.
- `donate(campaignId, amount)` and `donateFor(campaignId, donor, amount)` accept USDC (at least
  `MIN_DONATION = 1_000_000`, i.e., 1 USDC) until `endAt` and count distinct donors in `donorCount`.
  `donateFor` pulls USDC from `msg.sender` while attributing the donation and refund rights to `donor`.
- `withdraw(campaignId, amount)` sends USDC to the campaign fundraiser at any time while active, up
  to `withdrawableBalance(campaignId)`. After cancellation it reverts with `CampaignIsCancelled`.
- `cancelCampaign(campaignId)` permanently cancels a campaign before or after `endAt`. If the
  fundraiser has already withdrawn funds, the shortfall (`totalWithdrawn`) is pulled from the
  fundraiser with `transferFrom`, so the fundraiser must approve it first. After cancellation every
  recorded donation can be refunded and nothing remains withdrawable.
- `claimRefund(campaignId)` returns the caller's full recorded donation to a cancelled campaign.
- `goalAmount` is informational. Donations may exceed it, up to `MAX_SUPPORTED_VALUE` (`2^63 - 1`,
  matching the backend's signed 64-bit integer event decoder). There are no protocol fees.

### Accounting

Each campaign stores packed configuration and cumulative totals (`fundraiser`, `cancelled`, `endAt`,
`goalAmount`, `totalDonated`, `totalWithdrawn`, `totalRefunded`, `donorCount`). Its current escrow
balance is derived on-chain via `campaignBalance(campaignId)` (`totalDonated - totalRefunded` once
cancelled, `totalDonated - totalWithdrawn` while active). `totalAllocated` is the sum of all campaign
balances, and the contract always holds at least that much USDC. These properties are covered by the
invariant suite in `test/invariant/`.

USDC sent with a plain `transfer` instead of `donate` does not belong to any campaign. It shows up
in `unallocatedBalance()` and only the admin can move it out with `recoverToken`. The admin can
never move USDC that belongs to a campaign. Unlike `sc-pawfund`, a direct transfer can no longer be
withdrawn by a fundraiser.

### Pause

`pause()` stops `createCampaign`, `donate`, and `donateFor`. `withdraw`, `cancelCampaign`, and
`claimRefund` are never paused, so pausing cannot freeze funds.

### Units

`goalAmount` and every `amount` use USDC base units (`1 USDC = 1_000_000`). `endAt` is a Unix
timestamp in seconds (UTC). A campaign closes exactly when `block.timestamp >= endAt`.

## Toolchain and Dependencies

The project uses Solidity `0.8.37`, Foundry, and Soldeer as its only dependency manager. Versions
are locked in `soldeer.lock`: `forge-std 1.16.2` and `@openzeppelin-contracts 5.6.1`.

```shell
forge soldeer install --config-location foundry
```

Do not use `forge install`, git submodules, or npm for Solidity dependencies.

## Build and Test

```shell
forge fmt --check
forge lint
forge build --force --sizes
forge test -vvv
```

## Base Configuration

```shell
cp .env.example .env
source .env
```

| Network | Chain ID | Canonical USDC |
| --- | ---: | --- |
| Base Sepolia | 84532 | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |
| Base Mainnet | 8453 | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |

Environment variables used by the deployment script:

| Variable | Meaning |
| --- | --- |
| `PAWFUND_ADMIN` | Cold wallet that receives `DEFAULT_ADMIN_ROLE` |
| `PAWFUND_OPERATOR` | Backend wallet that receives `OPERATOR_ROLE` |
| `PAWFUND_ADMIN_TRANSFER_DELAY` | Optional, seconds before an admin transfer can be accepted (default `86400`) |

The public RPC endpoints in `.env.example` are rate-limited. Use a dedicated provider for
deployments and production.

## Deployment

Store the deployer key in the encrypted Foundry keystore:

```shell
cast wallet import pawfund-deployer --interactive
```

Simulate first:

```shell
forge script script/DeployPawfund.s.sol:DeployPawfund \
  --rpc-url base_sepolia \
  --account pawfund-deployer \
  --sender <DEPLOYER_ADDRESS>
```

Deploy and verify on Base Sepolia:

```shell
forge script script/DeployPawfund.s.sol:DeployPawfund \
  --rpc-url base_sepolia \
  --account pawfund-deployer \
  --sender <DEPLOYER_ADDRESS> \
  --broadcast \
  --verify
```

For mainnet, replace `base_sepolia` with `base_mainnet`. The script rejects every other chain and
selects the canonical USDC address automatically. Record the deployment block from the broadcast
receipt; the backend needs it to backfill events that happened before the webhook existed.

## Usage with `cast`

Convert the backend UUID directly to its 16 RFC-4122 bytes. For example,
`550e8400-e29b-41d4-a716-446655440000` becomes `0x550e8400e29b41d4a716446655440000`.

Create a campaign (operator):

```shell
cast send <PAWFUND_ADDRESS> \
  "createCampaign(bytes16,address,uint256,uint256)" \
  0x550e8400e29b41d4a716446655440000 <FUNDRAISER_ADDRESS> 10000000000 <END_AT_TIMESTAMP> \
  --rpc-url base_sepolia --account pawfund-operator
```

Donate 25 USDC (donor approves the Pawfund contract, not a campaign address):

```shell
cast send <USDC_ADDRESS> "approve(address,uint256)(bool)" <PAWFUND_ADDRESS> 25000000 \
  --rpc-url base_sepolia --account donor
cast send <PAWFUND_ADDRESS> "donate(bytes16,uint256)" 0x550e8400e29b41d4a716446655440000 25000000 \
  --rpc-url base_sepolia --account donor
```

Withdraw (fundraiser):

```shell
cast send <PAWFUND_ADDRESS> "withdraw(bytes16,uint256)" 0x550e8400e29b41d4a716446655440000 10000000 \
  --rpc-url base_sepolia --account fundraiser
```

Cancel (fundraiser). If funds were withdrawn, approve the shortfall first. The shortfall equals
`getCampaign(campaignId).totalWithdrawn`:

```shell
cast send <USDC_ADDRESS> "approve(address,uint256)(bool)" <PAWFUND_ADDRESS> <SHORTFALL> \
  --rpc-url base_sepolia --account fundraiser
cast send <PAWFUND_ADDRESS> "cancelCampaign(bytes16)" 0x550e8400e29b41d4a716446655440000 \
  --rpc-url base_sepolia --account fundraiser
```

Claim a refund (donor):

```shell
cast send <PAWFUND_ADDRESS> "claimRefund(bytes16)" 0x550e8400e29b41d4a716446655440000 \
  --rpc-url base_sepolia --account donor
```

Read a campaign:

```shell
cast call <PAWFUND_ADDRESS> \
  "getCampaign(bytes16)((address,bool,uint64,uint128,uint128,uint128,uint128,uint64))" \
  0x550e8400e29b41d4a716446655440000 --rpc-url base_sepolia
```

The tuple order is `fundraiser, cancelled, endAt, goalAmount, totalDonated, totalWithdrawn,
totalRefunded, donorCount`. Other views: `campaignExists`, `campaignBalance`, `donatedAmount`,
`refundClaimed`, `refundableAmount`, `refundLiability`, `withdrawableBalance`, `totalAllocated`,
`unallocatedBalance`, `MIN_DONATION`, `MAX_SUPPORTED_VALUE`.

Admin actions (`--account pawfund-admin`): `grantRole(bytes32,address)` and
`revokeRole(bytes32,address)` with `cast keccak "OPERATOR_ROLE"`, `pause()`, `unpause()`,
`recoverToken(address,address,uint256)`, and `beginDefaultAdminTransfer(address)`.

## Alchemy Custom Webhook

### Setup

1. In the Alchemy dashboard, create a **Custom Webhook** on the network where Pawfund is deployed.
   Each Custom Webhook maps to a single network. Confirm on the dashboard
   [Chains](https://dashboard.alchemy.com/chains) page that Custom Webhooks support Base Sepolia.
2. Use a GraphQL query that returns every log emitted by the Pawfund address:

   ```graphql
   {
     block(hash: "<ANY_RECENT_BLOCK_HASH>") {
       hash
       number
       timestamp
       logs(filter: {addresses: ["<PAWFUND_ADDRESS>"], topics: []}) {
         index
         topics
         data
         account {
           address
         }
         transaction {
           hash
           index
           status
           from {
             address
           }
         }
       }
     }
   }
   ```

   The block hash is only for testing the query in the dashboard. Alchemy replaces the top-level
   block filter with the latest canonical block when the webhook is created.
3. Point the webhook to the backend endpoint and store the webhook **signing key** in the backend
   configuration.

`topics: []` matches every event from the Pawfund address, including OpenZeppelin role and pause
events. The volume stays proportional to Pawfund activity because the address filter is set. To
receive only campaign events, use a position-0 filter with the topics below.

### Event topics

| Event | topic0 | topic1 | topic2 | data (32-byte words) |
| --- | --- | --- | --- | --- |
| `CampaignCreated(bytes16,address,uint256,uint256)` | `0x54b88267d5ee35034d67f1aad6c59450c8b5bd1561c46240e9490c16b2abdc3f` | campaignId | fundraiser | goalAmount, endAt |
| `DonationReceived(bytes16,address,uint256,uint256,uint256)` | `0xdcb3618989129c8f18bc80a0a28ac23c551b2f6e82f90956c59eb5c76d31411d` | campaignId | donor | amount, totalDonated, donorCount |
| `Withdrawal(bytes16,address,uint256,uint256)` | `0x9dd7b7e41e0c0752279bb9f9c4d8e5a04c96e5b0a4f60f5e863e7807ee05d011` | campaignId | fundraiser | amount, totalWithdrawn |
| `CampaignCancelled(bytes16,address,uint256,uint256)` | `0xf2931d898448f8f48e7e450acb59c4f8c58013253ab505df3173f30f3e298428` | campaignId | fundraiser | refundLiability, shortfallFunded |
| `RefundClaimed(bytes16,address,uint256,uint256)` | `0xc76135f76b0035560d845ecaf893a6cc11859fbbb3539b267e351d6d615b12d7` | campaignId | donor | amount, totalRefunded |
| `TokenRecovered(address,address,uint256)` | `0x879f92dded0f26b83c3e00b12e0395dc72cfc3077343d1854ed6988edd1f9096` | token | to | amount |

These values are pinned by `test/PawfundEventLayout.t.sol`. Regenerate them with
`forge inspect Pawfund events`.

Decoding notes:

- `campaignId` is a `bytes16` topic and is **left-aligned**. The first 16 bytes are the UUID and the
  last 16 bytes are zero: UUID `550e8400-e29b-41d4-a716-446655440000` appears as
  `0x550e8400e29b41d4a716446655440000` followed by 32 zero hex digits.
- Address topics are right-aligned (12 zero bytes, then the 20-byte address).
- Running totals (`totalDonated`, `donorCount`, `totalWithdrawn`, `totalRefunded`) are absolute
  values after the event, so the backend can set them instead of incrementing.

### Backend handling notes

- Verify the `X-Alchemy-Signature` header: an HMAC-SHA256 hex digest of the **raw** request body,
  keyed with the webhook signing key. Reject requests that do not match.
- Logs are under `event.data.block.logs`, and the block number, hash, and timestamp are under
  `event.data.block`.
- Alchemy retries non-2xx responses with exponential backoff (up to about 10 minutes on Free and
  PAYG plans), so the same log can arrive more than once. Deduplicate on
  `(transaction hash, log index)`.
- Only apply running totals when the log is newer than the stored one (compare block number, then
  log index), so a late delivery cannot overwrite newer totals.
- Alchemy documents `event.sequenceNumber` as an incrementing integer for client-side reorg
  handling.
- Backfill anything older than the webhook with `eth_getLogs` on the Pawfund address, starting from
  the deployment block.

## Backend Follow-ups

The `be-pawfund` backend still targets the factory design. Required changes:

- `internal/infra/blockchain/factory_campaign_deployer.go` and `abi/campaign_factory.json`: call
  `Pawfund.createCampaign`. `CampaignCreated` no longer contains a campaign contract address.
- Campaign identity: the `/v1/campaigns/{address}` routes and the unique
  `campaigns.contract_address` column must move to the campaign id, because every campaign shares
  the Pawfund address.
- Add the webhook receiver that verifies the signature and fills `blockchain_events`, `donations`,
  `withdrawals`, and `refunds`, and updates `raised_amount` and `donor_count`.
- `verify-basescan.sh` still points at the old factory and campaign addresses.
