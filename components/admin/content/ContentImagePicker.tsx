'use client';

import Image from 'next/image';
import { Upload, X } from 'lucide-react';
import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ContentImagePicker({
  url,
  alt,
  isUploading,
  onUpload,
  onRemove,
  className,
}: {
  url: string;
  alt: string;
  isUploading: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);

  if (url) {
    return (
      <div
        className={cn(
          'relative size-16 shrink-0 overflow-hidden rounded-md border border-line bg-muted',
          className,
        )}
      >
        <Image src={url} alt={alt} fill unoptimized className="object-cover" />
        <Button
          aria-label="Remove photo"
          variant="ghost"
          size="sm"
          type="button"
          onClick={onRemove}
          className="absolute inset-0 flex h-auto items-center justify-center bg-black/40 p-0 text-white opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button
        variant="ghost"
        type="button"
        disabled={isUploading}
        onClick={() => input.current?.click()}
        className={cn(
          'size-16 shrink-0 flex-col gap-1 rounded-md border border-dashed border-line bg-card px-1 text-caption text-muted-foreground',
          className,
        )}
      >
        <Upload className="size-4" aria-hidden />
        {isUploading ? 'Uploading…' : 'Upload'}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) onUpload(file);
        }}
      />
    </>
  );
}
