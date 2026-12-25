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

/** One row per `DonationReceived` event of the Pawfund contract. */
export const donations = pgTable(
  "donations",
  {
    txHash: varchar("tx_hash", { length: 66 }).notNull(),
    /** Position in the block. One transaction can hold several donations. */
    logIndex: integer("log_index").notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "restrict" }),
    /**
     * Checksummed, as in `users.walletAddress`. Not a reference: anyone can
     * donate on the contract without an account here.
     */
    donorAddress: varchar("donor_address", { length: 42 }).notNull(),
    /** USDC base units (6 decimals), as on the contract. */
    amount: bigint("amount", { mode: "bigint" }).notNull(),
    blockNumber: bigint("block_number", { mode: "bigint" }).notNull(),
    /** Time of the block. */
    donatedAt: timestamp("donated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.txHash, table.logIndex] }),
    index("donations_campaign_id_donated_at_idx").on(
      table.campaignId,
      table.donatedAt
    ),
    index("donations_donor_address_donated_at_idx").on(
      table.donorAddress,
      table.donatedAt
    ),
    check("donations_amount_positive", sql`${table.amount} > 0`),
  ]
)
