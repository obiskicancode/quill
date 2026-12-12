'use client';

import Image from 'next/image';
import { Upload } from 'lucide-react';
import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ImageUrlSchema } from '@/schemas/image.schema';

export function PageImageField({
  id,
  label,
  url,
  error,
  onChange,
  onUpload,
}: {
  id: string;
  label: string;
  url: string;
  error?: string;
  onChange: (url: string) => void;
  onUpload: (file: File) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const valid = ImageUrlSchema.safeParse(url);
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={url}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Upload an image or enter an HTTPS URL"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-caption text-destructive"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => picker.current?.click()}
        >
          <Upload className="size-4" aria-hidden />
          Upload image
        </Button>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) onUpload(file);
          }}
        />
        {url && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange('')}
          >
            Clear
          </Button>
        )}
      </div>
      {valid.success && valid.data && (
        <div className="relative aspect-[16/9] w-full max-w-64 overflow-hidden rounded-md bg-muted">
          <Image
            src={valid.data}
            alt={`${label} preview`}
            fill
            unoptimized
            className="object-contain"
          />
        </div>
      )}
    </div>
  );
}
