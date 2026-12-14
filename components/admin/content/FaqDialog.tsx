/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { RichText } from '@/components/content/RichText';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { useSaveFaq } from '@/hooks/services/admin/use-content';
import { parseMarkdownToRichBlocks } from '@/lib/content/markdown-sanitizer';
import { FaqSchema } from '@/schemas/content-admin.schema';
import type { FaqAdminItem } from '@/types/content-admin.types';

interface FaqDialogProps {
  faq: FaqAdminItem | null;
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
}

export function FaqDialog({
  faq,
  isOpen,
  onClose,
  categories,
}: FaqDialogProps) {
  const saveFaqMutation = useSaveFaq();

  const isEditing = Boolean(faq);

  const {
    register,
    control,
    reset,
    setValue,
    handleSubmit: submitForm,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof FaqSchema>, unknown, z.output<typeof FaqSchema>>({
    resolver: zodResolver(FaqSchema),
    defaultValues: {
      question: '',
      answer: '',
      category: 'General',
      isActive: true,
    },
  });
  const answer = useWatch({ control, name: 'answer' }) ?? '';
  const isActive = useWatch({ control, name: 'isActive' }) ?? true;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      return;
    }

    reset({
      sortOrder: faq?.sortOrder ?? 0,
      question: faq?.question ?? '',
      answer: faq?.answer ?? '',
      category: faq?.category ?? 'General',
      isActive: faq?.isActive ?? true,
    });
  }, [isOpen, faq, reset]);

  if (!isOpen) return null;

  async function handleSubmit(payload: z.output<typeof FaqSchema>) {
    setError(null);
    try {
      await saveFaqMutation.mutateAsync([faq?.id, payload]);

      toast.add({
        title: 'Saved',
        description: isEditing ? 'FAQ updated.' : 'FAQ created.',
        type: 'success',
      });

      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : ERROR_MESSAGES.ERROR_SAVING_FAQ,
      );
    }
  }

  const parsedAnswerBlocks = parseMarkdownToRichBlocks(answer);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent size="2xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit FAQ' : 'Add Frequently Asked Question'}
          </DialogTitle>
        </DialogHeader>

        <DialogBody
          render={
            <form
              id="faq-form"
              noValidate
              onSubmit={submitForm(handleSubmit)}
            />
          }
        >
          <fieldset
            disabled={isSubmitting}
            className="m-0 grid min-w-0 gap-4 border-0 p-0"
          >
            {error && (
              <Alert variant="destructive" size="sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </Alert>
            )}

            <div>
              <Label htmlFor="faq-question">Question *</Label>
              <Input
                id="faq-question"
                aria-invalid={Boolean(errors.question)}
                aria-describedby={
                  errors.question ? 'faq-question-error' : undefined
                }
                {...register('question')}
                placeholder="e.g. What are your check-in and check-out times?"
                required
                className="mt-1 min-h-10 text-caption"
              />
              {errors.question && (
                <p
                  id="faq-question-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.question.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="faq-category">Category</Label>
              <Input
                id="faq-category"
                aria-invalid={Boolean(errors.category)}
                aria-describedby={
                  errors.category ? 'faq-category-error' : undefined
                }
                list="faq-categories-datalist"
                {...register('category')}
                placeholder="e.g. Check-in & Arrival, Payments, Amenities"
                className="mt-1 h-10 w-full rounded-md border border-line bg-card px-3 text-caption"
              />
              <datalist id="faq-categories-datalist">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
              {errors.category && (
                <p
                  id="faq-category-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.category.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="faq-answer">
                Answer (Supports Markdown formatting) *
              </Label>
              <Textarea
                id="faq-answer"
                aria-invalid={Boolean(errors.answer)}
                aria-describedby={
                  errors.answer ? 'faq-answer-error' : undefined
                }
                {...register('answer')}
                placeholder="Provide a clear, helpful answer..."
                rows={4}
                required
                className="mt-1 w-full rounded-md border border-line bg-card p-2.5 font-mono text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {errors.answer && (
                <p
                  id="faq-answer-error"
                  role="alert"
                  className="text-caption text-destructive"
                >
                  {errors.answer.message}
                </p>
              )}
            </div>

            {answer && (
              <div className="rounded-lg border border-line bg-muted/50 p-3">
                <p className="mb-1 text-caption font-semibold tracking-wider text-muted-foreground uppercase">
                  Preview (Sanitized)
                </p>
                <div className="prose prose-xs max-w-none text-caption">
                  <RichText blocks={parsedAnswerBlocks} />
                </div>
              </div>
            )}

            <div className="flex items-start justify-between gap-4 rounded-lg border border-line p-3 sm:items-center">
              <div>
                <p className="text-caption font-semibold text-ink">
                  Publish on Contact Page
                </p>
                <p className="text-caption text-muted-foreground">
                  Active FAQs appear in the accordion on the public Contact
                  page.
                </p>
              </div>
              <Switch
                aria-label="Publish on contact page"
                className="shrink-0"
                checked={isActive}
                onCheckedChange={(value) =>
                  setValue('isActive', value, { shouldDirty: true })
                }
              />
            </div>
          </fieldset>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="faq-form"
            size="sm"
            disabled={isSubmitting}
            className="min-h-9 bg-primary px-4 text-caption font-semibold text-primary-foreground hover:bg-brand-hover"
          >
            {isSubmitting
              ? 'Saving...'
              : isEditing
                ? 'Save Changes'
                : 'Create FAQ'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
