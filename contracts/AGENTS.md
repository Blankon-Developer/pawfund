# Repository Guidelines

## Project Structure & Module Organization

- `src/` contains the production contract: `Pawfund.sol` is a single monolith that registers every campaign, holds all donated USDC, and keeps a separate ledger per `campaignId`.
- `test/` contains Forge tests. Shared test tokens belong in `test/mocks/`; invariant handlers and suites belong in `test/invariant/`.
- `script/` contains deployment scripts, currently `DeployPawfund.s.sol`.
- `foundry.toml` defines Solidity `0.8.37`, Osaka EVM settings, Base RPC aliases, and Soldeer dependencies.
- Generated `dependencies/`, `cache/`, `out/`, and local `.env` files must remain untracked.

## Build, Test, and Development Commands

Install locked dependencies with Soldeer:

```sh
forge soldeer install --config-location foundry
```

Do not use `forge install`, npm, or git submodules for Solidity dependencies. Run the same checks used by CI:

```sh
forge fmt --check
forge lint
forge build --force --sizes
forge test -vvv
```

Use `forge test --match-contract PawfundTest` or `--match-test test_Donate` for focused runs. Copy `.env.example` to `.env` before simulating deployment; follow the commands in `README.md`.

## Coding Style & Naming Conventions

Use four-space indentation and let `forge fmt` determine Solidity formatting. Pin the pragma to the configured compiler version. Name contracts and custom errors in `PascalCase`, functions and variables in `camelCase`, and constants in `UPPER_SNAKE_CASE`. Prefer custom errors, indexed event fields, immutable configuration, OpenZeppelin utilities, and NatSpec for public behavior. Keep checks-effects-interactions ordering and protect token-moving entry points against reentrancy.

Every campaign event must keep `bytes16 indexed campaignId` as its first indexed field and carry running totals, because the backend consumes events from Alchemy webhooks without extra RPC reads. Changing an event signature changes its topic0 and requires a backend update.

## Testing Guidelines

Tests use Forge and `forge-std`. Test files end in `.t.sol`, suites end in `Test`, setup belongs in `setUp()`, and cases use `test_...`, `test_RevertWhen_...`, `testFuzz_...`, or `invariant_...`. Cover success paths, authorization, zero values, time boundaries, events, accounting, isolation between campaigns, and token-transfer failures. Every behavior change should include a regression test; run the full suite before submitting.

## Commit & Pull Request Guidelines

Follow the Conventional Commit style, such as `feat: add ...`, `test: cover ...`, `docs: document ...`, and `chore: migrate ...`. Keep commits small and independently understandable. Pull requests should explain the contract behavior and security impact, link relevant issues, list verification commands, and note any deployment or environment changes. Screenshots are unnecessary unless documentation gains visual output.

## Security & Configuration

Never commit private keys or `.env`. Use an encrypted Foundry keystore for broadcasts. Validate changes against both Base Sepolia and Base mainnet configuration, but test on Sepolia before any mainnet deployment. All campaign funds share one contract, so treat per-campaign accounting, the `totalAllocated` invariant, admin authorization, fundraiser ownership (always the `createCampaign` caller), withdrawal authorization, and campaign deadlines as security-sensitive. Pause must never block withdrawals, cancellations, or refunds.
