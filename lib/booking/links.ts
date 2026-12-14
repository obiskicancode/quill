import type { StayInput } from '@/types/stay.types';

export function appendLinkParams(
  href: string,
  params: URLSearchParams,
): string {
  const [beforeHash, ...hash] = href.split('#');
  const queryStart = beforeHash.indexOf('?');
  const path = queryStart < 0 ? beforeHash : beforeHash.slice(0, queryStart);
  const query = new URLSearchParams(
    queryStart < 0 ? '' : beforeHash.slice(queryStart + 1),
  );
  params.forEach((value, key) => query.set(key, value));
  const search = query.toString();
  return (
    path +
    (search ? `?${search}` : '') +
    (hash.length ? `#${hash.join('#')}` : '')
  );
}

/** Serialises the stay into query parameters, omitting empty dates. */
export function stayParams(stay: StayInput): URLSearchParams {
  const params = new URLSearchParams();
  if (stay.checkIn && stay.checkOut) {
    params.set('checkIn', stay.checkIn);
    params.set('checkOut', stay.checkOut);
  }
  params.set('adults', String(stay.adults));
  params.set('children', String(stay.children));
  return params;
}

export function bookingHref(
  base: string,
  slug: string,
  stay: StayInput,
): string {
  const params = stayParams(stay);
  params.set('room', slug);
  if (stay.extraBed) params.set('extraBed', '1');
  return appendLinkParams(base, params);
}
