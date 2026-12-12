/**
 * Data access for hotel settings, bank accounts, and social links. Settings
 * live in a singleton row (id 1); bank account and social link reads can
 * include inactive rows.
 */

import { and, eq, exists, gte, inArray, isNotNull, or, sql } from 'drizzle-orm';

import { POLICY_SLUGS } from '@/constants/content';
import { db } from '@/db';
import {
  bankAccounts,
  hotelSettings,
  notificationLogs,
  notificationRecipients,
  rooms,
  roomTypes,
  sitePages,
  socialLinks,
} from '@/db/schema';
import type {
  BankAccount,
  HotelSettings,
  NewBankAccount,
  NewHotelSettings,
  NewSocialLink,
  SocialLink,
} from '@/db/types';
import { recordAuditLog } from '@/lib/db/repositories/audit.repo';
import { toRecipientDTO } from '@/lib/notifications/recipients';

/** Returns the singleton hotel settings row, or null if not yet created. */
export async function getHotelSettings(): Promise<HotelSettings | null> {
  const [row] = await db
    .select()
    .from(hotelSettings)
    .where(eq(hotelSettings.id, 1))
    .limit(1);
  return row ?? null;
}

export async function getAdminSettingsChecklistStats(since: Date) {
  const [activeRooms, activeBanks, activeRecipients, testEmails, policies] =
    await Promise.all([
      db
        .select({ count: sql<number>`count(*)` })
        .from(roomTypes)
        .where(
          and(
            eq(roomTypes.isActive, true),
            sql`nullif(trim(${roomTypes.coverImageUrl}), '') is not null`,
            sql`nullif(trim(${roomTypes.coverImageAlt}), '') is not null`,
            exists(
              db
                .select({ id: rooms.id })
                .from(rooms)
                .where(
                  and(
                    eq(rooms.roomTypeId, roomTypes.id),
                    eq(rooms.isActive, true),
                    eq(rooms.status, 'active'),
                  ),
                ),
            ),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(bankAccounts)
        .where(eq(bankAccounts.isActive, true)),
      db
        .select()
        .from(notificationRecipients)
        .where(
          and(
            eq(notificationRecipients.isActive, true),
            isNotNull(notificationRecipients.email),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(notificationLogs)
        .where(
          and(
            eq(notificationLogs.channel, 'email'),
            eq(notificationLogs.status, 'sent'),
            or(
              eq(notificationLogs.templateKey, 'recipient_test_alert'),
              sql`${notificationLogs.providerResponse}->>'mode' = 'test_send'`,
            ),
            gte(notificationLogs.sentAt, since),
          ),
        ),
      db
        .select({ slug: sitePages.slug })
        .from(sitePages)
        .where(
          and(
            inArray(sitePages.slug, POLICY_SLUGS),
            eq(sitePages.template, 'policy'),
            eq(sitePages.status, 'published'),
          ),
        ),
    ]);

  const recipients = activeRecipients
    .map(toRecipientDTO)
    .filter((recipient) => recipient.destination.trim());
  const bookingRecipientCount = recipients.filter(
    (recipient) => recipient.receivesBookings,
  ).length;
  return {
    activeRoomTypesWithCoverPhotoCount: Number(activeRooms[0]?.count ?? 0),
    activeBankAccountsCount: Number(activeBanks[0]?.count ?? 0),
    activeAlertEmailRecipientsCount: bookingRecipientCount,
    lastTestEmailSentWithin30Days: Number(testEmails[0]?.count ?? 0) > 0,
    policiesPublished: policies.length === POLICY_SLUGS.length,
  };
}

/** Updates a settings section with row locking, version checking and audit logging. */
export async function updateHotelSettingsSection(params: {
  expectedVersion: string;
  fields: Partial<NewHotelSettings>;
  requireActiveBankAccount?: boolean;
  audit: {
    actorId: string;
    actorRole: Parameters<typeof recordAuditLog>[0]['actorRole'];
    action: string;
    reason: Parameters<typeof recordAuditLog>[0]['reason'];
    changes: Record<string, unknown>;
    ipAddress: Parameters<typeof recordAuditLog>[0]['ipAddress'];
    userAgent: Parameters<typeof recordAuditLog>[0]['userAgent'];
  };
}): Promise<
  | { kind: 'missing' }
  | { kind: 'conflict'; settings: HotelSettings; serverVersion: string }
  | { kind: 'bank-required' }
  | { kind: 'updated'; settings: HotelSettings }
> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(hotelSettings)
      .where(eq(hotelSettings.id, 1))
      .for('update');
    if (!current) return { kind: 'missing' };

    const serverVersion = new Date(current.updatedAt).toISOString();
    if (serverVersion !== new Date(params.expectedVersion).toISOString()) {
      return { kind: 'conflict', settings: current, serverVersion };
    }

    if (params.requireActiveBankAccount) {
      const [activeBank] = await tx
        .select({ id: bankAccounts.id })
        .from(bankAccounts)
        .where(eq(bankAccounts.isActive, true))
        .limit(1);
      if (!activeBank) return { kind: 'bank-required' };
    }

    const [updated] = await tx
      .update(hotelSettings)
      .set({ ...params.fields, updatedAt: new Date() })
      .where(eq(hotelSettings.id, 1))
      .returning();
    await recordAuditLog(
      {
        ...params.audit,
        entity: 'hotel_settings',
        entityId: '1',
        changes: {
          before: current,
          after: updated,
          ...params.audit.changes,
        },
      },
      tx,
    );
    return { kind: 'updated', settings: updated };
  });
}

/**
 * Creates or updates the singleton hotel settings row (id 1), always
 * refreshing `updatedAt`.
 */
export async function upsertHotelSettings(
  data: Partial<NewHotelSettings>,
): Promise<HotelSettings> {
  const [row] = await db
    .insert(hotelSettings)
    .values({ id: 1, ...data } as NewHotelSettings)
    .onConflictDoUpdate({
      target: hotelSettings.id,
      set: { ...data, updatedAt: new Date() },
    })
    .returning();
  return row;
}

/** Lists bank accounts, active-only by default. */
export async function listBankAccounts(
  activeOnly = true,
): Promise<BankAccount[]> {
  if (activeOnly) {
    const { eq } = await import('drizzle-orm');
    return db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.isActive, true));
  }
  return db.select().from(bankAccounts);
}

/** Loads a bank account by id, including inactive rows. */
export async function getBankAccountById(
  id: string,
): Promise<BankAccount | null> {
  const [row] = await db
    .select()
    .from(bankAccounts)
    .where(eq(bankAccounts.id, id))
    .limit(1);
  return row ?? null;
}

export async function createBankAccount(
  data: NewBankAccount,
): Promise<BankAccount> {
  const [row] = await db.insert(bankAccounts).values(data).returning();
  return row;
}

/** Updates a bank account, refreshing `updatedAt`; null when it is missing. */
export async function updateBankAccount(
  id: string,
  data: Partial<NewBankAccount>,
): Promise<BankAccount | null> {
  const [row] = await db
    .update(bankAccounts)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(bankAccounts.id, id))
    .returning();
  return row ?? null;
}

export async function deleteBankAccount(
  id: string,
): Promise<BankAccount | null> {
  const [row] = await db
    .delete(bankAccounts)
    .where(eq(bankAccounts.id, id))
    .returning();
  return row ?? null;
}

/** Reorders bank accounts atomically. */
export async function reorderBankAccounts(ids: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [sortOrder, id] of ids.entries()) {
      await tx
        .update(bankAccounts)
        .set({ sortOrder, updatedAt: new Date() })
        .where(eq(bankAccounts.id, id));
    }
  });
}

/** Lists social links, active-only by default. */
export async function listSocialLinks(
  activeOnly = true,
): Promise<SocialLink[]> {
  if (activeOnly) {
    return db.select().from(socialLinks).where(eq(socialLinks.isActive, true));
  }
  return db.select().from(socialLinks);
}

/** Loads a social link by id, including inactive rows. */
export async function getSocialLinkById(
  id: string,
): Promise<SocialLink | null> {
  const [row] = await db
    .select()
    .from(socialLinks)
    .where(eq(socialLinks.id, id))
    .limit(1);
  return row ?? null;
}

export async function createSocialLink(
  data: NewSocialLink,
): Promise<SocialLink> {
  const [row] = await db.insert(socialLinks).values(data).returning();
  return row;
}

/** Updates a social link, refreshing `updatedAt`; null when it is missing. */
export async function updateSocialLink(
  id: string,
  data: Partial<NewSocialLink>,
): Promise<SocialLink | null> {
  const [row] = await db
    .update(socialLinks)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(socialLinks.id, id))
    .returning();
  return row ?? null;
}

export async function deleteSocialLink(id: string): Promise<SocialLink | null> {
  const [row] = await db
    .delete(socialLinks)
    .where(eq(socialLinks.id, id))
    .returning();
  return row ?? null;
}
