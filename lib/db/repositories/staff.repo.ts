/**
 * Staff, session, recovery-code and password-reset persistence. Login and
 * session helpers enforce lockouts and expiry; admin mutations go through the
 * guard-rail validators and write audit entries.
 */

import { and, desc, eq, gt, ilike, isNull, ne, or, sql } from 'drizzle-orm';

import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import {
  auditLogs,
  passwordResetTokens,
  staffRecoveryCodes,
  staffSessions,
  staffUsers,
} from '@/db/schema';
import type {
  NewPasswordResetToken,
  NewStaffRecoveryCode,
  NewStaffSession,
  NewStaffUser,
  PasswordResetToken,
  StaffRecoveryCode,
  StaffSession,
  StaffUser,
} from '@/db/types';
import { hashToken, randomToken } from '@/lib/auth/crypto';
import { recordAuditLog } from '@/lib/db/repositories/audit.repo';
import {
  sendAdminPasswordResetEmail,
  sendSecurityAlertEmail,
  sendStaffInvitationEmail,
} from '@/lib/mail';
import {
  validateStaffDeactivation,
  validateStaffInvite,
  validateStaffMfaReset,
  validateStaffRoleChange,
} from '@/lib/staff/guard-rails';
import type {
  StaffDetailResponse,
  StaffInviteInput,
  StaffListItem,
  StaffQueryParams,
  StaffUpdateInput,
} from '@/types/staff.types';

/** Finds a staff user by email, including inactive accounts. */
export async function findStaffByEmail(
  email: string,
): Promise<StaffUser | null> {
  const [row] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.email, email))
    .limit(1);
  return row ?? null;
}

/** Finds a staff user by id. */
export async function findStaffById(id: string): Promise<StaffUser | null> {
  const [row] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, id))
    .limit(1);
  return row ?? null;
}

/** Failed attempts allowed before an account is locked. */
export const MAX_FAILED_LOGINS = 5;
/** How long an account stays locked after too many failed attempts. */
export const LOGIN_LOCKOUT_MS = 15 * 60_000;

/**
 * Increments the failed-login counter under a row lock and locks the account
 * once the threshold is reached.
 */
export async function registerFailedLogin(
  id: string,
): Promise<{ staff: StaffUser; locked: boolean }> {
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.id, id))
      .for('update');
    if (!current) throw new Error(ERROR_MESSAGES.STAFF_USER_NOT_FOUND);

    const failedLoginCount = Math.min(current.failedLoginCount + 1, 32767);
    const locked = failedLoginCount >= MAX_FAILED_LOGINS;
    const [staff] = await tx
      .update(staffUsers)
      .set({
        failedLoginCount,
        lockedUntil: locked
          ? new Date(Date.now() + LOGIN_LOCKOUT_MS)
          : current.lockedUntil,
        updatedAt: new Date(),
      })
      .where(eq(staffUsers.id, id))
      .returning();
    return { staff, locked };
  });
}

/** Clears lockout state and records the successful login time and IP. */
export async function recordSuccessfulLogin(
  id: string,
  ipAddress: string | null,
): Promise<StaffUser | null> {
  const [row] = await db
    .update(staffUsers)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      lastLoginIp: ipAddress,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id))
    .returning();
  return row ?? null;
}

/** Stores a new encrypted MFA secret and leaves MFA disabled until confirmed. */
export async function setMfaSecret(
  id: string,
  encryptedSecret: string,
): Promise<StaffUser | null> {
  const [row] = await db
    .update(staffUsers)
    .set({
      mfaSecretEncrypted: encryptedSecret,
      mfaEnabled: false,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id))
    .returning();
  return row ?? null;
}

/** Enables or disables MFA, clearing the stored secret when disabled. */
export async function setMfaEnabled(
  id: string,
  enabled: boolean,
): Promise<StaffUser | null> {
  const [row] = await db
    .update(staffUsers)
    .set({
      mfaEnabled: enabled,
      mfaSecretEncrypted: enabled ? undefined : null,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id))
    .returning();
  return row ?? null;
}

/** Lists staff users, optionally active-only. */
export async function listStaffUsers(activeOnly = false): Promise<StaffUser[]> {
  if (activeOnly) {
    return db.select().from(staffUsers).where(eq(staffUsers.isActive, true));
  }
  return db.select().from(staffUsers);
}

/** Creates a staff user and returns the inserted row. */
export async function createStaff(data: NewStaffUser): Promise<StaffUser> {
  const [row] = await db.insert(staffUsers).values(data).returning();
  return row;
}

/** Updates a staff row, refreshing `updatedAt`; null when it is missing. */
export async function update(
  id: string,
  data: Partial<NewStaffUser>,
): Promise<StaffUser | null> {
  const [row] = await db
    .update(staffUsers)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(staffUsers.id, id))
    .returning();
  return row ?? null;
}

/** Creates a staff session row. */
export async function createSession(
  data: NewStaffSession,
): Promise<StaffSession> {
  const [row] = await db.insert(staffSessions).values(data).returning();
  return row;
}

/** Loads a session by id, including revoked or expired rows. */
export async function findSessionById(
  id: string,
): Promise<StaffSession | null> {
  const [row] = await db
    .select()
    .from(staffSessions)
    .where(eq(staffSessions.id, id))
    .limit(1);
  return row ?? null;
}

/** Finds a live session by token hash; expired or revoked sessions return null. */
export async function findSessionByTokenHash(
  sessionTokenHash: string,
): Promise<StaffSession | null> {
  const now = new Date();
  const [row] = await db
    .select()
    .from(staffSessions)
    .where(
      and(
        eq(staffSessions.sessionTokenHash, sessionTokenHash),
        gt(staffSessions.expiresAt, now),
      ),
    )
    .limit(1);
  if (!row || row.revokedAt) return null;
  return row;
}

/** Finds a session by token hash regardless of expiry, for replay detection. */
export async function findAnySessionByTokenHash(
  sessionTokenHash: string,
): Promise<StaffSession | null> {
  const [row] = await db
    .select()
    .from(staffSessions)
    .where(eq(staffSessions.sessionTokenHash, sessionTokenHash))
    .limit(1);
  return row ?? null;
}

/** Lists a user's unrevoked, unexpired sessions. */
export async function listActiveSessionsForUser(
  staffUserId: string,
): Promise<StaffSession[]> {
  const now = new Date();
  return db
    .select()
    .from(staffSessions)
    .where(
      and(
        eq(staffSessions.staffUserId, staffUserId),
        isNull(staffSessions.revokedAt),
        gt(staffSessions.expiresAt, now),
      ),
    );
}

/** Revokes every session for a user except the current one; returns the count. */
export async function revokeOtherSessionsForUser(
  staffUserId: string,
  currentSessionId: string,
): Promise<number> {
  const rows = await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(staffSessions.staffUserId, staffUserId),
        ne(staffSessions.id, currentSessionId),
        isNull(staffSessions.revokedAt),
      ),
    )
    .returning({ id: staffSessions.id });
  return rows.length;
}

/** Records a successful step-up verification on a session. */
export async function markSessionStepUp(
  id: string,
  at = new Date(),
): Promise<StaffSession | null> {
  const [row] = await db
    .update(staffSessions)
    .set({ stepUpVerifiedAt: at, lastSeenAt: new Date() })
    .where(eq(staffSessions.id, id))
    .returning();
  return row ?? null;
}

/** Revokes one session and returns the updated row. */
export async function revokeSession(
  sessionId: string,
): Promise<StaffSession | null> {
  const [row] = await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(eq(staffSessions.id, sessionId))
    .returning();
  return row ?? null;
}

/** Revokes every session for a user. */
export async function revokeAllSessionsForUser(
  staffUserId: string,
): Promise<void> {
  await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(eq(staffSessions.staffUserId, staffUserId));
}

/** Deletes sessions whose expiry has passed. */
export async function cleanupExpiredSessions(): Promise<void> {
  const now = new Date();
  await db
    .delete(staffSessions)
    .where(sql`${now} > ${staffSessions.expiresAt}`);
}

/** Inserts a batch of hashed recovery codes. */
export async function createRecoveryCodes(
  codes: NewStaffRecoveryCode[],
): Promise<StaffRecoveryCode[]> {
  if (codes.length === 0) return [];
  return db.insert(staffRecoveryCodes).values(codes).returning();
}

/** Lists all recovery codes for a user, used or not. */
export async function findRecoveryCodesForUser(
  staffUserId: string,
): Promise<StaffRecoveryCode[]> {
  return db
    .select()
    .from(staffRecoveryCodes)
    .where(eq(staffRecoveryCodes.staffUserId, staffUserId));
}

/** Lists a user's unused recovery codes. */
export async function findUnusedRecoveryCodesForUser(
  staffUserId: string,
): Promise<StaffRecoveryCode[]> {
  return db
    .select()
    .from(staffRecoveryCodes)
    .where(
      and(
        eq(staffRecoveryCodes.staffUserId, staffUserId),
        isNull(staffRecoveryCodes.usedAt),
      ),
    );
}

/** Replaces all recovery codes for a user in one transaction. */
export async function replaceRecoveryCodes(
  staffUserId: string,
  codes: NewStaffRecoveryCode[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(staffRecoveryCodes)
      .where(eq(staffRecoveryCodes.staffUserId, staffUserId));
    if (codes.length > 0) {
      await tx.insert(staffRecoveryCodes).values(codes);
    }
  });
}

/** Marks an unused recovery code as consumed; null when already used. */
export async function markRecoveryCodeUsed(
  id: string,
): Promise<StaffRecoveryCode | null> {
  const [row] = await db
    .update(staffRecoveryCodes)
    .set({ usedAt: new Date() })
    .where(
      and(eq(staffRecoveryCodes.id, id), isNull(staffRecoveryCodes.usedAt)),
    )
    .returning();
  return row ?? null;
}

/** Stores a hashed password-reset token. */
export async function createPasswordResetToken(
  data: NewPasswordResetToken,
): Promise<PasswordResetToken> {
  const [row] = await db.insert(passwordResetTokens).values(data).returning();
  return row;
}

/** Finds an unexpired, unused password-reset token by hash. */
export async function findValidPasswordResetToken(
  tokenHash: string,
): Promise<PasswordResetToken | null> {
  const now = new Date();
  const [row] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        gt(passwordResetTokens.expiresAt, now),
      ),
    )
    .limit(1);
  if (!row || row.usedAt) return null;
  return row;
}

/** Marks a password-reset token as used; null when already used. */
export async function markPasswordResetTokenUsed(
  id: string,
): Promise<PasswordResetToken | null> {
  const [row] = await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(eq(passwordResetTokens.id, id), isNull(passwordResetTokens.usedAt)),
    )
    .returning();
  return row ?? null;
}

/** Invalidates every outstanding password-reset token for a user. */
export async function invalidatePasswordResetTokensForUser(
  staffUserId: string,
): Promise<void> {
  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(passwordResetTokens.staffUserId, staffUserId),
        isNull(passwordResetTokens.usedAt),
      ),
    );
}

/** Counts active owners, used to prevent removing the last one. */
export async function getActiveOwnerCount(): Promise<number> {
  const res = await db
    .select({ count: sql<number>`count(*)` })
    .from(staffUsers)
    .where(and(eq(staffUsers.role, 'owner'), eq(staffUsers.isActive, true)));
  return Number(res[0]?.count || 1);
}

/** Returns the email addresses of all active owners. */
export async function getAllActiveOwnerEmails(): Promise<string[]> {
  const rows = await db
    .select({ email: staffUsers.email })
    .from(staffUsers)
    .where(and(eq(staffUsers.role, 'owner'), eq(staffUsers.isActive, true)));
  return rows.map((r) => r.email);
}

/** Lists staff for the admin table with role, status and search filters. */
export async function listStaff(
  params: StaffQueryParams,
): Promise<StaffListItem[]> {
  const conditions = [];

  if (params.role && params.role !== 'all') {
    conditions.push(
      eq(staffUsers.role, params.role as 'reception' | 'manager' | 'owner'),
    );
  }

  if (params.status === 'active') {
    conditions.push(
      and(
        eq(staffUsers.isActive, true),
        or(
          sql`${staffUsers.lockedUntil} IS NULL`,
          sql`${staffUsers.lockedUntil} <= now()`,
        ),
        sql`${staffUsers.passwordHash} IS NOT NULL`,
      ),
    );
  } else if (params.status === 'invited') {
    conditions.push(
      and(
        eq(staffUsers.isActive, true),
        sql`${staffUsers.passwordHash} IS NULL`,
      ),
    );
  } else if (params.status === 'deactivated') {
    conditions.push(eq(staffUsers.isActive, false));
  } else if (params.status === 'locked') {
    conditions.push(
      and(
        eq(staffUsers.isActive, true),
        sql`${staffUsers.lockedUntil} > now()`,
      ),
    );
  }

  if (params.q) {
    conditions.push(
      or(
        ilike(staffUsers.firstName, `%${params.q}%`),
        ilike(staffUsers.lastName, `%${params.q}%`),
        ilike(staffUsers.email, `%${params.q}%`),
      ),
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(staffUsers)
    .where(whereClause)
    .orderBy(desc(staffUsers.createdAt));

  const now = new Date();
  return rows.map((u) => {
    let status: 'active' | 'invited' | 'deactivated' | 'locked' = 'active';
    if (!u.isActive) {
      status = 'deactivated';
    } else if (u.lockedUntil && u.lockedUntil > now) {
      status = 'locked';
    } else if (!u.passwordHash && u.invitedAt) {
      status = 'invited';
    }

    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      fullName: `${u.firstName} ${u.lastName}`,
      email: u.email,
      role: u.role,
      status,
      phone: u.phone,
      mfaEnabled: u.mfaEnabled,
      lastLoginAt: u.lastLoginAt?.toISOString() || null,
      lastLoginIp: u.lastLoginIp,
      invitedAt: u.invitedAt?.toISOString() || null,
      deactivatedAt: u.deactivatedAt?.toISOString() || null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    };
  });
}

/** Loads a staff member's admin detail, including inviter and sessions. */
export async function getStaffDetail(
  id: string,
): Promise<StaffDetailResponse | null> {
  const [u] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, id))
    .limit(1);

  if (!u) return null;

  let invitedByName: string | null = null;
  if (u.invitedBy) {
    const [inviter] = await db
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.id, u.invitedBy))
      .limit(1);
    if (inviter) invitedByName = `${inviter.firstName} ${inviter.lastName}`;
  }

  let deactivatedByName: string | null = null;
  if (u.deactivatedBy) {
    const [deactivator] = await db
      .select()
      .from(staffUsers)
      .where(eq(staffUsers.id, u.deactivatedBy))
      .limit(1);
    if (deactivator)
      deactivatedByName = `${deactivator.firstName} ${deactivator.lastName}`;
  }

  const sessions = await db
    .select()
    .from(staffSessions)
    .where(
      and(
        eq(staffSessions.staffUserId, u.id),
        sql`${staffSessions.revokedAt} IS NULL`,
      ),
    )
    .orderBy(desc(staffSessions.createdAt))
    .limit(10);

  const audits = await db
    .select()
    .from(auditLogs)
    .where(or(eq(auditLogs.actorId, u.id), eq(auditLogs.entityId, u.id)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(20);

  const now = new Date();
  let status: 'active' | 'invited' | 'deactivated' | 'locked' = 'active';
  if (!u.isActive) {
    status = 'deactivated';
  } else if (u.lockedUntil && u.lockedUntil > now) {
    status = 'locked';
  } else if (!u.passwordHash && u.invitedAt) {
    status = 'invited';
  }

  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    fullName: `${u.firstName} ${u.lastName}`,
    email: u.email,
    role: u.role,
    status,
    phone: u.phone,
    mfaEnabled: u.mfaEnabled,
    lastLoginAt: u.lastLoginAt?.toISOString() || null,
    lastLoginIp: u.lastLoginIp,
    invitedAt: u.invitedAt?.toISOString() || null,
    deactivatedAt: u.deactivatedAt?.toISOString() || null,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
    invitedByName,
    deactivatedByName,
    activeSessions: sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      deviceLabel: s.userAgent ? s.userAgent.slice(0, 40) : 'Web Browser',
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt?.toISOString() || null,
      expiresAt: s.expiresAt.toISOString(),
      isCurrent: false,
    })),
    recentAudits: audits.map((a) => ({
      id: a.id,
      action: a.action,
      entity: a.entity,
      entityId: a.entityId,
      summary: a.reason || `${a.action} on ${a.entity}`,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

/** Validates and invites a new staff member, then sends the invitation email. */
export async function inviteStaff(params: {
  input: StaffInviteInput;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean; staffId?: string; error?: string }> {
  const { input, actor, ipAddress } = params;

  const existing = await db
    .select({ email: staffUsers.email })
    .from(staffUsers);

  const validation = validateStaffInvite({
    email: input.email,
    existingStaffEmails: existing.map((e) => e.email),
  });

  if (!validation.ok) {
    return { ok: false, error: validation.message };
  }

  const token = randomToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000); // 72 hours single use

  try {
    const [newStaff] = await db
      .insert(staffUsers)
      .values({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        role: input.role,
        phone: input.phone || null,
        isActive: true,
        invitedBy: actor.id,
        invitedAt: new Date(),
        inviteExpiresAt: expiresAt,
      })
      .returning();

    await db.insert(passwordResetTokens).values({
      staffUserId: newStaff.id,
      tokenHash,
      purpose: 'invite',
      expiresAt,
    });

    await sendStaffInvitationEmail({
      staff: newStaff,
      token,
      expiresAt,
      invitedByName: `${actor.firstName} ${actor.lastName}`,
    });

    if (input.role === 'owner') {
      const ownerEmails = await getAllActiveOwnerEmails();
      await sendSecurityAlertEmail({
        toOwnerEmails: ownerEmails,
        action: 'Invited new Owner account',
        targetStaffName: `${input.firstName} ${input.lastName} (${input.email})`,
        actorName: `${actor.firstName} ${actor.lastName}`,
        ipAddress,
      });
    }

    await recordAuditLog({
      actorId: actor.id,
      actorRole: actor.role,
      entity: 'staff_user',
      entityId: newStaff.id,
      action: 'invite',
      reason: `Invited new ${input.role}: ${input.firstName} ${input.lastName}`,
      ipAddress,
    });

    return { ok: true, staffId: newStaff.id };
  } catch (error: unknown) {
    const errObj = error as { code?: string; message?: string };
    if (errObj?.code === ERROR_CODES.DB_UNIQUE_VIOLATION) {
      return {
        ok: false,
        error: ERROR_MESSAGES.EMAIL_ALREADY_IN_USE,
      };
    }
    return {
      ok: false,
      error: errObj?.message || ERROR_MESSAGES.FAILED_CREATE_STAFF_INVITATION,
    };
  }
}

/** Applies an admin staff update after role and self-edit guard-rail checks. */
export async function updateStaff(params: {
  id: string;
  input: StaffUpdateInput;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { id, input, actor, ipAddress } = params;

  const [target] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, id))
    .limit(1);

  if (!target) {
    return { ok: false, error: ERROR_MESSAGES.STAFF_MEMBER_NOT_FOUND };
  }

  if (input.role !== target.role) {
    const ownerCount = await getActiveOwnerCount();
    const roleValidation = validateStaffRoleChange({
      actorId: actor.id,
      targetUserId: target.id,
      targetUserRole: target.role,
      newRole: input.role,
      activeOwnerCount: ownerCount,
    });

    if (!roleValidation.ok) {
      return { ok: false, error: roleValidation.message };
    }

    // Revoke sessions immediately so new role takes effect on next request
    await db
      .update(staffSessions)
      .set({ revokedAt: new Date() })
      .where(eq(staffSessions.staffUserId, target.id));

    const ownerEmails = await getAllActiveOwnerEmails();
    await sendSecurityAlertEmail({
      toOwnerEmails: ownerEmails,
      action: `Role changed from ${target.role} to ${input.role}`,
      targetStaffName: `${target.firstName} ${target.lastName}`,
      actorName: `${actor.firstName} ${actor.lastName}`,
      ipAddress,
    });
  }

  await db
    .update(staffUsers)
    .set({
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      role: input.role,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id));

  await recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    entity: 'staff_user',
    entityId: id,
    action: 'update',
    reason: `Updated profile and role to ${input.role}`,
    ipAddress,
  });

  return { ok: true };
}

/** Deactivates a staff member after checking the last-owner rule. */
export async function deactivateStaff(params: {
  id: string;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { id, actor, ipAddress } = params;

  const [target] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, id))
    .limit(1);

  if (!target) {
    return { ok: false, error: ERROR_MESSAGES.STAFF_MEMBER_NOT_FOUND };
  }

  const ownerCount = await getActiveOwnerCount();
  const validation = validateStaffDeactivation({
    actorId: actor.id,
    targetUserId: target.id,
    targetUserRole: target.role,
    activeOwnerCount: ownerCount,
  });

  if (!validation.ok) {
    return { ok: false, error: validation.message };
  }

  await db
    .update(staffUsers)
    .set({
      isActive: false,
      deactivatedAt: new Date(),
      deactivatedBy: actor.id,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id));

  await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(eq(staffSessions.staffUserId, id));

  const ownerEmails = await getAllActiveOwnerEmails();
  await sendSecurityAlertEmail({
    toOwnerEmails: ownerEmails,
    action: 'Account Deactivated',
    targetStaffName: `${target.firstName} ${target.lastName}`,
    actorName: `${actor.firstName} ${actor.lastName}`,
    ipAddress,
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    entity: 'staff_user',
    entityId: id,
    action: 'deactivate',
    reason: 'Staff account deactivated and all active sessions revoked',
    ipAddress,
  });

  return { ok: true };
}

/** Reactivates a staff member and records the change. */
export async function reactivateStaff(params: {
  id: string;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { id, actor, ipAddress } = params;

  await db
    .update(staffUsers)
    .set({
      isActive: true,
      deactivatedAt: null,
      deactivatedBy: null,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id));

  await recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    entity: 'staff_user',
    entityId: id,
    action: 'reactivate',
    reason: 'Staff account reactivated',
    ipAddress,
  });

  return { ok: true };
}

/** Clears a staff member's failed-login lockout and records the change. */
export async function unlockStaff(params: {
  id: string;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean }> {
  await db
    .update(staffUsers)
    .set({
      failedLoginCount: 0,
      lockedUntil: null,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, params.id));

  await recordAuditLog({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    entity: 'staff_user',
    entityId: params.id,
    action: 'unlock',
    reason: 'Staff account unlocked',
    ipAddress: params.ipAddress,
  });

  return { ok: true };
}

/** Revokes every session for a staff member and records the action. */
export async function revokeAllSessionsForStaff(params: {
  id: string;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean }> {
  await db
    .update(staffSessions)
    .set({ revokedAt: new Date() })
    .where(eq(staffSessions.staffUserId, params.id));

  await recordAuditLog({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    entity: 'staff_session',
    entityId: params.id,
    action: 'revoke_all',
    reason: 'All sessions revoked by admin',
    ipAddress: params.ipAddress,
  });

  return { ok: true };
}

/** Resets a staff member's MFA after guard-rail checks and audits it. */
export async function resetStaffMfa(params: {
  id: string;
  actor: StaffUser;
  ipAddress?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const { id, actor, ipAddress } = params;

  const [target] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, id))
    .limit(1);

  if (!target) {
    return { ok: false, error: ERROR_MESSAGES.STAFF_MEMBER_NOT_FOUND };
  }

  const ownerCount = await getActiveOwnerCount();
  const validation = validateStaffMfaReset({
    actorId: actor.id,
    targetUserId: target.id,
    targetUserRole: target.role,
    activeOwnerCount: ownerCount,
  });

  if (!validation.ok) return { ok: false, error: validation.message };

  await db
    .update(staffUsers)
    .set({
      mfaEnabled: false,
      mfaSecretEncrypted: null,
      updatedAt: new Date(),
    })
    .where(eq(staffUsers.id, id));

  await db
    .delete(staffRecoveryCodes)
    .where(eq(staffRecoveryCodes.staffUserId, id));

  const ownerEmails = await getAllActiveOwnerEmails();
  await sendSecurityAlertEmail({
    toOwnerEmails: ownerEmails,
    action: 'Two-factor authentication reset',
    targetStaffName: `${target.firstName} ${target.lastName}`,
    actorName: `${actor.firstName} ${actor.lastName}`,
    ipAddress,
  });

  await recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    entity: 'mfa',
    entityId: id,
    action: 'reset_2fa',
    reason: 'Two-factor secret and recovery codes cleared',
    ipAddress,
  });

  return { ok: true };
}

/** Creates a one-hour reset token and emails the reset link. */
export async function sendPasswordReset(params: {
  id: string;
  actor: StaffUser;
}): Promise<{ ok: boolean; error?: string }> {
  const [target] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, params.id))
    .limit(1);

  if (!target) {
    return { ok: false, error: ERROR_MESSAGES.STAFF_MEMBER_NOT_FOUND };
  }

  const token = randomToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await db.insert(passwordResetTokens).values({
    staffUserId: target.id,
    tokenHash,
    purpose: 'reset',
    expiresAt,
  });

  await sendAdminPasswordResetEmail({
    staff: target,
    token,
    expiresAt,
  });

  await recordAuditLog({
    actorId: params.actor.id,
    actorRole: params.actor.role,
    entity: 'staff_user',
    entityId: params.id,
    action: 'password_reset_sent',
    reason: 'Password reset link sent by owner',
  });

  return { ok: true };
}

/** Invalidates old invite tokens and sends a fresh invitation. */
export async function resendInvite(params: {
  id: string;
  actor: StaffUser;
}): Promise<{ ok: boolean; error?: string }> {
  const [target] = await db
    .select()
    .from(staffUsers)
    .where(eq(staffUsers.id, params.id))
    .limit(1);

  if (!target)
    return { ok: false, error: ERROR_MESSAGES.STAFF_MEMBER_NOT_FOUND };

  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(passwordResetTokens.staffUserId, target.id),
        eq(passwordResetTokens.purpose, 'invite'),
      ),
    );

  const token = randomToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  await db.insert(passwordResetTokens).values({
    staffUserId: target.id,
    tokenHash,
    purpose: 'invite',
    expiresAt,
  });

  await sendStaffInvitationEmail({
    staff: target,
    token,
    expiresAt,
    invitedByName: `${params.actor.firstName} ${params.actor.lastName}`,
  });

  return { ok: true };
}
