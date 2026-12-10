import { config } from '@/config';
import { createLocalStorageProvider } from '@/lib/storage/providers/local';

export const dynamic = 'force-dynamic';

/** Serves new local uploads without requiring a Next.js rebuild/restart. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  if (!config.STORAGE.LOCAL_ENABLED) return new Response(null, { status: 404 });
  const { key } = await params;
  const objectKey = key.join('/');
  if (!/^(rooms|gallery|brand)\/[a-zA-Z0-9_-]+\.(webp|png)$/.test(objectKey))
    return new Response(null, { status: 404 });
  try {
    const object = await createLocalStorageProvider({
      bucket: '',
      scope: 'public',
    }).getObject(objectKey);
    return new Response(new Uint8Array(object.body), {
      headers: {
        'Content-Type': objectKey.endsWith('.png') ? 'image/png' : 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
