import type { Instrumentation } from 'next';

/** Capture uncaught route, render and server-action errors at the Next.js boundary. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  // Keep this compiler-recognized guard so Next excludes Node-only logging from Edge bundles.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { logger } = await import('./lib/logger');
    logger.error('request.unhandled_error', {
      error,
      method: request.method,
      route: context.routePath,
      routerKind: context.routerKind,
      routeType: context.routeType,
    });
  }
};
