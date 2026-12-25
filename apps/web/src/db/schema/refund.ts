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
 * One row per `RefundClaimed` event of the Pawfund contract. A refund returns
 * everything the donor gave to one cancelled campaign.
 */
export const refunds = pgTable(
  "refunds",
  {
    txHash: varchar("tx_hash", { length: 66 }).notNull(),
    /** Position in the block. One transaction can hold several refunds. */
    logIndex: integer("log_index").notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    /** Checksummed, as in `donations.donorAddress`. */
    donorAddress: varchar("donor_address", { length: 42 }).notNull(),
    /** USDC base units (6 decimals), as on the contract. */
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    blockNumber: bigint("block_number", { mode: "bigint" }).notNull(),
    /** Time of the block. */
    refundedAt: timestamp("refunded_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.txHash, table.logIndex] }),
    index("refunds_donor_address_refunded_at_idx").on(
      table.donorAddress,
      table.refundedAt
    ),
    check("refunds_amount_positive", sql`${table.amount} > 0`),
  ]
)
