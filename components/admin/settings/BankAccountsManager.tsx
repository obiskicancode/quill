'use client';

import {
  ArrowDown,
  ArrowUp,
  Building,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

import { apiClient } from '@/app/api/axiosInstance';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import type { BankAccount } from '@/db/types';

interface BankAccountsManagerProps {
  accounts: BankAccount[];
  readOnly?: boolean;
  onRefresh: () => Promise<void>;
}

export function BankAccountsManager({
  accounts,
  readOnly = false,
  onRefresh,
}: BankAccountsManagerProps) {
  const confirm = useConfirm();
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [editingAccount, setEditingAccount] =
    useState<Partial<BankAccount> | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    (() => Promise<void>) | null
  >(null);
  const [password, setPassword] = useState('');
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function maskNumber(num: string, revealed: boolean) {
    if (revealed) return num;
    if (num.length >= 4) return `•••• •••• ${num.slice(-4)}`;
    return '•••• ••••';
  }

  function requireStepUp(action: () => Promise<void>) {
    setPendingAction(() => action);
    setPassword('');
    setStepUpOpen(true);
  }

  async function handleVerifyStepUp() {
    if (!password) {
      toast.add({
        title: 'Password required',
        description: 'Please enter your password to proceed.',
        type: 'error',
      });
      return;
    }

    setIsVerifyingPassword(true);
    try {
      const res = await apiClient(
        '/api/admin/auth/step-up'.replace(/^\/api(?=\/)/, ''),
        {
          method: 'POST',
          data: { password },
          validateStatus: () => true,
        },
      );

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        toast.add({
          title: 'Verification failed',
          description: data.message || 'Incorrect password.',
          type: 'error',
        });
        return;
      }

      setStepUpOpen(false);
      if (pendingAction) {
        await pendingAction();
        setPendingAction(null);
      }
    } catch {
      toast.add({
        title: 'Network error',
        description: 'Could not verify step-up authentication.',
        type: 'error',
      });
    } finally {
      setIsVerifyingPassword(false);
    }
  }

  async function handleSaveAccount() {
    if (
      !editingAccount?.bankName ||
      !editingAccount?.accountName ||
      !editingAccount?.accountNumber
    ) {
      toast.add({
        title: 'Missing fields',
        description: 'Please complete all required bank fields.',
        type: 'error',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const isNew = !editingAccount.id;
      const url = isNew
        ? '/api/admin/bank-accounts'
        : `/api/admin/bank-accounts/${editingAccount.id}`;
      const method = isNew ? 'POST' : 'PATCH';

      const res = await apiClient(url.replace(/^\/api(?=\/)/, ''), {
        method: method,
        data: editingAccount,
        validateStatus: () => true,
      });

      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        if (data.data?.code === 'STEP_UP_REQUIRED') {
          requireStepUp(handleSaveAccount);
          return;
        }
        toast.add({
          title: 'Save failed',
          description: data.message || 'Could not save bank account.',
          type: 'error',
        });
        return;
      }

      toast.add({
        title: isNew ? 'Bank account added' : 'Bank account updated',
        type: 'success',
      });
      setIsDialogOpen(false);
      setEditingAccount(null);
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to save account.',
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteAccount(id: string) {
    if (
      !(await confirm({
        title: 'Remove bank account?',
        description: 'Are you sure you want to remove this bank account?',
        confirmLabel: 'Remove account',
        tone: 'danger',
      }))
    )
      return;

    try {
      const res = await apiClient(
        `/api/admin/bank-accounts/${id}`.replace(/^\/api(?=\/)/, ''),
        {
          method: 'DELETE',
          validateStatus: () => true,
        },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        if (data.data?.code === 'STEP_UP_REQUIRED') {
          requireStepUp(() => handleDeleteAccount(id));
          return;
        }
        toast.add({
          title: 'Delete blocked',
          description: data.message || 'Could not delete bank account.',
          type: 'error',
        });
        return;
      }

      toast.add({ title: 'Bank account removed', type: 'success' });
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to delete account.',
        type: 'error',
      });
    }
  }

  async function handleToggleActive(account: BankAccount, nextActive: boolean) {
    try {
      const res = await apiClient(
        `/api/admin/bank-accounts/${account.id}`.replace(/^\/api(?=\/)/, ''),
        {
          method: 'PATCH',
          data: { isActive: nextActive },
          validateStatus: () => true,
        },
      );
      const data = res.data;
      if (res.status < 200 || res.status >= 300) {
        if (data.data?.code === 'STEP_UP_REQUIRED') {
          requireStepUp(() => handleToggleActive(account, nextActive));
          return;
        }
        toast.add({
          title: 'Update failed',
          description: data.message,
          type: 'error',
        });
        return;
      }
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to toggle account status.',
        type: 'error',
      });
    }
  }

  async function handleReorder(index: number, direction: 'up' | 'down') {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= accounts.length) return;

    const newAccounts = [...accounts];
    const [moved] = newAccounts.splice(index, 1);
    newAccounts.splice(targetIndex, 0, moved);

    const ids = newAccounts.map((a) => a.id);
    try {
      await apiClient(
        '/api/admin/bank-accounts/reorder'.replace(/^\/api(?=\/)/, ''),
        {
          method: 'POST',
          data: { ids },
        },
      );
      await onRefresh();
    } catch {
      toast.add({
        title: 'Error',
        description: 'Failed to reorder accounts.',
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-base font-semibold">
            Receiving Bank Accounts
          </h3>
          <p className="text-small text-muted-foreground">
            Guests paying via bank transfer are given these details on checkout.
          </p>
        </div>

        {!readOnly && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingAccount({
                bankName: '',
                accountName: '',
                accountNumber: '',
                currency: 'NGN',
                isActive: true,
              });
              setIsDialogOpen(true);
            }}
            className="min-h-11"
          >
            <Plus className="mr-1.5 size-4" aria-hidden /> Add account
          </Button>
        )}
      </div>

      <div className="space-y-3">
        {accounts.map((acc, index) => {
          const isRevealed = Boolean(revealedIds[acc.id]);

          return (
            <Card
              key={acc.id}
              className={`flex flex-col gap-3 rounded-card border border-line p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
                !acc.isActive ? 'bg-muted-foreground/5 opacity-75' : 'bg-card'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-1 grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-primary">
                  <Building className="size-5" aria-hidden />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-semibold">
                      {acc.bankName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        acc.isActive
                          ? 'bg-primary/10 text-primary'
                          : 'bg-ink/10 text-muted-foreground'
                      }`}
                    >
                      {acc.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-small text-muted-foreground">
                    {acc.accountName}
                  </p>
                  <div className="mt-1 flex items-center gap-2 font-mono text-small">
                    <span>{maskNumber(acc.accountNumber, isRevealed)}</span>
                    <button
                      type="button"
                      onClick={() => toggleReveal(acc.id)}
                      className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-control text-muted-foreground hover:text-ink"
                      aria-label={
                        isRevealed
                          ? 'Hide account number'
                          : 'Reveal full account number'
                      }
                    >
                      {isRevealed ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {!readOnly && (
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <div className="mr-2 flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleReorder(index, 'up')}
                      className="inline-flex size-8 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                      aria-label="Move bank account up"
                    >
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === accounts.length - 1}
                      onClick={() => handleReorder(index, 'down')}
                      className="inline-flex size-8 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                      aria-label="Move bank account down"
                    >
                      <ArrowDown className="size-3.5" />
                    </button>
                  </div>

                  <Switch
                    checked={acc.isActive}
                    onCheckedChange={(checked) =>
                      handleToggleActive(acc, checked)
                    }
                    aria-label={`Toggle ${acc.bankName} account active`}
                  />

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingAccount(acc);
                      setIsDialogOpen(true);
                    }}
                    className="min-h-11"
                  >
                    Edit
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteAccount(acc.id)}
                    className="min-h-11 text-destructive hover:bg-destructive/10"
                    aria-label={`Delete ${acc.bankName} account`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              )}
            </Card>
          );
        })}

        {accounts.length === 0 && (
          <p className="rounded-card border border-dashed border-line py-8 text-center text-small text-muted-foreground">
            No bank accounts configured yet.
          </p>
        )}
      </div>

      {/* Edit / Create Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingAccount?.id ? 'Edit Bank Account' : 'Add Bank Account'}
            </DialogTitle>
            <DialogDescription>
              Changes to receiving accounts will be logged and require security
              confirmation.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="bankName">Bank Name *</Label>
              <Input
                id="bankName"
                value={editingAccount?.bankName || ''}
                onChange={(e) =>
                  setEditingAccount((prev) => ({
                    ...prev,
                    bankName: e.target.value,
                  }))
                }
                placeholder="e.g. Zenith Bank PLC"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="accountName">Account Name *</Label>
              <Input
                id="accountName"
                value={editingAccount?.accountName || ''}
                onChange={(e) =>
                  setEditingAccount((prev) => ({
                    ...prev,
                    accountName: e.target.value,
                  }))
                }
                placeholder="e.g. Dela Luxury Suites Ltd"
                className="mt-1 min-h-11"
              />
            </div>

            <div>
              <Label htmlFor="accountNumber">
                Account Number (10 Digits) *
              </Label>
              <Input
                id="accountNumber"
                value={editingAccount?.accountNumber || ''}
                onChange={(e) =>
                  setEditingAccount((prev) => ({
                    ...prev,
                    accountNumber: e.target.value
                      .replace(/\D/g, '')
                      .slice(0, 10),
                  }))
                }
                placeholder="1012345678"
                maxLength={10}
                className="mt-1 min-h-11 font-mono"
              />
            </div>

            <div>
              <Label htmlFor="instructions">
                Payment Instructions (Optional)
              </Label>
              <Input
                id="instructions"
                value={editingAccount?.instructions || ''}
                onChange={(e) =>
                  setEditingAccount((prev) => ({
                    ...prev,
                    instructions: e.target.value,
                  }))
                }
                placeholder="e.g. Use booking reference as transaction narration"
                className="mt-1 min-h-11"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={isSubmitting}
              onClick={handleSaveAccount}
            >
              Save Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Step-Up Password Modal */}
      <Dialog open={stepUpOpen} onOpenChange={setStepUpOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-2 grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
              <Lock className="size-5" />
            </div>
            <DialogTitle>Confirm Password (Step-Up Security)</DialogTitle>
            <DialogDescription>
              Modifying hotel bank accounts is a sensitive financial action.
              Re-enter your admin password to authenticate.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <Label htmlFor="stepUpPassword">Admin Password</Label>
            <Input
              id="stepUpPassword"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="mt-1 min-h-11"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleVerifyStepUp();
              }}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setStepUpOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={isVerifyingPassword}
              onClick={handleVerifyStepUp}
            >
              Verify & Proceed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
