import { sql } from "drizzle-orm"
import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"

export const userRoleEnum = pgEnum("user_role", ["fundraiser", "supporter"])

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    role: userRoleEnum("role").notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    walletAddress: varchar("wallet_address", { length: 42 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("users_email_key")
      .on(table.email)
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex("users_wallet_address_key")
      .on(table.walletAddress)
      .where(sql`${table.deletedAt} IS NULL`),
  ]
)

export const supporters = pgTable("supporters", {
  id: uuid("id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  imageObjectKey: text("image_object_key"),
})

export const fundraisers = pgTable("fundraisers", {
  id: uuid("id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  imageObjectKey: text("image_object_key"),
  contactName: varchar("contact_name", { length: 255 }).notNull(),
  contactPhone: varchar("contact_phone", { length: 255 }).notNull(),
  socialUrl: text("social_url"),
  country: varchar("country", { length: 255 }).notNull(),
  zipCode: varchar("zip_code", { length: 20 }).notNull(),
})

export const authNonces = pgTable(
  "auth_nonces",
  {
    nonce: varchar("nonce", { length: 128 }).primaryKey(),
    walletAddress: varchar("wallet_address", { length: 42 }).notNull(),
    message: text("message").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("auth_nonces_wallet_address_idx").on(table.walletAddress),
    index("auth_nonces_expires_at_idx").on(table.expiresAt),
  ]
)
