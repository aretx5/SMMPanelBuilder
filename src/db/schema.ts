// Drizzle schema mirror of schema.sql (runtime uses parameterised SQL via
// @neondatabase/serverless Pool so demo PGlite and Neon share one code path).
import { pgTable, text, numeric, integer, boolean, timestamp, unique } from "drizzle-orm/pg-core";

export const plans = pgTable("plans", {
  id: text("id").primaryKey(), name: text("name").notNull(), kind: text("kind").notNull().default("free"),
  priceUsd: numeric("price_usd", { precision: 18, scale: 6 }).notNull().default("0"),
  commissionPct: numeric("commission_pct", { precision: 8, scale: 4 }).notNull().default("0"),
  panelLimit: integer("panel_limit").notNull().default(5), features: text("features").notNull().default(""),
});
export const users = pgTable("users", {
  id: text("id").primaryKey(), email: text("email").notNull(), scopeKey: text("scope_key").notNull(),
  tenantId: text("tenant_id"), name: text("name").notNull(), passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(), status: text("status").notNull().default("active"),
  panelLimit: integer("panel_limit").notNull().default(5), referralCode: text("referral_code").unique(),
  apiKeyHash: text("api_key_hash"), currency: text("currency").notNull().default("USD"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique().on(t.email, t.scopeKey)]);
export const tenants = pgTable("tenants", {
  id: text("id").primaryKey(), ownerUserId: text("owner_user_id").notNull(), name: text("name").notNull(),
  slug: text("slug").unique().notNull(), theme: text("theme").notNull().default("harbour"),
  accent: text("accent").notNull().default("#0f766e"), status: text("status").notNull().default("active"),
  planId: text("plan_id").notNull().default("free"),
  platformBalance: numeric("platform_balance", { precision: 18, scale: 6 }).notNull().default("0"),
  customDomain: text("custom_domain"), domainStatus: text("domain_status").notNull().default("none"),
});
export const wallets = pgTable("wallets", {
  userId: text("user_id").primaryKey(), tenantId: text("tenant_id"),
  balance: numeric("balance", { precision: 18, scale: 6 }).notNull().default("0"),
});
export const ledger = pgTable("ledger", {
  id: text("id").primaryKey(), tenantId: text("tenant_id"), userId: text("user_id").notNull(),
  amount: numeric("amount", { precision: 18, scale: 6 }).notNull(),
  balanceBefore: numeric("balance_before", { precision: 18, scale: 6 }).notNull(),
  balanceAfter: numeric("balance_after", { precision: 18, scale: 6 }).notNull(),
  type: text("type").notNull(), reference: text("reference").unique().notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const services = pgTable("services", {
  id: text("id").primaryKey(), tenantId: text("tenant_id").notNull(), categoryId: text("category_id"),
  providerId: text("provider_id"), providerServiceId: text("provider_service_id"),
  name: text("name").notNull(), ratePer1000: numeric("rate_per_1000", { precision: 18, scale: 6 }).notNull(),
  costPer1000: numeric("cost_per_1000", { precision: 18, scale: 6 }).notNull().default("0"),
  minQty: integer("min_qty").notNull().default(10), maxQty: integer("max_qty").notNull().default(100000),
  kind: text("kind").notNull().default("standard"), status: text("status").notNull().default("active"),
});
export const orders = pgTable("orders", {
  id: text("id").primaryKey(), tenantId: text("tenant_id").notNull(), userId: text("user_id").notNull(),
  serviceId: text("service_id").notNull(), serviceName: text("service_name").notNull(),
  link: text("link").notNull(), quantity: integer("quantity").notNull(),
  charge: numeric("charge", { precision: 18, scale: 6 }).notNull(),
  status: text("status").notNull().default("pending"),
  providerOrderId: text("provider_order_id"), idempotencyKey: text("idempotency_key").unique().notNull(),
  refunded: boolean("refunded").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const payments = pgTable("payments", {
  id: text("id").primaryKey(), tenantId: text("tenant_id").notNull(), userId: text("user_id").notNull(),
  method: text("method").notNull(), amount: numeric("amount", { precision: 18, scale: 6 }).notNull(),
  proof: text("proof").notNull().default(""), status: text("status").notNull().default("pending"),
  reference: text("reference").unique().notNull(),
});
