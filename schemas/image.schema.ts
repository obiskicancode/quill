import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';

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
  }, ERROR_MESSAGES.USE_A_LOCAL_IMAGE_PATH_OR_AN_HTTPS_URL);
