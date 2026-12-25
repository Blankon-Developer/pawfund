import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core"
import { REPORT_REASONS } from "../../constants/campaign-report"
import { users } from "./auth"
import { campaigns } from "./campaign"

export const campaignReportReasonEnum = pgEnum(
  "campaign_report_reason",
  REPORT_REASONS
)

/**
 * Reports about campaigns, one per user and campaign. There is no admin page:
 * review them with `bun run db:studio`. Never expose them publicly.
 */
export const campaignReports = pgTable(
  "campaign_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: campaignReportReasonEnum("reason").notNull(),
    details: text("details").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("campaign_reports_campaign_id_reporter_id_key").on(
      table.campaignId,
      table.reporterId
    ),
  ]
)
