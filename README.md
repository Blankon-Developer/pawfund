# Pawfund

Pawfund is a donation platform for animals. Fundraisers create campaigns, and supporters donate USDC
to them through a smart contract on Base.

## Projects

| Path | What it is | Stack |
| --- | --- | --- |
| [`apps/web`](apps/web) | Fullstack web application | Next.js, Bun, wagmi |
| [`contracts`](contracts) | `Pawfund` contract that holds every campaign | Solidity, Foundry, Soldeer |

Each project is independent. Run its commands from its own folder.

## How the projects connect

1. A fundraiser creates a campaign in the Next.js app, which stores campaign metadata. The
   fundraiser's own wallet then registers it on-chain via `Pawfund.createCampaign` with the campaign
   UUID encoded as `bytes16`. Anyone can create a campaign, and the caller becomes its fundraiser.
2. Supporters donate USDC directly to the `Pawfund` contract for a given `campaignId`.
3. Contract events are synced back to the app (e.g. via webhooks or log indexing) to update
   donations and totals.

All campaigns share one contract address, so a campaign is always identified by its ID.

## Getting started

### Contracts

```sh
cd contracts
forge soldeer install --config-location foundry
forge test
```

### Web

Copy `.example.env` to `.env` and fill in the values first.

```sh
cd apps/web
bun install
bun run dev
```

## Known gaps

- The legacy Go backend (`apps/api`) has been removed; backend routes, database persistence, and
  event indexing are planned to live directly in `apps/web` as a fullstack Next.js app.
- The web app still opens campaigns by contract address (`/campaign/[address]`) instead of
  campaign ID (`bytes16` UUID).
- Donations are not synced back yet, so campaign totals do not change after a donation.
- [apps/web/docs/web3-stack.md](apps/web/docs/web3-stack.md) still describes one contract per
  campaign.

## History

This repository was assembled from separate repositories with their commit history. Commit hashes
differ from the originals.

| Path | Source | Imported at |
| --- | --- | --- |
| `apps/api` (history only) | [be-pawfund](https://github.com/Blankon-Developer/be-pawfund), `main` | `6ae5392` |
| `apps/web` | [pawfund-web](https://github.com/Blankon-Developer/pawfund-web), `dev` | `f2cd972` |
| `contracts` | [sc-pawfund-monolith](https://github.com/Blankon-Developer/sc-pawfund-monolith), `main` | `8fe9079` |
| `contracts` (history only) | [sc-pawfund](https://github.com/Blankon-Developer/sc-pawfund), `main` | `63aebb0` |

`contracts` started as a factory that deployed one contract per campaign. The single `Pawfund`
contract replaced it, and the factory code remains in the history. The former Go backend in
`apps/api` was removed in favor of migrating to fullstack Next.js in `apps/web`, and remains in git
history.
