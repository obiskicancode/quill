import { z } from 'zod';

/** Images may be served locally or over HTTPS, never through executable URL schemes. */
export const ImageUrlSchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!value) return true;
    if (
      value.startsWith('/') &&
      !value.startsWith('//') &&
      !value.includes('\\')
    )
      return true;
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Use a local image path or an HTTPS URL');
