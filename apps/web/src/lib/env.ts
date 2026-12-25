import { createEnv } from "@t3-oss/env-nextjs"
import z from "zod"

const commaSeparatedUrls = z.string().min(1).refine(
  (value) =>
    value
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .every((part) => z.url().safeParse(part).success),
  {
    message: "IMAGES_REMOTE_PATTERNS must contain one or more valid URLs separated by commas",
  },
)

export const env = createEnv({
  server: {
    IMAGES_REMOTE_PATTERNS: commaSeparatedUrls,
    DATABASE_URL: z.url(),
    AUTH_SESSION_SECRET: z.string().min(32),
    AUTH_CHAIN_ID: z.coerce.number().int().positive().default(84532),
    BASE_RPC_URL: z.url().optional(),
    /** Signing key of the Alchemy webhook that reports Pawfund events. */
    ALCHEMY_WEBHOOK_SIGNING_KEY: z.string().min(1).optional(),
    S3_ENDPOINT: z.url().optional(),
    S3_REGION: z.string().min(1).default("auto"),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    S3_PUBLIC_URL: z.url().optional(),
  },
  client: {
    NEXT_PUBLIC_BASE_API_URL: z.url(),
    NEXT_PUBLIC_BASE_URL: z.url(),
    NEXT_PUBLIC_REOWN_PROJECT_ID: z.string().min(1),
    /** The one Pawfund contract that holds every campaign. */
    NEXT_PUBLIC_PAWFUND_ADDRESS: z
      .string()
      .regex(/^0x[0-9a-fA-F]{40}$/, "Must be an EVM address")
      .optional(),
    NEXT_PUBLIC_MOCK_SERVER: z.string().transform((value) => value === "true"),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_BASE_API_URL: process.env.NEXT_PUBLIC_BASE_API_URL,
    NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL,
    NEXT_PUBLIC_REOWN_PROJECT_ID: process.env.NEXT_PUBLIC_REOWN_PROJECT_ID,
    NEXT_PUBLIC_PAWFUND_ADDRESS: process.env.NEXT_PUBLIC_PAWFUND_ADDRESS,
    NEXT_PUBLIC_MOCK_SERVER: process.env.NEXT_PUBLIC_MOCK_SERVER,
  },
})
