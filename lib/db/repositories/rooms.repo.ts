/**
 * Read-only room and rate-rule queries used by booking, pricing and search.
 * Availability checks consider live holds, paid pending bookings and blocks.
 */

import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { rateRules, roomTypes } from '@/db/schema';

/** Finds a room type by slug, active or not. */
export async function findRoomTypeBySlug(slug: string) {
  const [row] = await db
    .select()
    .from(roomTypes)
    .where(eq(roomTypes.slug, slug))
    .limit(1);
  return row ?? null;
}

/** Finds a published room type by slug. */
export async function findActiveRoomTypeBySlug(slug: string) {
  const [row] = await db
    .select()
    .from(roomTypes)
    .where(and(eq(roomTypes.slug, slug), eq(roomTypes.isActive, true)))
    .limit(1);
  return row ?? null;
}

type QueryExecutor = Pick<typeof db, 'execute'>;

/**
 * Picks the first active room of a type that has no overlapping live hold,
 * paid pending booking or block. Locks the row so concurrent checkouts cannot
 * take the same room.
 */
export async function findAvailableRoom(
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  executor: QueryExecutor = db,
  excludeReservationId?: string,
  preferredRoomId?: string,
) {
  const exclude = excludeReservationId ?? null;
  const result = await executor.execute(sql`
    SELECT r.* FROM rooms r
    WHERE r.room_type_id = ${roomTypeId}
      AND (${preferredRoomId ?? null}::uuid IS NULL OR r.id=${preferredRoomId ?? null}::uuid)
      AND r.status = 'active'
      AND r.is_active = true
      AND NOT EXISTS (
        SELECT 1 FROM room_allocations a WHERE a.room_id=r.id
          AND (${exclude}::uuid IS NULL OR a.booking_key<>${exclude}::uuid)
          AND daterange(a.start_date,a.end_date,'[)') && daterange(${checkIn}::date,${checkOut}::date,'[)')
      )
    ORDER BY r.room_number
    LIMIT 1
    FOR UPDATE OF r SKIP LOCKED
  `);
  return (result.rows?.[0] as { id: string } | undefined) ?? null;
}

/** Lists room types in display order, active-only by default. */
export async function listRoomTypes(activeOnly = true) {
  const query = db.select().from(roomTypes);
  if (activeOnly) {
    return query
      .where(eq(roomTypes.isActive, true))
      .orderBy(roomTypes.sortOrder);
  }
  return query.orderBy(roomTypes.sortOrder);
}

export async function getRoomTypeById(id: string) {
  const [row] = await db
    .select()
    .from(roomTypes)
    .where(eq(roomTypes.id, id))
    .limit(1);
  return row ?? null;
}

/** Lists active rate rules by priority. */
export async function listRoomRateRules() {
  return db
    .select()
    .from(rateRules)
    .where(eq(rateRules.isActive, true))
    .orderBy(rateRules.priority);
}

/** Counts available rooms for several date windows in a single query. */
export async function countAvailableRoomsForStays(
  roomTypeIds: string[],
  stays: readonly { checkIn: string; checkOut: string }[],
  excludeReservationId?: string,
): Promise<Map<string, number>[]> {
  const counts = stays.map(() => new Map<string, number>());
  if (!roomTypeIds.length || !stays.length) return counts;

  const exclude = excludeReservationId ?? null;
  const result = await db.execute(sql`
    WITH requested_stays(stay_index, check_in, check_out) AS (
      VALUES ${sql.join(
        stays.map(
          ({ checkIn, checkOut }, index) =>
            sql`(${index}::int, ${checkIn}::date, ${checkOut}::date)`,
        ),
        sql`, `,
      )}
    )
    SELECT stay.stay_index, r.room_type_id, COUNT(*)::int AS available
    FROM requested_stays stay
    CROSS JOIN rooms r
    WHERE r.room_type_id IN (${sql.join(
      roomTypeIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
      AND r.status = 'active'
      AND r.is_active = true
      AND NOT EXISTS (
        SELECT 1 FROM room_allocations a WHERE a.room_id = r.id
          AND (${exclude}::uuid IS NULL OR a.booking_key <> ${exclude}::uuid)
          AND daterange(a.start_date, a.end_date, '[)') && daterange(stay.check_in, stay.check_out, '[)')
      )
    GROUP BY stay.stay_index, r.room_type_id
  `);
  for (const row of result.rows as {
    stay_index: number;
    room_type_id: string;
    available: number;
  }[]) {
    counts[row.stay_index].set(row.room_type_id, row.available);
  }
  return counts;
}
