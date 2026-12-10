import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { config } from '@/config';
import { ERROR_MESSAGES } from '@/constants/error-messages';

export function workerHealthPort(): number {
  const port = Number(config.WORKER.HEALTH_PORT);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535)
    throw new Error(
      ERROR_MESSAGES.WORKER_HEALTH_PORT_MUST_BE_AN_INTEGER_BETWEEN_1_AND_65535,
    );
  return port;
}

/** Probes the running instance; no files or separate process state are involved. */
export async function assertWorkerReady(): Promise<void> {
  const response = await fetch(`http://127.0.0.1:${workerHealthPort()}/ready`, {
    signal: AbortSignal.timeout(2000),
  });
  await response.body?.cancel();
  if (!response.ok)
    throw new Error(ERROR_MESSAGES.BACKGROUND_WORKER_IS_NOT_READY);
}

/** Loopback only. Coalesce probes without caching old successful results. */
export async function startWorkerHealthServer(options: {
  signal: AbortSignal;
  ready: () => Promise<void>;
  port?: number;
  timeoutMs?: number;
}) {
  let inFlight: Promise<boolean> | undefined;
  let closing = false;
  const server = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      response
        .writeHead(405)
        .end(JSON.stringify({ status: 'method_not_allowed' }));
      return;
    }
    if (request.url === '/live') {
      response.writeHead(200).end(JSON.stringify({ status: 'alive' }));
      return;
    }
    if (request.url !== '/ready') {
      response.writeHead(404).end(JSON.stringify({ status: 'not_found' }));
      return;
    }
    let ready = false;
    if (!closing && !options.signal.aborted) {
      // Keep the original check tracked even after a probe times out. A slow
      // dependency cannot accumulate checks/connections on subsequent requests.
      if (!inFlight) {
        inFlight = Promise.resolve()
          .then(options.ready)
          .then(
            () => true,
            () => false,
          )
          .finally(() => {
            inFlight = undefined;
          });
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        ready = await Promise.race([
          inFlight,
          new Promise<boolean>((resolve) => {
            timer = setTimeout(() => resolve(false), options.timeoutMs ?? 1500);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    ready = ready && !closing && !options.signal.aborted;
    response
      .writeHead(ready ? 200 : 503)
      .end(JSON.stringify({ status: ready ? 'ready' : 'not_ready' }));
  });
  server.requestTimeout = 3000;
  server.headersTimeout = 3000;
  server.keepAliveTimeout = 1000;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? workerHealthPort(), '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    async close() {
      closing = true;
      const closed = new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      server.closeAllConnections();
      await closed;
      // Drain checks before the owning process closes its database connections.
      await inFlight;
    },
  };
}
