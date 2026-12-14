/**
 * Persistence helpers for enquiries and their threaded replies and internal
 * notes. List queries return newest first; missing rows resolve to `null`.
 */
import { desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { enquiries, enquiryNotes } from '@/db/schema';
import type {
  Enquiry,
  EnquiryNote,
  NewEnquiry,
  NewEnquiryNote,
} from '@/db/types';

/** Lists all enquiries, newest first. */
export async function listEnquiries(): Promise<Enquiry[]> {
  return db.select().from(enquiries).orderBy(desc(enquiries.createdAt));
}

export async function createEnquiry(data: NewEnquiry): Promise<Enquiry> {
  const [row] = await db.insert(enquiries).values(data).returning();
  return row;
}

/**
 * Partially updates an enquiry, stamping `updatedAt`; returns `null` when no
 * row matched.
 */
export async function updateEnquiry(
  id: string,
  data: Partial<NewEnquiry>,
): Promise<Enquiry | null> {
  const [row] = await db
    .update(enquiries)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(enquiries.id, id))
    .returning();
  return row ?? null;
}

/** Inserts an internal note for an enquiry and returns the created row. */
export async function addEnquiryNote(
  data: NewEnquiryNote,
): Promise<EnquiryNote> {
  const [row] = await db.insert(enquiryNotes).values(data).returning();
  return row;
}
