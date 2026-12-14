import { ERROR_CODES } from '@/constants/error-codes';
import { ERROR_MESSAGES } from '@/constants/error-messages';
import { db } from '@/db';
import { enquiries } from '@/db/schema';
import { getHotelSettings } from '@/lib/content/data';
import {
  claimIdempotency,
  finishIdempotency,
  getIdempotencyRecord,
} from '@/lib/db/repositories/idempotency.repo';
import { apiFail, apiOk } from '@/lib/http/envelope';
import { clientIp } from '@/lib/http/request';
import { queueEnquiryAcknowledgement } from '@/lib/notifications/guest-events';
import { queueStaffEnquiryAlert } from '@/lib/notifications/staff-alerts';
import { rateLimit } from '@/lib/rate-limit';
import { fieldErrorsFrom } from '@/schemas/checkout.schema';
import {
  enquirySchema,
  topicLabels,
  type EnquiryError,
  type EnquiryResponse,
} from '@/schemas/content.schema';

const fail = (
  status: number,
  error: EnquiryError,
  headers: Record<string, string> = {},
) =>
  apiFail(status, error.message, error, {
    noCache: true,
    headers,
  });

const tooMany = () =>
  fail(
    429,
    {
      code: ERROR_CODES.RATE_LIMITED,
      message: ERROR_MESSAGES.RATE_LIMITED_ENQUIRY,
      retryAfterSeconds: 600,
    },
    { 'Retry-After': '600' },
  );

const referenceOf = (id: string) =>
  `ENQ-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

/**
 * Stores a contact enquiry (type, status "new"). Safe to retry: the same idempotency key never creates a second enquiry.
 */
export async function POST(req: Request) {
  const client = clientIp(req) ?? 'local';

  const parsed = enquirySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    if (
      !(await rateLimit(`enquiry-invalid:${client}`, 30, 10 * 60_000)).allowed
    )
      return tooMany();
    return fail(422, {
      code: ERROR_CODES.VALIDATION,
      message: ERROR_MESSAGES.SOME_DETAILS_NEED_FIXING,
      fieldErrors: fieldErrorsFrom(parsed.error),
    });
  }
  const data = parsed.data;
  const responseHours = (await getHotelSettings()).enquiryResponseHours;

  if (data.website)
    return apiOk<EnquiryResponse>(
      { reference: 'ENQ-000000', responseHours },
      { noCache: true },
    );

  const idKey = `enquiry:${data.idempotencyKey}`;
  const earlier = await getIdempotencyRecord(idKey);
  if (earlier?.response)
    return apiOk(earlier.response as EnquiryResponse, { noCache: true });

  if (!(await rateLimit(`enquiry:${client}`, 3, 10 * 60_000)).allowed)
    return tooMany();

  const result = await db.transaction(async (tx) => {
    const claim = await claimIdempotency(
      idKey,
      120,
      {
        method: 'POST',
        path: '/api/enquiries',
      },
      tx,
    );
    if (!claim.claimed) {
      return claim.record?.response
        ? {
            response: claim.record.response as EnquiryResponse,
            status: 200 as const,
          }
        : null;
    }

    const [row] = await tx
      .insert(enquiries)
      .values({
        type: data.topic === 'corporate_account' ? 'corporate' : data.topic,
        name: data.name,
        email: data.email,
        phone: data.phone || null,
        subject: data.subject || null,
        message: data.message,
        checkIn: data.checkIn || null,
        checkOut: data.checkOut || null,
        guests: data.guests ? Number(data.guests) : null,
        roomTypeInterest: data.roomType || null,
        status: 'new',
        source: data.source_page ?? null,
        ipAddress: client === 'local' ? null : client,
        userAgent: req.headers.get('user-agent'),
      })
      .returning();

    // Older versions of the contact form submit an empty source.
    const contactForm = !data.source_page || data.source_page === '/contact';
    await queueStaffEnquiryAlert(
      tx,
      {
        id: row.id,
        name: data.name,
        email: data.email,
        topic: topicLabels[data.topic],
        message: data.message,
      },
      contactForm,
    );

    await queueEnquiryAcknowledgement(tx, {
      id: row.id,
      name: row.name,
      email: row.email,
      responseHours,
    });

    const response: EnquiryResponse = {
      reference: referenceOf(row.id),
      responseHours,
    };
    await finishIdempotency(idKey, response, 201, 60 * 24, undefined, tx);
    return { response, status: 201 as const };
  });

  if (!result)
    return fail(409, {
      code: ERROR_CODES.SERVER,
      message: ERROR_MESSAGES.COULD_NOT_SEND_MESSAGE,
    });
  return apiOk(result.response, { status: result.status, noCache: true });
}
