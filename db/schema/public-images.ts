import { boolean, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const publicImageCleanup = pgTable('public_image_cleanup', {
  url: text('url').primaryKey(),
  legacyAttachment: boolean('legacy_attachment').notNull().default(false),
  versionId: text('version_id'),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow(),
});
