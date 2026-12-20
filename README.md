# Pawfund

Pawfund is a donation platform for animals. Fundraisers create campaigns, and supporters donate USDC
to them through a smart contract on Base.

## Projects

| Path | What it is | Stack |
| --- | --- | --- |
| [`apps/web`](apps/web) | Web application | Next.js, Bun, wagmi |
| [`apps/api`](apps/api) | HTTP API, campaign deployer, and log backfill | Go, PostgreSQL, Redis, RabbitMQ |
| [`contracts`](contracts) | `Pawfund` contract that holds every campaign | Solidity, Foundry, Soldeer |

Each project is independent. Run its commands from its own folder.

## How the projects connect

1. A fundraiser creates a campaign in the web app, and the API stores it and queues a deployment task.
2. The deployer calls `Pawfund.createCampaign` with the campaign UUID encoded as `bytes16`.
3. Contract events reach the API through an Alchemy webhook, which updates donations and totals.

All campaigns share one contract address, so a campaign is always identified by its ID.

## Getting started

### Contracts

```sh
cd contracts
forge soldeer install --config-location foundry
forge test
```

### API

Copy `.env.example` to `.env` and set `JWT_SECRET` first.

```sh
cd apps/api
docker compose up -d postgres minio redis rabbitmq
set -a; . ./.env; set +a
go run github.com/pressly/goose/v3/cmd/goose@v3.27.3 -dir migrations postgres "$DATABASE_URL" up
go run ./cmd/api
```

See [apps/api/README.md](apps/api/README.md) for the deployer, the webhook, and the backfill.

### Web

Copy `.example.env` to `.env` and fill in the values first.

```sh
cd apps/web
bun install
bun run dev
```

## Known gaps

- The web app still opens campaigns by contract address (`/campaign/[address]`), but the API looks
  them up by ID (`/v1/campaigns/{id}`). Campaign detail pages do not work against the API yet.
- The donate button does not send a transaction yet.
- [apps/web/docs/web3-stack.md](apps/web/docs/web3-stack.md) still describes one contract per
  campaign.

## History

This repository was assembled from separate repositories with their commit history. Commit hashes
differ from the originals.

| Path | Source | Imported at |
| --- | --- | --- |
| `apps/api` | [be-pawfund](https://github.com/Blankon-Developer/be-pawfund), `main` | `6ae5392` |
| `apps/web` | [pawfund-web](https://github.com/Blankon-Developer/pawfund-web), `dev` | `f2cd972` |
| `contracts` | [sc-pawfund-monolith](https://github.com/Blankon-Developer/sc-pawfund-monolith), `main` | `8fe9079` |
| `contracts` (history only) | [sc-pawfund](https://github.com/Blankon-Developer/sc-pawfund), `main` | `63aebb0` |

`contracts` started as a factory that deployed one contract per campaign. The single `Pawfund`
contract replaced it, and the factory code remains in the history.
