import { createLogger, format, transports } from 'winston';

import { config } from '@/config';

const sensitiveKey =
  /^(?:.*password.*|.*token.*|.*secret.*|authorization|cookie|set-cookie|headers|body|payload|query|params|recipient|email|guestEmail|phone|databaseUrl|connectionString|resetUrl|inviteUrl)$/i;

function redactString(value: string): string {
  return value
    .replace(/(\b[a-z][a-z\d+.-]*:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[REDACTED]@')
    .replace(/(\/admin\/reset-password\/)[^\s?/#]+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
    .replace(/(Failed query:)[\s\S]*?(?=\n\s+at |$)/g, '$1 [REDACTED]')
    .replace(
      /([?&](?:token|secret|key|password|signature)=)[^\s&#]+/gi,
      '$1[REDACTED]',
    );
}

/** Preserve useful error details without serializing SQL, request bodies or credentials. */
export function redactLogValue(
  value: unknown,
  seen = new WeakSet<object>(),
): unknown {
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (value instanceof Error) {
    return redactLogValue(
      {
        name: value.name,
        message: value.message,
        stack: value.stack,
        ...('code' in value ? { code: value.code } : {}),
        ...('digest' in value ? { digest: value.digest } : {}),
        cause: value.cause,
        ...(value instanceof AggregateError ? { errors: value.errors } : {}),
      },
      seen,
    );
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value))
    return value.map((entry) => redactLogValue(entry, seen));
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      sensitiveKey.test(key) ? '[REDACTED]' : redactLogValue(entry, seen),
    ]),
  );
}

const redact = format((info) => {
  // Keep Winston's symbol properties intact while sanitizing string-keyed metadata.
  Object.assign(info, redactLogValue(info));
  return info;
});

const configuredLevel = config.LOG_LEVEL;

export const logger = createLogger({
  level: [
    'error',
    'warn',
    'info',
    'http',
    'verbose',
    'debug',
    'silly',
  ].includes(configuredLevel)
    ? configuredLevel
    : 'info',
  defaultMeta: {
    service: 'quill',
    environment: config.NODE_ENV ?? 'development',
  },
  format: format.combine(
    format.errors({ stack: true }),
    redact(),
    format.timestamp(),
    format.json(),
  ),
  transports: [new transports.Console({ stderrLevels: ['error', 'warn'] })],
});

/** Drain buffered output before a standalone process exits. */
export async function flushLogger(): Promise<void> {
  if (logger.writableFinished) return;
  await new Promise<void>((resolve) => {
    logger.once('finish', resolve);
    logger.end();
  });
}
