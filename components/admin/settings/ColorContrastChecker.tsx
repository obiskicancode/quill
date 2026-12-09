'use client';

import { AlertCircle, CheckCircle } from 'lucide-react';
import {
  useId,
  type CSSProperties,
  type FocusEventHandler,
  type Ref,
} from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  evaluateColorContrast,
  getContrastRatio,
} from '@/lib/settings/contrast';

interface ColorContrastCheckerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  helperText?: string;
  inputRef?: Ref<HTMLInputElement>;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  error?: string;
}

export function ColorContrastChecker({
  label,
  value,
  onChange,
  helperText,
  inputRef,
  onBlur,
  error,
}: ColorContrastCheckerProps) {
  const inputId = useId();
  const contrast = evaluateColorContrast(value || '#000000');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor={inputId} className="font-semibold">
          {label}
        </Label>
        <span className="font-mono text-caption text-muted-foreground uppercase">
          {value}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative size-11 shrink-0 overflow-hidden rounded-control border border-line shadow-xs">
          <input
            type="color"
            id={`${inputId}-picker`}
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`${label} visual color picker`}
            className="absolute -inset-2 size-16 cursor-pointer border-0 p-0"
          />
        </div>

        <Input
          ref={inputRef}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter a hex color"
          maxLength={7}
          className="min-h-11 font-mono uppercase"
          aria-describedby={[
            `${inputId}-contrast`,
            error ? `${inputId}-error` : '',
          ]
            .filter(Boolean)
            .join(' ')}
        />
      </div>

      {error && (
        <p
          id={`${inputId}-error`}
          role="alert"
          className="text-caption text-destructive"
        >
          {error}
        </p>
      )}
      {helperText && (
        <p className="text-caption text-muted-foreground">{helperText}</p>
      )}

      <div
        id={`${inputId}-contrast`}
        className="divide-y divide-line rounded-control border border-line bg-paper/50 text-caption"
        aria-live="polite"
      >
        <div className="flex items-center justify-between p-2">
          <span className="text-muted-foreground">
            Contrast vs white (#FFF):
          </span>
          <span className="flex items-center gap-1.5 font-mono font-medium">
            {contrast.warnWhiteBackground ? (
              <AlertCircle className="size-3.5 text-warning" aria-hidden />
            ) : (
              <CheckCircle className="size-3.5 text-brand-ink" aria-hidden />
            )}
            {contrast.ratioAgainstWhite}:1
            {contrast.warnWhiteBackground && (
              <span className="font-sans text-warning">(&lt; 4.5:1)</span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between p-2">
          <span className="text-muted-foreground">
            White text on this color:
          </span>
          <span className="flex items-center gap-1.5 font-mono font-medium">
            {contrast.warnWhiteText ? (
              <AlertCircle className="size-3.5 text-warning" aria-hidden />
            ) : (
              <CheckCircle className="size-3.5 text-brand-ink" aria-hidden />
            )}
            {contrast.ratioWhiteTextOnColor}:1
            {contrast.warnWhiteText && (
              <span className="font-sans text-warning">(&lt; 4.5:1)</span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

export function BrandColorsLivePreview({
  primaryColor,
  secondaryColor,
  hotelName,
}: {
  primaryColor: string;
  secondaryColor: string;
  hotelName: string;
}) {
  const validColor = (value: string) =>
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
  const foreground = (value: string) =>
    getContrastRatio(value, '#1c2126') >= getContrastRatio(value, '#ffffff')
      ? 'var(--ink)'
      : 'var(--paper)';
  const previewStyle: CSSProperties &
    Record<`--${string}`, string | undefined> = {
    '--primary': validColor(primaryColor) ? primaryColor : undefined,
    '--primary-foreground': validColor(primaryColor)
      ? foreground(primaryColor)
      : undefined,
    '--secondary': validColor(secondaryColor) ? secondaryColor : undefined,
    '--secondary-foreground': validColor(secondaryColor)
      ? foreground(secondaryColor)
      : undefined,
  };
  return (
    <div
      style={previewStyle}
      className="overflow-hidden rounded-card border border-line bg-card p-5"
    >
      <h3 className="text-small font-semibold">Brand preview</h3>
      <p className="mt-1 text-small text-muted-foreground">
        Text colour adjusts for contrast, as it does on your website.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-primary p-4 text-primary-foreground">
        <span className="font-display text-body">
          {hotelName || 'Quill Apartments'}
        </span>
        <span className="rounded-full bg-secondary px-3 py-1 text-small font-semibold text-secondary-foreground">
          Book direct
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button className="hover:bg-primary">Book now</Button>
        <Button
          variant="secondary"
          className="bg-secondary text-secondary-foreground hover:bg-secondary"
        >
          Explore rooms
        </Button>
      </div>
    </div>
  );
}
