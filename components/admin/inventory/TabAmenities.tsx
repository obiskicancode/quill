'use client';

import Link from 'next/link';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ExternalLink, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useController, useForm } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/toast';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { SUCCESS_MESSAGES } from '@/constants/success-messages';
import {
  useAmenities,
  useUpdateRoomTypeAmenities,
} from '@/hooks/services/admin/use-inventory';
import { useUrlQuery } from '@/hooks/use-url-query';
import { UpdateRoomTypeAmenitiesSchema } from '@/schemas/inventory.schema';
import type { UpdateRoomTypeAmenities } from '@/types/inventory.types';

interface TabAmenitiesProps {
  roomTypeId: string;
  assignedAmenityIds: string[];
  onRefresh: () => Promise<void>;
}

/** Room-type amenity selection, saved as one atomic replacement. */
export function TabAmenities({
  roomTypeId,
  assignedAmenityIds,
  onRefresh,
}: TabAmenitiesProps) {
  const amenitiesQuery = useAmenities();
  const updateAmenities = useUpdateRoomTypeAmenities(roomTypeId);
  const allAmenities = amenitiesQuery.data ?? [];
  const form = useForm<UpdateRoomTypeAmenities>({
    resolver: zodResolver(UpdateRoomTypeAmenitiesSchema),
    defaultValues: { amenityIds: assignedAmenityIds },
  });
  const { field } = useController({
    control: form.control,
    name: 'amenityIds',
  });
  const isDirty = form.formState.isDirty;
  useEffect(() => {
    if (!isDirty) form.reset({ amenityIds: assignedAmenityIds });
  }, [assignedAmenityIds, form, isDirty]);
  const { params, updateQuery } = useUrlQuery();
  const search = params.get('amenitySearch') ?? '';
  const setSearch = (value: string) =>
    updateQuery({ amenitySearch: value || null }, { history: 'replace' });
  const [saveError, setSaveError] = useState<string | null>(null);
  const saving = form.formState.isSubmitting || updateAmenities.isPending;
  const loading = amenitiesQuery.isLoading;
  const errorMessage =
    saveError ??
    (amenitiesQuery.error
      ? ERROR_MESSAGES.FAILED_TO_LOAD_AMENITIES_CATALOG
      : null);

  const selectedIds = new Set(field.value);

  const filtered = allAmenities.filter(
    (a) =>
      a.label.toLowerCase().includes(search.toLowerCase()) ||
      a.key.toLowerCase().includes(search.toLowerCase()),
  );

  function toggleAmenity(id: string) {
    const next = new Set(field.value);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    field.onChange(Array.from(next));
  }
  function handleSelectAll() {
    field.onChange(
      Array.from(
        new Set([...field.value, ...filtered.map((amenity) => amenity.id)]),
      ),
    );
  }
  function handleClearAll() {
    field.onChange([]);
  }

  async function submitAmenities(values: UpdateRoomTypeAmenities) {
    if (updateAmenities.isPending) return;
    setSaveError(null);

    try {
      await updateAmenities.mutateAsync(values.amenityIds);
      toast.add({ title: SUCCESS_MESSAGES.AMENITIES_UPDATED, type: 'success' });
      await onRefresh();
      form.reset(values);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : ERROR_MESSAGES.FAILED_TO_SAVE_AMENITIES,
      );
    }
  }

  const handleSave = form.handleSubmit(submitAmenities);

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <Spinner className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSave} className="space-y-6">
      <fieldset className="contents" disabled={saving}>
        {errorMessage && (
          <Alert
            variant="destructive"
            size="panel"
            className="items-center gap-3"
          >
            <AlertCircle className="size-5 shrink-0" />
            <p className="col-start-2">{errorMessage}</p>
          </Alert>
        )}

        <div className="flex flex-col flex-wrap gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-h3 font-semibold text-foreground">
              Room Amenities Checklist
            </h2>
            <p className="text-small text-muted-foreground">
              Select the amenities and facilities included in this room type.
            </p>
          </div>

          <Link
            href="/admin/amenities"
            className="flex items-center gap-1 text-caption text-brand-ink hover:underline"
          >
            Manage Amenities Catalogue <ExternalLink className="size-3" />
          </Link>
        </div>

        <div className="flex flex-col flex-wrap gap-3 rounded-card border border-line bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search amenities (e.g. Wi-Fi, Balcony, Minibar)..."
              className="pl-9"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleSelectAll}
            >
              Select Filtered
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleClearAll}
            >
              Clear All
            </Button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-card border border-line bg-paper p-8 text-center text-muted-foreground">
            No matching amenities found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((a) => {
              const isChecked = selectedIds.has(a.id);
              return (
                <Label
                  key={a.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-card border p-3 transition-colors ${
                    isChecked
                      ? 'border-primary bg-primary/5'
                      : 'border-line bg-card hover:bg-paper/40'
                  }`}
                >
                  <Checkbox
                    ref={field.ref}
                    onBlur={field.onBlur}
                    aria-invalid={Boolean(form.formState.errors.amenityIds)}
                    aria-describedby={
                      form.formState.errors.amenityIds
                        ? 'amenity-selection-error'
                        : undefined
                    }
                    checked={isChecked}
                    onCheckedChange={() => toggleAmenity(a.id)}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-foreground">
                        {a.label}
                      </span>
                      {a.icon && (
                        <span className="rounded-sm bg-paper px-1.5 py-0.5 text-caption text-muted-foreground">
                          {a.icon}
                        </span>
                      )}
                    </div>
                    {a.description && (
                      <p className="mt-0.5 line-clamp-2 text-caption text-muted-foreground">
                        {a.description}
                      </p>
                    )}
                  </div>
                </Label>
              );
            })}
          </div>
        )}

        {form.formState.errors.amenityIds && (
          <p
            id="amenity-selection-error"
            role="alert"
            className="text-destructive"
          >
            {form.formState.errors.amenityIds.message}
          </p>
        )}
        <div className="flex items-center justify-between border-t border-line pt-4">
          <p className="text-small text-muted-foreground">
            {selectedIds.size} of {allAmenities.length} amenities selected
          </p>
          <Button type="submit" disabled={saving} className="min-w-32">
            {saving ? 'Saving...' : 'Save Amenities'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
