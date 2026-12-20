# Repository Guidelines

Pawfund is a USDC crowdfunding platform for animal welfare on Base. This monorepo holds three
independent projects. Read the guide of the project you are changing before you start:

| Path | Project | Guide |
| --- | --- | --- |
| `apps/web/` | Next.js frontend | [apps/web/AGENTS.md](apps/web/AGENTS.md) |
| `apps/api/` | Go API, campaign deployer, and log backfill | [apps/api/AGENTS.md](apps/api/AGENTS.md) |
| `contracts/` | `Pawfund` smart contract (Foundry) | [contracts/AGENTS.md](contracts/AGENTS.md) |

- Run every command from the project's own folder. There is no root package manager or build tool.
- "This repository" in a project guide means that project's folder.
- GitHub Actions workflows live in `.github/workflows/` at the root, with a path filter per project.
- Use Conventional Commits with the project as scope, such as `feat(api): ...`, `fix(web): ...`, or
  `test(contracts): ...`.
- All campaigns share one `Pawfund` contract and are identified by the backend campaign UUID, encoded
  as `bytes16`. A contract address never identifies a campaign.
- Changing a contract event or function also requires updating the ABI in
  `apps/api/internal/infra/blockchain/abi/pawfund.json` and the code that uses it.
