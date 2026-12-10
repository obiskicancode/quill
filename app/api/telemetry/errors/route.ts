import { z } from 'zod';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp, tooManyRequests } from '@/lib/http/request';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';

const reportSchema = z
  .object({
    scope: z.enum(['page', 'global', 'admin']),
    name: z.string().max(100),
    message: z.string().max(1000),
    digest: z.string().max(200).optional(),
  })
  .strict();

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (
    !origin ||
    ![new URL(config.SITE.URL).origin, new URL(request.url).origin].includes(
      origin,
    )
  )
    return apiFail(403, ERROR_MESSAGES.INVALID_ORIGIN);
  if (
    !(
      await rateLimit(
        `client-errors:${clientIp(request) ?? 'local'}`,
        10,
        60_000,
      )
    ).allowed
  )
    return tooManyRequests();

  // Enforce the bound while streaming, including requests without Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return apiFail(400, ERROR_MESSAGES.INVALID_ERROR_REPORT);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return apiFail(413, ERROR_MESSAGES.ERROR_REPORT_IS_TOO_LARGE);
      }
      chunks.push(value);
    }
    const report = reportSchema.safeParse(
      JSON.parse(Buffer.concat(chunks).toString('utf8')),
    );
    if (!report.success)
      return apiFail(400, ERROR_MESSAGES.INVALID_ERROR_REPORT);
    // Client reports are untrusted observations, not confirmed server failures.
    logger.warn('client.error_reported', {
      source: 'browser',
      report: report.data,
    });
    return apiOk({ received: true }, { noCache: true });
  } catch {
    return apiFail(400, ERROR_MESSAGES.INVALID_ERROR_REPORT);
  } finally {
    reader.releaseLock();
  }
}
