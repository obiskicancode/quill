const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

for (const [key, host, port] of [
  ['DATABASE_URL', 'postgres', '5432'],
  ['REDIS_URL', 'redis', '6379'],
]) {
  const value = process.env[key];
  if (!value) continue;
  const url = new URL(value);
  if (!loopback.has(url.hostname)) continue;
  url.hostname = host;
  url.port = port;
  process.env[key] = url.toString();
}

await import('./background-worker.ts');
