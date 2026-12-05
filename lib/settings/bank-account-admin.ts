import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { bankAccounts, hotelSettings } from '@/db/schema';
import type { NewBankAccount } from '@/db/types';
import type { AdminContext } from '@/lib/auth/session';
import { recordAuditLog } from '@/lib/db/repositories/audit.repo';
import { assertBankAccountStepUp } from '@/lib/settings/step-up';

type BankUpdate = Partial<
  Pick<
    NewBankAccount,
    | 'bankName'
    | 'accountName'
    | 'accountNumber'
    | 'sortCode'
    | 'iban'
    | 'swiftBic'
    | 'instructions'
    | 'currency'
    | 'isActive'
    | 'sortOrder'
  >
>;

export async function updateAdminBankAccount(params: {
  id: string;
  data: BankUpdate;
  context: AdminContext;
  ipAddress: string | null;
  userAgent: string | null;
}) {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: hotelSettings.id })
      .from(hotelSettings)
      .where(eq(hotelSettings.id, 1))
      .for('update');
    const [existing] = await tx
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, params.id));
    if (!existing) return { kind: 'missing' as const };
    if (params.data.isActive === false && existing.isActive) {
      const [settings] = await tx
        .select()
        .from(hotelSettings)
        .where(eq(hotelSettings.id, 1));
      if (settings?.allowBankTransfer) {
        const active = await tx
          .select({ id: bankAccounts.id })
          .from(bankAccounts)
          .where(eq(bankAccounts.isActive, true));
        if (active.length <= 1) return { kind: 'last-active' as const };
      }
    }
    const stepUp = await assertBankAccountStepUp(
      params.context,
      'Update',
      `Modified ${existing.bankName} (${existing.accountNumber.slice(-4)})`,
      params.ipAddress,
      tx,
    );
    if (!stepUp.ok)
      return { kind: 'step-up' as const, response: stepUp.response };
    const [updated] = await tx
      .update(bankAccounts)
      .set({ ...params.data, updatedAt: new Date() })
      .where(eq(bankAccounts.id, params.id))
      .returning();
    await recordAuditLog(
      {
        actorId: params.context.user.id,
        actorRole: params.context.role,
        entity: 'bank_account',
        entityId: params.id,
        action: 'bank_account_updated',
        reason: 'Updated receiving bank account details',
        changes: {
          before: {
            bankName: existing.bankName,
            accountName: existing.accountName,
            accountNumber: `******${existing.accountNumber.slice(-4)}`,
            isActive: existing.isActive,
          },
          after: {
            bankName: updated.bankName,
            accountName: updated.accountName,
            accountNumber: `******${updated.accountNumber.slice(-4)}`,
            isActive: updated.isActive,
          },
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
      tx,
    );
    return { kind: 'updated' as const, account: updated };
  });
}

export async function deleteAdminBankAccount(params: {
  id: string;
  context: AdminContext;
  ipAddress: string | null;
  userAgent: string | null;
}) {
  return db.transaction(async (tx) => {
    await tx
      .select({ id: hotelSettings.id })
      .from(hotelSettings)
      .where(eq(hotelSettings.id, 1))
      .for('update');
    const [existing] = await tx
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, params.id));
    if (!existing) return { kind: 'missing' as const };
    if (existing.isActive) {
      const [settings] = await tx
        .select()
        .from(hotelSettings)
        .where(eq(hotelSettings.id, 1));
      if (settings?.allowBankTransfer) {
        const active = await tx
          .select({ id: bankAccounts.id })
          .from(bankAccounts)
          .where(eq(bankAccounts.isActive, true));
        if (active.length <= 1) return { kind: 'last-active' as const };
      }
    }
    const stepUp = await assertBankAccountStepUp(
      params.context,
      'Delete',
      `Deleted ${existing.bankName} (${existing.accountNumber.slice(-4)})`,
      params.ipAddress,
      tx,
    );
    if (!stepUp.ok)
      return { kind: 'step-up' as const, response: stepUp.response };
    const [deleted] = await tx
      .delete(bankAccounts)
      .where(eq(bankAccounts.id, params.id))
      .returning();
    await recordAuditLog(
      {
        actorId: params.context.user.id,
        actorRole: params.context.role,
        entity: 'bank_account',
        entityId: params.id,
        action: 'bank_account_deleted',
        reason: 'Removed receiving bank account',
        changes: {
          bankName: existing.bankName,
          accountName: existing.accountName,
          accountNumber: `******${existing.accountNumber.slice(-4)}`,
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
      tx,
    );
    return { kind: 'deleted' as const, account: deleted };
  });
}
