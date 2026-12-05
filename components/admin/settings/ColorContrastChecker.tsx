'use client';

import { AlertCircle, CheckCircle } from 'lucide-react';
import { useId } from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { evaluateColorContrast } from '@/lib/settings/contrast';

interface ColorContrastCheckerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  helperText?: string;
}

export function ColorContrastChecker({
  label,
  value,
  onChange,
  helperText,
}: ColorContrastCheckerProps) {
  const inputId = useId();
  const contrast = evaluateColorContrast(value || '#000000');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor={inputId} className="font-semibold">
          {label}
        </Label>
        <span className="font-mono text-xs text-muted-foreground uppercase">
          {value}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative size-11 shrink-0 overflow-hidden rounded-control border border-line shadow-xs">
          <input
            type="color"
            id={`${inputId}-picker`}
            value={value || '#0D5C3A'}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`${label} visual color picker`}
            className="absolute -inset-2 size-16 cursor-pointer border-0 p-0"
          />
        </div>

        <Input
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#0D5C3A"
          maxLength={7}
          className="min-h-11 font-mono uppercase"
          aria-describedby={`${inputId}-contrast`}
        />
      </div>

      {helperText && (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      )}

      {/* WCAG 2.1 Contrast ratios */}
      <div
        id={`${inputId}-contrast`}
        className="divide-y divide-line rounded-control border border-line bg-paper/50 text-xs"
        aria-live="polite"
      >
        <div className="flex items-center justify-between p-2">
          <span className="text-muted-foreground">
            Contrast vs white (#FFF):
          </span>
          <span className="flex items-center gap-1.5 font-mono font-medium">
            {contrast.warnWhiteBackground ? (
              <AlertCircle className="size-3.5 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle className="size-3.5 text-primary" aria-hidden />
            )}
            {contrast.ratioAgainstWhite}:1
            {contrast.warnWhiteBackground && (
              <span className="font-sans text-amber-600">(&lt; 4.5:1)</span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between p-2">
          <span className="text-muted-foreground">
            White text on this color:
          </span>
          <span className="flex items-center gap-1.5 font-mono font-medium">
            {contrast.warnWhiteText ? (
              <AlertCircle className="size-3.5 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle className="size-3.5 text-primary" aria-hidden />
            )}
            {contrast.ratioWhiteTextOnColor}:1
            {contrast.warnWhiteText && (
              <span className="font-sans text-amber-600">(&lt; 4.5:1)</span>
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
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card p-5 shadow-xs">
      <h3 className="font-display text-sm font-semibold tracking-wider text-muted-foreground uppercase">
        Live Component Preview
      </h3>

      <div className="mt-4 space-y-4">
        {/* Header Preview */}
        <div
          className="flex items-center justify-between rounded-control p-3.5 transition-colors"
          style={{ backgroundColor: primaryColor }}
        >
          <span className="font-display text-sm font-bold text-white">
            {hotelName || 'Dela Luxury Apartments'}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
            style={{ backgroundColor: secondaryColor, color: '#000000' }}
          >
            Direct
          </span>
        </div>

        {/* Buttons and link */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            className="min-h-11 rounded-control px-4 font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
            style={{ backgroundColor: primaryColor }}
          >
            Book Now
          </button>

          <button
            type="button"
            className="min-h-11 rounded-control px-4 font-semibold shadow-xs transition-opacity hover:opacity-90"
            style={{ backgroundColor: secondaryColor, color: '#000000' }}
          >
            Explore Suites
          </button>

          <a
            href="#preview"
            onClick={(e) => e.preventDefault()}
            className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            style={{ color: primaryColor }}
          >
            View policies &rarr;
          </a>
        </div>
      </div>
    </div>
  );
}
