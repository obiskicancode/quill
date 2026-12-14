'use client';

import { zodResolver } from '@hookform/resolvers/zod';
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
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { ServiceError } from '@/app/api/services/base.service';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import {
  Dialog,
  DialogBody,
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
import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import type { BankAccount } from '@/db/types';
import {
  useDeleteBankAccount,
  useReorderBankAccounts,
  useSaveBankAccount,
  useUpdateBankAccount,
  useVerifySettingsStepUp,
} from '@/hooks/services/admin/use-settings';
import {
  BankAccountInputSchema,
  StepUpVerifySchema,
} from '@/schemas/settings-admin.schema';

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
  const verifySettingsStepUpMutation = useVerifySettingsStepUp();
  const saveBankAccountMutation = useSaveBankAccount();
  const deleteBankAccountMutation = useDeleteBankAccount();
  const updateBankAccountMutation = useUpdateBankAccount();
  const reorderBankAccountsMutation = useReorderBankAccounts();

  const confirm = useConfirm();
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const form = useForm<
    z.input<typeof BankAccountInputSchema>,
    unknown,
    z.output<typeof BankAccountInputSchema>
  >({
    resolver: zodResolver(BankAccountInputSchema),
    defaultValues: {
      bankName: '',
      accountName: '',
      accountNumber: '',
      instructions: '',
      currency: 'NGN',
      isActive: true,
      sortOrder: 0,
    },
  });
  const [editingId, setEditingId] = useState<string | undefined>();
  const editingAccount = {
    ...useWatch({ control: form.control }),
    id: editingId,
  };
  function setEditingAccount(value: Partial<BankAccount> | null) {
    setEditingId(value?.id);
    form.reset({
      ...{
        bankName: '',
        accountName: '',
        accountNumber: '',
        instructions: '',
        currency: 'NGN',
        isActive: true,
        sortOrder: 0,
      },
      ...value,
    });
  }
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    (() => Promise<void>) | null
  >(null);
  const passwordForm = useForm<z.input<typeof StepUpVerifySchema>>({
    resolver: zodResolver(StepUpVerifySchema),
    defaultValues: { password: '' },
  });
  const isVerifyingPassword =
    passwordForm.formState.isSubmitting ||
    verifySettingsStepUpMutation.isPending;
  const isSubmitting =
    form.formState.isSubmitting || saveBankAccountMutation.isPending;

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
    passwordForm.reset();
    setStepUpOpen(true);
  }

  async function submitStepUp({
    password,
  }: z.output<typeof StepUpVerifySchema>) {
    try {
      await verifySettingsStepUpMutation.mutateAsync([password]);

      passwordForm.reset();
      setStepUpOpen(false);
      const action = pendingAction;
      setPendingAction(null);
      if (action) await action();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.NETWORK_ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.COULD_NOT_VERIFY_STEP_UP_AUTHENTICATION,
        type: 'error',
      });
    }
  }

  const handleVerifyStepUp = passwordForm.handleSubmit(submitStepUp);

  async function submitEditor(values: z.output<typeof BankAccountInputSchema>) {
    if (saveBankAccountMutation.isPending) return;
    try {
      const isNew = !editingAccount.id;

      await saveBankAccountMutation.mutateAsync([editingId, values]);

      toast.add({
        title: isNew ? 'Bank account added' : 'Bank account updated',
        type: 'success',
      });
      setIsDialogOpen(false);
      setEditingAccount(null);
      await onRefresh();
    } catch (error) {
      if (
        error instanceof ServiceError &&
        error.body?.code === ERROR_CODES.STEP_UP_REQUIRED
      ) {
        requireStepUp(() => submitEditor(values));
        return;
      }
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_SAVE_ACCOUNT,
        type: 'error',
      });
    }
  }

  const handleSaveAccount = form.handleSubmit(submitEditor);

  async function handleDeleteAccount(id: string) {
    if (deleteBankAccountMutation.isPending) return;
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
      await deleteBankAccountMutation.mutateAsync([id]);

      toast.add({ title: 'Bank account removed', type: 'success' });
      await onRefresh();
    } catch (error) {
      if (
        error instanceof ServiceError &&
        error.body?.code === ERROR_CODES.STEP_UP_REQUIRED
      ) {
        requireStepUp(() => handleDeleteAccount(id));
        return;
      }
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_DELETE_ACCOUNT,
        type: 'error',
      });
    }
  }

  async function handleToggleActive(account: BankAccount, nextActive: boolean) {
    if (updateBankAccountMutation.isPending) return;
    try {
      await updateBankAccountMutation.mutateAsync([
        account.id,
        { isActive: nextActive },
      ]);

      await onRefresh();
    } catch (error) {
      if (
        error instanceof ServiceError &&
        error.body?.code === ERROR_CODES.STEP_UP_REQUIRED
      ) {
        requireStepUp(() => handleToggleActive(account, nextActive));
        return;
      }
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_TOGGLE_ACCOUNT_STATUS,
        type: 'error',
      });
    }
  }

  async function handleReorder(index: number, direction: 'up' | 'down') {
    if (reorderBankAccountsMutation.isPending) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= accounts.length) return;

    const newAccounts = [...accounts];
    const [moved] = newAccounts.splice(index, 1);
    newAccounts.splice(targetIndex, 0, moved);

    const ids = newAccounts.map((a) => a.id);
    try {
      await reorderBankAccountsMutation.mutateAsync([ids]);
      await onRefresh();
    } catch (error) {
      toast.add({
        title: ERROR_MESSAGES.ERROR,
        description:
          error instanceof ServiceError
            ? error.message
            : ERROR_MESSAGES.FAILED_TO_REORDER_ACCOUNTS,
        type: 'error',
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-body font-semibold">
            Bank accounts for transfers
          </h3>
          <p className="text-small text-muted-foreground">
            These details appear at checkout for bank transfers.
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
              className={`flex flex-col flex-wrap gap-3 rounded-card border border-line p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between ${
                !acc.isActive ? 'bg-muted-foreground/5 opacity-75' : 'bg-card'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-1 grid size-10 shrink-0 place-items-center rounded-control bg-primary/10 text-brand-ink">
                  <Building className="size-5" aria-hidden />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-body font-semibold">
                      {acc.bankName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-caption font-semibold ${
                        acc.isActive
                          ? 'bg-primary/10 text-brand-ink'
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
                    <Button
                      variant="ghost"
                      size="icon-sm"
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
                    </Button>
                  </div>
                </div>
              </div>

              {!readOnly && (
                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <div className="mr-2 flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleReorder(index, 'up')}
                      className="inline-flex size-8 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                      aria-label="Move bank account up"
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      disabled={index === accounts.length - 1}
                      onClick={() => handleReorder(index, 'down')}
                      className="inline-flex size-8 items-center justify-center rounded-control border border-line text-muted-foreground hover:bg-ink/5 disabled:opacity-30"
                      aria-label="Move bank account down"
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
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

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>
              {editingAccount?.id ? 'Edit bank account' : 'Add bank account'}
            </DialogTitle>
            <DialogDescription>
              Changes require password confirmation.
            </DialogDescription>
          </DialogHeader>

          <DialogBody
            className="space-y-4"
            render={
              <form
                id="BankAccountsManager-form"
                noValidate
                onSubmit={handleSaveAccount}
              />
            }
          >
            <fieldset disabled={isSubmitting} className="contents">
              <div>
                <Label htmlFor="bankName">Bank Name *</Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('bankName', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('bankName', form.formState).error
                        ? 'bankName-validation-error'
                        : undefined
                    }
                    id="bankName"
                    {...form.register('bankName')}
                    placeholder="e.g. Zenith Bank PLC"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('bankName', form.formState).error && (
                    <p
                      id="bankName-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('bankName', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="accountName">Account Name *</Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('accountName', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('accountName', form.formState).error
                        ? 'accountName-validation-error'
                        : undefined
                    }
                    id="accountName"
                    {...form.register('accountName')}
                    placeholder="e.g. Quill Apartments Ltd"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('accountName', form.formState).error && (
                    <p
                      id="accountName-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('accountName', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="accountNumber">
                  Account Number (10 Digits) *
                </Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('accountNumber', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('accountNumber', form.formState).error
                        ? 'accountNumber-validation-error'
                        : undefined
                    }
                    id="accountNumber"
                    {...form.register('accountNumber')}
                    placeholder="1012345678"
                    maxLength={10}
                    className="mt-1 min-h-11 font-mono"
                  />
                  {form.getFieldState('accountNumber', form.formState)
                    .error && (
                    <p
                      id="accountNumber-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('accountNumber', form.formState)
                          .error?.message
                      }
                    </p>
                  )}
                </>
              </div>

              <div>
                <Label htmlFor="instructions">
                  Payment Instructions (Optional)
                </Label>
                <>
                  <Input
                    aria-invalid={Boolean(
                      form.getFieldState('instructions', form.formState).error,
                    )}
                    aria-describedby={
                      form.getFieldState('instructions', form.formState).error
                        ? 'instructions-validation-error'
                        : undefined
                    }
                    id="instructions"
                    {...form.register('instructions')}
                    placeholder="e.g. Use booking reference as transaction narration"
                    className="mt-1 min-h-11"
                  />
                  {form.getFieldState('instructions', form.formState).error && (
                    <p
                      id="instructions-validation-error"
                      role="alert"
                      className="text-caption text-destructive"
                    >
                      {
                        form.getFieldState('instructions', form.formState).error
                          ?.message
                      }
                    </p>
                  )}
                </>
              </div>
            </fieldset>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="BankAccountsManager-form"
              loading={isSubmitting}
            >
              Save Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={stepUpOpen} onOpenChange={setStepUpOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <div className="mb-2 grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
              <Lock className="size-5" />
            </div>
            <DialogTitle>Confirm bank account change</DialogTitle>
            <DialogDescription>
              Enter your admin password to continue.
            </DialogDescription>
          </DialogHeader>

          <DialogBody
            className="space-y-4"
            render={
              <form
                id="bank-step-up-form"
                noValidate
                onSubmit={handleVerifyStepUp}
              />
            }
          >
            <fieldset disabled={isVerifyingPassword} className="contents">
              <Label htmlFor="stepUpPassword">Admin password</Label>
              <>
                <Input
                  aria-invalid={Boolean(
                    passwordForm.getFieldState(
                      'password',
                      passwordForm.formState,
                    ).error,
                  )}
                  aria-describedby={
                    passwordForm.getFieldState(
                      'password',
                      passwordForm.formState,
                    ).error
                      ? 'stepUpPassword-validation-error'
                      : undefined
                  }
                  id="stepUpPassword"
                  type="password"
                  {...passwordForm.register('password')}
                  placeholder="••••••••••••"
                  className="mt-1 min-h-11"
                />
                {passwordForm.getFieldState('password', passwordForm.formState)
                  .error && (
                  <p
                    id="stepUpPassword-validation-error"
                    role="alert"
                    className="text-caption text-destructive"
                  >
                    {
                      passwordForm.getFieldState(
                        'password',
                        passwordForm.formState,
                      ).error?.message
                    }
                  </p>
                )}
              </>
            </fieldset>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setStepUpOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="bank-step-up-form"
              loading={isVerifyingPassword}
            >
              Verify & Proceed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
