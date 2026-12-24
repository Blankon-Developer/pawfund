import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { fundraisers } from "./auth"

/**
 * - `pending`: saved here, not yet registered on the Pawfund contract
 *   (never expose its id publicly: any wallet could register that id first)
 * - `active`: registered on the contract
 * - `cancelled`: cancelled on the contract, refunds are open
 * - `failed`: registration on the contract failed
 *
 * "completed" is not stored: it is an `active` campaign whose `endAt` has passed.
 */
export const campaignStatusEnum = pgEnum("campaign_status", [
  "pending",
  "active",
  "cancelled",
  "failed",
])

export const campaigns = pgTable(
  "campaigns",
  {
    /** Also the contract's `campaignId`, encoded as `bytes16`. */
    id: uuid("id").defaultRandom().primaryKey(),
    fundraiserId: uuid("fundraiser_id")
      .notNull()
      .references(() => fundraisers.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 255 }).notNull(),
    shortDescription: text("short_description").notNull(),
    story: text("story").notNull(),
    imageObjectKey: text("image_object_key").notNull(),
    country: varchar("country", { length: 255 }).notNull(),
    zipCode: varchar("zip_code", { length: 20 }).notNull(),
    status: campaignStatusEnum("status").default("pending").notNull(),
    /** USDC base units (6 decimals), as on the contract. */
    goalAmount: bigint("goal_amount", { mode: "bigint" }).notNull(),
    /** Copy of the contract's `totalDonated`, in USDC base units. */
    raisedAmount: bigint("raised_amount", { mode: "bigint" })
      .default(sql`0`)
      .notNull(),
    /** Copy of the contract's `donorCount`. */
    donorCount: integer("donor_count").default(0).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("campaigns_fundraiser_id_idx").on(table.fundraiserId),
    index("campaigns_status_created_at_idx").on(table.status, table.createdAt),
    check("campaigns_goal_amount_positive", sql`${table.goalAmount} > 0`),
    check(
      "campaigns_raised_amount_non_negative",
      sql`${table.raisedAmount} >= 0`
    ),
    check("campaigns_donor_count_non_negative", sql`${table.donorCount} >= 0`),
  ]
)
