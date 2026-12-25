import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { campaigns } from "./campaign"

/**
 * One row per `Withdrawal` event of the Pawfund contract. The funds always go
 * to the campaign's fundraiser.
 */
export const withdrawals = pgTable(
  "withdrawals",
  {
    txHash: varchar("tx_hash", { length: 66 }).notNull(),
    /** Position in the block. One transaction can hold several withdrawals. */
    logIndex: integer("log_index").notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    /** USDC base units (6 decimals), as on the contract. */
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    blockNumber: bigint("block_number", { mode: "bigint" }).notNull(),
    /** Time of the block. */
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.txHash, table.logIndex] }),
    index("withdrawals_campaign_id_withdrawn_at_idx").on(
      table.campaignId,
      table.withdrawnAt
    ),
    check("withdrawals_amount_positive", sql`${table.amount} > 0`),
  ]
)
