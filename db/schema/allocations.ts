import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

import { rooms } from './rooms';

/** Maintained by database triggers; callers mutate the owning domain rows. */
export const roomAllocations = pgTable(
  'room_allocations',
  {
    ownerKind: text('owner_kind').notNull(),
    ownerId: uuid('owner_id').notNull(),
    bookingKey: uuid('booking_key').notNull(),
    roomId: uuid('room_id').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
  },
  (t) => [
    primaryKey({
      name: 'room_allocations_pkey',
      columns: [t.ownerKind, t.ownerId],
    }),
    foreignKey({
      name: 'room_allocations_room_id_fkey',
      columns: [t.roomId],
      foreignColumns: [rooms.id],
    }).onDelete('cascade'),
    check(
      'room_allocations_owner_kind_check',
      sql`${t.ownerKind} IN ('reservation','block','change')`,
    ),
    check('room_allocations_check', sql`${t.endDate} > ${t.startDate}`),
    index('idx_alloc_booking').on(t.bookingKey),
  ],
);
