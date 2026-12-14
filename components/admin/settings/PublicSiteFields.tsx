'use client';

import {
  useFieldArray,
  type FieldError,
  type UseFormReturn,
} from 'react-hook-form';

import { ReorderButtons } from '@/components/admin/ReorderButtons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { MAX_MENU_LINKS, TRUST_BADGES } from '@/constants/site-navigation';
import { nullableNumberInputValue } from '@/lib/forms/number-input';
import type {
  GeneralSettingsFormInput,
  GeneralSettingsFormOutput,
} from '@/types/settings-admin.types';

type Form = UseFormReturn<
  GeneralSettingsFormInput,
  unknown,
  GeneralSettingsFormOutput
>;

function MenuFields({
  form,
  name,
  title,
}: {
  form: Form;
  name: 'nav' | 'policies';
  title: string;
}) {
  const path = `settings.publicSite.${name}` as const;
  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: path,
  });
  const errors = form.formState.errors.settings?.publicSite?.[name];
  const message =
    errors?.root?.message ?? (errors as FieldError | undefined)?.message;

  return (
    <fieldset className="space-y-3">
      <legend className="text-body font-semibold">{title}</legend>
      {message && (
        <p role="alert" className="text-small text-destructive">
          {message}
        </p>
      )}
      {fields.map((field, index) => {
        const id = `${name}-${field.id}`;
        return (
          <div
            key={field.id}
            className="grid items-end gap-3 rounded-control border border-line p-3 sm:grid-cols-2 xl:grid-cols-[1fr_2fr_auto]"
          >
            <Field
              id={`${id}-label`}
              label={`Link ${index + 1} label`}
              error={errors?.[index]?.label?.message}
            >
              {(a11y) => (
                <Input
                  {...a11y}
                  {...form.register(`${path}.${index}.label`)}
                  maxLength={40}
                />
              )}
            </Field>
            <Field
              id={`${id}-href`}
              label="Destination"
              error={errors?.[index]?.href?.message}
            >
              {(a11y) => (
                <Input
                  {...a11y}
                  {...form.register(`${path}.${index}.href`)}
                  placeholder="/rooms"
                />
              )}
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <ReorderButtons
                label={`${title.toLowerCase()} link ${index + 1}`}
                index={index}
                count={fields.length}
                onMove={(direction) =>
                  move(index, index + (direction === 'up' ? -1 : 1))
                }
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove ${title.toLowerCase()} link ${index + 1}`}
                onClick={() => remove(index)}
              >
                Remove
              </Button>
            </div>
          </div>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={fields.length >= MAX_MENU_LINKS}
        onClick={() => append({ label: '', href: '' })}
      >
        Add link
      </Button>
    </fieldset>
  );
}

export function PublicSiteFields({ form }: { form: Form }) {
  const errors = form.formState.errors.settings?.publicSite;

  return (
    <>
      <Card className="space-y-5 rounded-card border-line bg-card p-5">
        <h2 className="font-display text-body font-semibold">
          Website navigation
        </h2>
        <Field
          id="default-booking-link"
          label="Default booking link"
          error={errors?.bookingHref?.message}
        >
          {(a11y) => (
            <Input
              {...a11y}
              {...form.register('settings.publicSite.bookingHref')}
              placeholder="/checkout"
            />
          )}
        </Field>
        <MenuFields form={form} name="nav" title="Main menu" />
        <MenuFields form={form} name="policies" title="Footer policy links" />
      </Card>

      <Card className="space-y-5 rounded-card border-line bg-card p-5">
        <h2 className="font-display text-body font-semibold">
          Homepage trust badges
        </h2>
        <p className="text-small text-muted-foreground">
          Enabled badges appear below the availability search.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {TRUST_BADGES.map((badge, index) => {
            const path = `settings.publicSite.trust.${index}` as const;
            return (
              <div
                key={badge.id}
                className="space-y-2 rounded-control border border-line p-3"
              >
                <input type="hidden" {...form.register(`${path}.id`)} />
                <label className="flex items-center gap-2 text-small font-medium">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    {...form.register(`${path}.enabled`)}
                  />
                  {badge.label}
                </label>
                <Field
                  id={`badge-${badge.id}`}
                  label={`${badge.label} badge label`}
                  error={errors?.trust?.[index]?.label?.message}
                >
                  {(a11y) => (
                    <Input
                      {...a11y}
                      {...form.register(`${path}.label`)}
                      maxLength={80}
                    />
                  )}
                </Field>
              </div>
            );
          })}
          <Field
            id="review-rating"
            label="Google rating"
            error={errors?.reviews?.rating?.message}
          >
            {(a11y) => (
              <Input
                {...a11y}
                type="number"
                min={1}
                max={5}
                step="0.1"
                {...form.register('settings.publicSite.reviews.rating', {
                  setValueAs: nullableNumberInputValue,
                })}
              />
            )}
          </Field>
          <Field
            id="review-count"
            label="Google review count"
            error={errors?.reviews?.count?.message}
          >
            {(a11y) => (
              <Input
                {...a11y}
                type="number"
                min={1}
                step={1}
                {...form.register('settings.publicSite.reviews.count', {
                  setValueAs: nullableNumberInputValue,
                })}
              />
            )}
          </Field>
        </div>
      </Card>
    </>
  );
}
