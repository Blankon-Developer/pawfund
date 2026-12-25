# Pawfund Web — Agent Context

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

---

## What is Pawfund?

**Pawfund** is a Web3-based crowdfunding/donation platform focused on animal welfare. Users can create donation campaigns and contribute USDC to active campaigns via smart contracts on the Base blockchain.

This repository is the **Next.js 16 frontend** (App Router). It communicates with a backend REST API and interacts with EVM smart contracts using Wagmi + Viem + RainbowKit.

**MVP constraints:**
- Blockchain: Base Sepolia (testnet) / Base (mainnet — future)
- Donation token: USDC only (ERC-20)
- Wallets: Browser wallets, the MetaMask app and Base Account. No WalletConnect, because it needs a project ID

---

## Coding Conventions

> These are **mandatory** rules for all agents working in this repo.

### Package Manager
- Use **Bun** exclusively: `bun add`, `bun install`, `bunx`
- Never use `npm`, `yarn`, or `pnpm`

### Next.js
- Before writing any Next.js-specific code (layouts, route handlers, middleware, metadata, image config, etc.), **read the relevant guide** from `node_modules/next/dist/docs/`
- This is **Next.js 16** — many APIs differ from v13/v14/v15. Do not rely on training data for Next.js APIs

### Feature Modules
- All domain logic lives in `src/features/<feature-name>/`
- Each feature exports everything through its `index.ts` barrel
- **Always import from the barrel**, never deep-import: ✅ `@/features/auth` ❌ `@/features/auth/api/get-auth-me`
- See [docs/architecture.md](docs/architecture.md) for the full feature structure convention

### shadcn/ui Components
- shadcn components live in `src/components/shadcn-ui/`
- Import alias: `@/shadcn-ui/<component>` (e.g., `import { Button } from '@/shadcn-ui/button'`)
- Add new components: `bunx shadcn add <component-name>`

### Styling
- **Tailwind CSS v4** — no `tailwind.config.ts`; config is in `src/app/globals.css` via `@theme`
- Use `cn()` from `@/utils` for conditional class merging (re-exports from `clsx` + `tailwind-merge`)
- Never use inline styles

### Validation & Forms
- **Zod v4** — note: API differs from v3. Use `z.string().min(1)` (not `.nonempty()`), `z.object()` etc.
- React Hook Form + `@hookform/resolvers/zod` for all forms
- You can use the predefined hook [src/lib/hook-form.ts](src/lib/hook-form.ts)

### Data Fetching
- **TanStack Query** for client-side fetching; use `queryClient` from `@/lib/react-query`
- Use `apiClient` from `@/lib/api-client` for all HTTP requests — never raw `fetch`
- Prefer **Server Components**; add `'use client'` only when you need hooks or browser APIs
- See [docs/api-and-data-fetching.md](docs/api-and-data-fetching.md)

### State Management
- **Zustand** for global cross-component state only
- Prefer TanStack Query server state cache over Zustand for API data
- See [docs/state-management.md](docs/state-management.md)

### TypeScript
- Strict mode is enabled — avoid `any`, use proper types
- Global API response types in `src/types/api.types.ts`
- Feature-specific types in `src/features/<name>/types/`
