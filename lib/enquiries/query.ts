import type { EnquiryListQueryParams } from '@/schemas/enquiries-admin.schema';
import { EnquiryListQuerySchema } from '@/schemas/enquiries-admin.schema';

export function parseEnquiryQuery(
  params: URLSearchParams,
): EnquiryListQueryParams {
  const defaults = EnquiryListQuerySchema.parse({});
  const fields = Object.entries(EnquiryListQuerySchema.shape).map(
    ([key, schema]) => {
      const value =
        key === 'type' ? params.getAll(key) : (params.get(key) ?? undefined);
      const parsed = schema.safeParse(value);
      return [
        key,
        parsed.success ? parsed.data : defaults[key as keyof typeof defaults],
      ];
    },
  );
  return EnquiryListQuerySchema.parse(Object.fromEntries(fields));
}

export function enquiryQueryString(view: EnquiryListQueryParams): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(view)) {
    if (value === undefined || value === '' || value === false) continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else params.set(key, String(value));
  }
  return params.toString();
}
