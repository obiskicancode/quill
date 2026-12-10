import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const backgroundTasks = pgTable(
  'background_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    recordId: uuid('record_id').notNull(),
    payloadVersion: integer('payload_version').notNull().default(1),
    generation: integer('generation').notNull().default(1),
    state: text('state').notNull().default('pending'),
    availableAt: timestamp('available_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    failures: integer('failures').notNull().default(0),
    lastError: text('last_error'),
    leaseToken: uuid('lease_token'),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    dispatchToken: uuid('dispatch_token'),
    dispatchExpiresAt: timestamp('dispatch_expires_at', { withTimezone: true }),
    dispatchVersion: integer('dispatch_version').notNull().default(0),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('background_tasks_business_key').on(table.kind, table.recordId),
    index('background_tasks_due')
      .on(table.availableAt, table.id)
      .where(sql`${table.state} = 'pending'`),
    index('background_tasks_leases')
      .on(table.leaseExpiresAt)
      .where(sql`${table.state} = 'running'`),
    check(
      'background_tasks_kind',
      sql`${table.kind} IN ('notification', 'refund', 'payment', 'hold-expiry', 'change-expiry')`,
    ),
    check(
      'background_tasks_state',
      sql`${table.state} IN ('pending', 'running', 'succeeded', 'blocked', 'dead')`,
    ),
    check(
      'background_tasks_counters',
      sql`${table.attempts} >= 0 AND ${table.failures} >= 0 AND ${table.generation} > 0 AND ${table.dispatchVersion} >= 0 AND ${table.payloadVersion} = 1`,
    ),
    check(
      'background_tasks_lease',
      sql`(${table.state} = 'running' AND ${table.leaseToken} IS NOT NULL AND ${table.leaseExpiresAt} IS NOT NULL) OR (${table.state} <> 'running' AND ${table.leaseToken} IS NULL AND ${table.leaseExpiresAt} IS NULL)`,
    ),
  ],
);
