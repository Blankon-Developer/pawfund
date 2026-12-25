# API & Data Fetching

## API Client

**Location:** [`src/lib/api-client.ts`](../src/lib/api-client.ts)

A thin, typed wrapper around the native `fetch` API. **Always use `apiClient` — never use raw `fetch` directly.**

### Features

- **Auto base URL:** Relative paths (e.g., `/campaigns`) are automatically prefixed with `NEXT_PUBLIC_BASE_API_URL`
- **Full URLs:** Paths starting with `http` are used as-is
- **SSR cookie forwarding:** On the server, reads cookies from `next/headers` and forwards them to the backend (enables authenticated Server Components)
- **Default headers:** `Content-Type: application/json`, `Accept: application/json`
- **Default cache:** `no-store` (always fresh)
- **Error handling:** Throws `ApiError` (non-2xx) or `ApiValidationError` (HTTP 422). On the client, shows a Sonner toast automatically when `defaultApiErrorToast: true`

### Methods

```ts
import { apiClient } from '@/lib/api-client'

// GET
const res = await apiClient.get<MyType>('/endpoint', options)

// POST
const res = await apiClient.post<ResponseType, BodyType>('/endpoint', body, options)

// PUT
const res = await apiClient.put<ResponseType, BodyType>('/endpoint', body, options)

// PATCH
const res = await apiClient.patch<ResponseType, BodyType>('/endpoint', body, options)

// DELETE
const res = await apiClient.delete<ResponseType>('/endpoint', options)

// Always extract `.data` — the actual payload is nested inside the response envelope
return res.data
```

### Options

```ts
type ApiClientRequestOptions = {
  headers?: Record<string, string>
  params?: Record<string, string | number | boolean | undefined | null>  // Query params
  cache?: RequestCache
  next?: NextFetchRequestConfig  // Next.js fetch extensions (revalidate, tags)
  defaultApiErrorToast?: boolean  // Show toast on error (default: false)
  cookie?: string                 // Manual cookie override
  bearerToken?: string              // Manual Bearer token override
  // ...standard fetch options
}
```

---

## API Response Envelope

All backend responses follow this shape:

```ts
type ApiResponseType<T> = {
  code: string       // API status code string (e.g., "SUCCESS", "NOT_FOUND")
  message: string    // Human-readable message
  data?: T           // The actual payload — always extract this
  pagination?: {     // Present on paginated list endpoints
    current: number
    pageSize: number
    totalPages: number
    totalItems: number
  }
  errors?: Record<string, string[]>  // Only on HTTP 422 validation errors
}
```

> Paginated endpoints return both `res.data` and `res.pagination`. Return them together as `{ campaigns: res.data, pagination: res.pagination }` so the caller has access to both.

---

## Error Handling

```ts
import { ApiError, ApiValidationError } from '@/utils/api-error'

try {
  const res = await apiClient.get<MyType>('/endpoint')
  return res.data
} catch (error) {
  if (error instanceof ApiValidationError) {
    // HTTP 422 — field validation errors
    // error.errors: Record<string, string[]>
  } else if (error instanceof ApiError) {
    // Other non-2xx errors
    // error.status: number, error.code: string
  }
  throw error
}
```

Errors in Server Components should be handled with **`react-error-boundary`**. Let the async data-fetching function throw, and wrap the component tree in an `ErrorBoundary`:

```tsx
// app/my-page/page.tsx — let it throw
export default async function Page() {
  const data = await getMyData()  // throws on error — caught by ErrorBoundary

  return <MyComponent data={data} />
}
```

```tsx
// app/my-page/layout.tsx (or a parent layout/page)
import { ErrorBoundary } from 'react-error-boundary'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary fallback={<ErrorState />}>
      {children}
    </ErrorBoundary>
  )
}
```

Alternatively, Next.js's built-in `error.tsx` convention is also supported — create an `error.tsx` file co-located with the route segment. See `node_modules/next/dist/docs/` for the current API.

---

## Writing New API Functions

Place API functions in `src/features/<feature>/_shared/api/<name>.ts` and export them from the feature's `api/index.ts` barrel. Always import from the barrel in hooks, never deep-import the file directly.

### Template: GET (public, no auth)

```ts
// src/features/<feature>/_shared/api/get-my-data.ts
import { apiClient, ApiClientRequestOptions } from '@/lib/api-client'
import { MyType } from '../types'

type GetMyDataParams = {
  id: string
}

const getMyData = async (
  params: GetMyDataParams,
  options?: Omit<ApiClientRequestOptions, 'method'>
) => {
  const res = await apiClient.get<MyType>(`/my-endpoint/${params.id}`, options)
  return res.data  // Always extract .data
}

export { getMyData }
```

### Template: GET with query params (paginated list)

When an endpoint supports filtering/pagination, pass `params` as query string via the `params` option:

```ts
// src/features/campaign/_shared/api/get-campaigns.ts
import { apiClient, ApiClientRequestOptions } from '@/lib/api-client'
import { CampaignItemData } from '../types'

type GetCampaignsParams = {
  search?: string
  sortBy?: 'newest' | 'oldest' | 'close-to-goal' | 'most-donated'
  page?: number
  pageSize?: number
}

const getCampaigns = async (
  params?: GetCampaignsParams,
  options?: Omit<ApiClientRequestOptions, 'method' | 'params'>
) => {
  const res = await apiClient.get<CampaignItemData[]>('/campaigns', {
    ...options,
    params,
  })
  // Return both data and pagination for list endpoints
  return { campaigns: res.data, pagination: res.pagination }
}

export { getCampaigns }
```

### Template: POST with multi-step logic

For mutations that require pre-processing (e.g., uploading a file before creating a resource), compose helper functions inside the same file:

```ts
// src/features/campaign/_shared/api/create-campaign.ts
import { apiClient, ApiClientRequestOptions } from '@/lib/api-client'
import { FundraiserCampaignDetailData } from '../types'

// Step 1: get a pre-signed URL for file upload
async function getPresignImage(params: { contentType: string; size: number }) {
  const res = await apiClient.post<{ objectKey: string; url: string }>(
    '/api/uploads/campaign-image/presign',
    params
  )
  return res.data
}

// Step 2: upload the file directly to object storage (raw fetch — presigned URL is external)
async function uploadImage(image: File) {
  const { objectKey, url: presignUrl } = await getPresignImage({
    contentType: image.type,
    size: image.size,
  })

  await fetch(presignUrl, {
    method: 'PUT',
    body: image,
    headers: { 'Content-Type': image.type },
  }).then((res) => {
    if (!res.ok) throw new Error('Failed to upload image')
  })

  return { objectKey }
}

// Step 3: create campaign, referencing the uploaded image key
async function createCampaign(
  params: { title: string; image: File; /* ...other fields */ },
  options?: Omit<ApiClientRequestOptions, 'method' | 'body'>
) {
  const { image, ...body } = params
  const { objectKey: imageObjectKey } = await uploadImage(image)

  const res = await apiClient.post<FundraiserCampaignDetailData>(
    '/api/fundraiser/campaigns',
    { ...body, imageObjectKey },
    options
  )
  return res.data
}

export { createCampaign }
```

### Authenticated Requests

Pass a `Bearer` token via `Authorization` header:
```ts
const res = await apiClient.get<AuthMeData>('/auth/me', {
  headers: {
    Authorization: `Bearer ${token}`,
  },
})
```

The token is available from:
- **Client:** `useJWTStore(state => state.token)`
- **Server:** Via cookie forwarding (automatic — apiClient reads `next/headers` cookies on server)

---

## Known API Endpoints

| Method | Path | Description | Auth |
|---|---|---|---|
| `GET` | `/auth/message?address={addr}` | Get signing challenge | No |
| `POST` | `/auth/verify` | Verify signature, get JWT | No |
| `GET` | `/auth/me` | Get current user data | Yes (Bearer) |
| `GET` | `/api/campaigns` | List campaigns that are on the contract. Query: `search` (title, short description, fundraiser name), `sortBy`, `filter` (`active` by default, `completed`, `cancelled`), `page`, `pageSize` (max 100) | No |
| `GET` | `/api/campaigns/{id}` | Get an active, completed, or cancelled campaign by UUID (404 for `pending` and `failed`) | No |
| `GET` | `/api/campaigns/{id}/donations` | List a campaign's donations, newest first. Query: `page`, `pageSize` (max 100). 404 for the same campaigns as above | No |
| `GET` | `/api/campaigns/{id}/withdrawals` | List a campaign's withdrawals, newest first. Query: `page`, `pageSize` (max 100). 404 for the same campaigns as above | No |
| `POST` | `/api/campaigns/{id}/reports` | Report a campaign with a `reason` (`scam`, `misleading`, `inappropriate`, `other`) and `details` (required for `other`). Once per user (409), and not for your own campaign (403). Review reports in the `campaign_reports` table with `bun run db:studio` | Yes (registered) |
| `GET` | `/api/fundraiser/campaigns` | List the signed-in fundraiser's campaigns in every status. Query: `sortBy`, `filter` (status), `page`, `pageSize` (max 100) | Yes (fundraiser) |
| `POST` | `/api/fundraiser/campaigns` | Save a new campaign as `pending`, before it is registered on the contract | Yes (fundraiser) |
| `POST` | `/api/webhooks/alchemy` | Receive Pawfund contract events; activates campaigns, records donations with the campaign totals, marks campaigns as cancelled, and records refunds and withdrawals | Alchemy signature |
| `POST` | `/api/uploads/campaign-image/presign` | Get pre-signed URL for campaign image upload | Yes (fundraiser) |
| `POST` | `/api/register/supporter` | Register the signed-in wallet as a supporter | Yes |
| `POST` | `/api/register/fundraiser` | Register the signed-in wallet as a fundraiser | Yes |
| `GET` | `/api/fundraiser/profile` | Get the signed-in fundraiser's profile | Yes (fundraiser) |
| `PUT` | `/api/fundraiser/profile` | Replace the signed-in fundraiser's profile. Omit `imageObjectKey` to keep the image, send `null` to remove it | Yes (fundraiser) |
| `GET` | `/api/supporter/profile` | Get the signed-in supporter's profile | Yes (supporter) |
| `PUT` | `/api/supporter/profile` | Replace the signed-in supporter's profile. Omit `imageObjectKey` to keep the image, send `null` to remove it | Yes (supporter) |
| `GET` | `/api/supporter/donations` | List the signed-in supporter's donations (`success`) and refunds (`refund`), newest first. `amount` is in USDC base units. Query: `page`, `pageSize` (max 100) | Yes (supporter) |
| `GET` | `/api/supporter/refunds` | List the cancelled campaigns whose refund the signed-in supporter did not claim yet. `amount` is the sum of the donations in USDC base units | Yes (supporter) |
| `POST` | `/api/uploads/profile-image/presign` | Get pre-signed URL for profile image upload | Yes |

> Paths that start with `/api/` are route handlers in this app. The others are from the old mocked backend and are no longer used.
>
> More endpoints will be added as features are built.

---

## TanStack Query (React Query)

**Version:** v5 (note: v5 has breaking changes from v4)

**Provider:** [`src/components/provider/react-query.provider.tsx`](../src/components/provider/react-query.provider.tsx)

**Global defaults** (from [`src/lib/react-query.ts`](../src/lib/react-query.ts)):

```ts
const queryConfig = {
  queries: {
    throwOnError: false,   // Don't throw to error boundary by default
    retry: false,           // No automatic retries
    staleTime: 1000 * 60 * 5,   // 5 minutes — data stays fresh
    gcTime: 1000 * 60 * 60,     // 1 hour — data kept in cache
  },
}
```

### Query Key Helpers

Always use the provided query key factories instead of plain arrays. This ensures correct cache scoping and invalidation:

```ts
import { publicQueryKey, authedQueryKey } from '@/lib/react-query'

// For public (unauthenticated) queries
publicQueryKey(['get-campaigns'])
// → ['public', 'get-campaigns']

publicQueryKey(['get-campaigns', params])
// → ['public', 'get-campaigns', { search: '...', page: 1 }]

// For authenticated queries (user-specific data)
authedQueryKey(['get-my-campaigns'])
// → ['authed', 'get-my-campaigns']
```

Use `publicQueryKey` for data accessible without login (e.g., campaign listings, campaign detail).
Use `authedQueryKey` for user-specific data (e.g., my campaigns, profile).

### Type Helpers

```ts
import { ApiFnReturnType, QueryConfig, MutationConfig } from '@/lib/react-query'

// Get the return type of an async API function
type MyDataType = ApiFnReturnType<typeof getMyData>

// Omit queryKey + queryFn from queryOptions (for passing custom options)
type MyQueryConfig = QueryConfig<typeof getQueryOptions>

// Typed mutation options
type MyMutationConfig = MutationConfig<typeof postMyData>
```

---

## Pattern: Query Hook

Place query hooks in `src/features/<feature>/_shared/hooks/use-<name>.ts`.

Each query hook file exports a **single named export** that bundles the hook function and the `getQueryOptions` factory together via `Object.assign`. This lets consumers access `getQueryOptions` for SSR prefetching or cache invalidation without importing a separate symbol.

```
useMyHook(params, queryConfig?)     → calls useQuery internally
useMyHook.getQueryOptions(params)   → returns raw queryOptions (for prefetch / invalidation)
```

### Query hook — required params (e.g., fetch by ID)

```ts
// src/features/<feature>/_shared/hooks/use-get-campaign-detail.ts
import { publicQueryKey, QueryConfig } from '@/lib/react-query'
import { queryOptions } from '@tanstack/react-query'
import { getCampaignDetail } from '../api'
import { useQuery } from 'wagmi/query'

type GetCampaignDetailParams = Parameters<typeof getCampaignDetail>[0]

const getQueryOptions = (params: GetCampaignDetailParams) =>
  queryOptions({
    queryKey: publicQueryKey(['get-campaign-detail', params]),
    queryFn: () => getCampaignDetail(params),
  })

const useGetCampaignDetailRoot = (
  params: GetCampaignDetailParams,
  queryConfig?: QueryConfig<typeof getQueryOptions>
) => {
  return useQuery({
    ...getQueryOptions(params),
    ...queryConfig,
  })
}

export const useGetCampaignDetail = Object.assign(useGetCampaignDetailRoot, {
  getQueryOptions,
})
```

### Query hook — optional params (e.g., filtered list)

When all params are optional, use a destructured options object and make `params` optional. Adjust the query key to omit params when all values are `undefined` (avoids unnecessary cache misses):

```ts
// src/features/<feature>/_shared/hooks/use-get-campaigns.ts
import { queryOptions } from '@tanstack/react-query'
import { getCampaigns } from '../api'
import { publicQueryKey, QueryConfig } from '@/lib/react-query'
import { useQuery } from 'wagmi/query'

type GetCampaignsParams = Parameters<typeof getCampaigns>[0]

const getQueryOptions = (params?: GetCampaignsParams) =>
  queryOptions({
    queryKey: Object.values(params ?? {}).every((value) => value === undefined)
      ? publicQueryKey(['get-campaigns'])
      : publicQueryKey(['get-campaigns', params]),
    queryFn: () => getCampaigns(params),
  })

type UseGetCampaignsOptions = {
  params?: GetCampaignsParams
  queryConfig?: QueryConfig<typeof getQueryOptions>
}

const useGetCampaignsRoot = ({ params, queryConfig }: UseGetCampaignsOptions = {}) => {
  return useQuery({
    ...getQueryOptions(params),
    ...queryConfig,
  })
}

export const useGetCampaigns = Object.assign(useGetCampaignsRoot, getQueryOptions)
```

### Query hook — authenticated (user-specific data)

Use `authedQueryKey` instead of `publicQueryKey`:

```ts
// src/features/<feature>/_shared/hooks/use-get-my-campaigns.ts
import { authedQueryKey, QueryConfig } from '@/lib/react-query'
import { queryOptions } from '@tanstack/react-query'
import { getMyCampaigns } from '../api'
import { useQuery } from 'wagmi/query'

type GetMyCampaignsParams = Parameters<typeof getMyCampaigns>[0]

const getQueryOptions = (params?: GetMyCampaignsParams) =>
  queryOptions({
    queryKey: Object.values(params ?? {}).every((value) => value === undefined)
      ? authedQueryKey(['get-my-campaigns'])
      : authedQueryKey(['get-my-campaigns', params]),
    queryFn: () => getMyCampaigns(params),
  })

type UseGetMyCampaignsOptions = {
  params?: GetMyCampaignsParams
  queryConfig?: QueryConfig<typeof getQueryOptions>
}

const useGetMyCampaignsRoot = ({ params, queryConfig }: UseGetMyCampaignsOptions = {}) => {
  return useQuery({
    ...getQueryOptions(params),
    ...queryConfig,
  })
}

export const useGetMyCampaigns = Object.assign(useGetMyCampaignsRoot, {
  getQueryOptions,
})
```

### Using a query hook

```tsx
// Basic usage
const { data, isLoading, isError } = useGetCampaignDetail({ id: campaignId })

// With conditional enabling
const { data } = useGetCampaignDetail(
  { id },
  { enabled: !!id }
)

// Access paginated list + pagination metadata
const { data } = useGetCampaigns({ params: { page: 1, pageSize: 10 } })
// data.campaigns → CampaignItemData[]
// data.pagination → { current, pageSize, totalPages, totalItems }
```

---

## Pattern: Mutation Hook

Place mutation hooks in `src/features/<feature>/_shared/hooks/use-<name>.ts`.

Mutation hooks accept a `MutationConfig` directly (not wrapped in an options object). They handle success/error feedback internally and expose `mutationConfig` callbacks so callers can chain extra logic (e.g., navigating after success).

```ts
// Simplified: the real src/features/campaign/_shared/hooks/use-create-campaign.ts also registers
// the campaign on the contract. See "Create Campaign Flow" in web3-stack.md.
import { MutationConfig, queryClient } from '@/lib/react-query'
import { useMutation } from '@tanstack/react-query'
import { createCampaign } from '../api'
import { useGetMyCampaigns } from './use-get-my-campaigns'
import { ApiError } from '@/utils/api-error'
import { toast } from 'sonner'

function useCreateCampaign(
  mutationConfig: MutationConfig<typeof createCampaign> = {}
) {
  return useMutation({
    mutationFn: (params) => createCampaign(params),
    ...mutationConfig,
    onSuccess: (data, ...args) => {
      toast.success('Campaign created successfully!')
      // Invalidate the related list query so it refetches fresh data
      queryClient.invalidateQueries({
        queryKey: useGetMyCampaigns.getQueryOptions().queryKey,
      })
      // Call the caller's onSuccess after internal logic
      mutationConfig.onSuccess?.(data, ...args)
    },
    onError: (error, ...args) => {
      if (error instanceof ApiError) {
        error.showToast({
          title: 'An error occurred while creating the campaign.',
          description: error.message,
        })
      }
      mutationConfig.onError?.(error, ...args)
    },
  })
}

export { useCreateCampaign }
```

Key conventions for mutation hooks:

- **`MutationConfig` is the direct argument** (not nested in an options object)
- **Spread `mutationConfig` before internal handlers** — this allows overriding defaults
- **Chain caller callbacks** (`mutationConfig.onSuccess?.()`, `mutationConfig.onError?.()`) after internal logic so both run
- **Invalidate related queries** in `onSuccess` using `queryClient.invalidateQueries` with the target hook's `getQueryOptions().queryKey`
- **Show a `toast.success`** on success and call `error.showToast()` from `ApiError` on error

### Using a mutation hook

```tsx
const { mutate, isPending } = useCreateCampaign({
  onSuccess: () => {
    router.push('/dashboard')
  },
})

// Trigger the mutation
mutate({
  title: 'Help stray cats',
  image: fileInput.files[0],
  goalAmount: 5000,
  // ...
})
```

---

## Server Component Data Fetching

For **Server Components**, call the API function directly without hooks. Catch errors at the page level:

```ts
// src/app/campaigns/page.tsx
export default async function Page() {
  const campaigns = await getCampaigns().catch((error) => {
    console.error('Error fetching campaigns:', error)
    return null
  })

  if (!campaigns) {
    return <ErrorState />
  }

  return <CampaignList campaigns={campaigns} />
}
```

For **SSR prefetching** with TanStack Query (hydrate cache before sending HTML), use `getQueryOptions` from the hook:

```ts
import { queryClient } from '@/lib/react-query'
import { dehydrate, HydrationBoundary } from '@tanstack/react-query'
import { useGetCampaignDetail } from '@/features/campaign'

export default async function Page({ params }: { params: { address: string } }) {
  await queryClient.prefetchQuery(
    useGetCampaignDetail.getQueryOptions({ address: params.address })
  )

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <CampaignDetailClient address={params.address} />
    </HydrationBoundary>
  )
}
```

For server-side **cache control**, pass `next` options:
```ts
const res = await apiClient.get<MyType>('/endpoint', {
  next: { revalidate: 60 },  // ISR: revalidate every 60 seconds
  // or
  next: { tags: ['my-tag'] }, // On-demand revalidation
})
```

---

## MSW (Mock Service Worker)

**Version:** v2

Mock the backend API during development when the backend is unavailable.

**Enable:** Set `NEXT_PUBLIC_MOCK_SERVER=true` in `.env.development`

**Handler location:** `src/_mocks/`

**Provider:** [`src/components/provider/msw.provider.tsx`](../src/components/provider/msw.provider.tsx) — conditionally activates MSW based on the env var.

**Service worker:** Already initialized in `public/` (`mockServiceWorker.js`).

To add a new mock handler:
```ts
// src/_mocks/handlers/campaigns.ts
import { http, HttpResponse } from 'msw'

export const campaignHandlers = [
  http.get('/campaigns', () => {
    return HttpResponse.json({
      code: 'SUCCESS',
      message: 'OK',
      data: [/* mock campaigns */],
    })
  }),
]
```
