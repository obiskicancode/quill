/** Forward browser error boundaries to the server logger without bundling Winston. */
export function reportClientError(
  error: Error & { digest?: string },
  scope: 'page' | 'global' | 'admin',
): void {
  void fetch('/api/telemetry/errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scope,
      name: error.name.slice(0, 100),
      message: error.message.slice(0, 1000),
      digest: error.digest?.slice(0, 200),
    }),
    keepalive: true,
  }).catch(() => {
    // Reporting must never break the error boundary or recurse on delivery failure.
  });
}
