import "server-only"

import { env } from "@/lib/env"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import * as schema from "./schema"

const globalForDb = globalThis as unknown as {
  postgresClient?: ReturnType<typeof postgres>
}

const client =
  globalForDb.postgresClient ??
  postgres(env.DATABASE_URL, {
    prepare: false,
  })

if (process.env.NODE_ENV !== "production") {
  globalForDb.postgresClient = client
}

export const db = drizzle(client, { schema })
export { client as postgresClient }
