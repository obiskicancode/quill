import { z } from 'zod';

import { ERROR_MESSAGES } from '@/constants/error-messages';
import { hasUnresolvedEnquiryFields } from '@/lib/enquiries/template-resolver';

export const EnquiryListQuerySchema = z.object({
  tab: z
    .enum(['new', 'replied', 'converted', 'closed', 'all', 'spam'])
    .default('new'),
  q: z.string().optional(),
  type: z
    .union([
      z.enum([
        'booking_enquiry',
        'general',
        'group_booking',
        'event_conference',
        'corporate',
        'complaint_feedback',
      ]),
      z.array(
        z.enum([
          'booking_enquiry',
          'general',
          'group_booking',
          'event_conference',
          'corporate',
          'complaint_feedback',
        ]),
      ),
    ])
    .optional()
    .transform((val) => {
      if (!val) return undefined;
      return Array.isArray(val) ? val : [val];
    }),
  assignedTo: z
    .union([z.literal('me'), z.literal('unassigned'), z.uuid()])
    .optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  checkInFrom: z.iso.date().optional(),
  checkInTo: z.iso.date().optional(),
  overdue: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
  sort: z.enum(['createdAt', 'status', 'checkIn']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(25),
});

export type EnquiryListQueryParams = z.infer<typeof EnquiryListQuerySchema>;

export const EnquiryUpdateSchema = z.object({
  status: z.enum(['new', 'replied', 'converted', 'closed']).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  isSpam: z.boolean().optional(),
  version: z.iso.datetime(),
});

export type EnquiryUpdateInput = z.infer<typeof EnquiryUpdateSchema>;

export const EnquiryReplySchema = z.object({
  channel: z.enum(['email', 'whatsapp']),
  subject: z
    .string()
    .max(200)
    .refine(
      (value) => !/[\r\n]/.test(value),
      ERROR_MESSAGES.SUBJECT_CANNOT_CONTAIN_NEWLINES,
    )
    .optional(),
  body: z
    .string()
    .trim()
    .min(1, ERROR_MESSAGES.REPLY_MESSAGE_CANNOT_BE_EMPTY)
    .max(5000)
    .refine((body) => !hasUnresolvedEnquiryFields(body), {
      message: ERROR_MESSAGES.PLEASE_REPLACE_ALL_TEMPLATE_FIELDS_BEFORE_SENDING,
    }),
  templateKey: z.string().optional(),
  closeAfterSending: z.boolean().default(false),
  idempotencyKey: z.string().min(1).max(128),
});

export type EnquiryReplyInput = z.infer<typeof EnquiryReplySchema>;

export const EnquiryNoteSchema = z.object({
  body: z
    .string()
    .min(1, ERROR_MESSAGES.INTERNAL_NOTE_CANNOT_BE_EMPTY)
    .max(2000, ERROR_MESSAGES.NOTE_IS_TOO_LONG_MAX_2000_CHARACTERS),
});

export type EnquiryNoteInput = z.infer<typeof EnquiryNoteSchema>;

export const EnquiryBulkActionSchema = z.object({
  action: z.enum(['assign', 'close', 'spam', 'not_spam']),
  ids: z
    .array(z.string().uuid(ERROR_MESSAGES.INVALID_ENQUIRY_ID))
    .min(1, ERROR_MESSAGES.PLEASE_SELECT_AT_LEAST_ONE_ENQUIRY),
  assignedTo: z
    .string()
    .uuid(ERROR_MESSAGES.INVALID_STAFF_USER_ID)
    .nullable()
    .optional(),
});

export type EnquiryBulkActionInput = z.infer<typeof EnquiryBulkActionSchema>;

export const EnquiryAnonymiseSchema = z.object({
  reason: z
    .string()
    .min(3, ERROR_MESSAGES.A_REASON_IS_REQUIRED_FOR_GUEST_DATA_ANONYMISATION)
    .max(255),
  version: z.iso.datetime(),
});

export type EnquiryAnonymiseInput = z.infer<typeof EnquiryAnonymiseSchema>;

export const EnquiryNoteFormSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, ERROR_MESSAGES.INTERNAL_NOTE_CANNOT_BE_EMPTY)
    .max(2000, ERROR_MESSAGES.NOTE_IS_TOO_LONG_MAX_2000_CHARACTERS),
});

export const EnquiryReplyFormSchema = EnquiryReplySchema.omit({
  idempotencyKey: true,
}).extend({
  selectedTemplateKey: z.string().default('none'),
});

export const EnquiryAnonymiseFormSchema = EnquiryAnonymiseSchema.omit({
  version: true,
}).extend({
  reason: EnquiryAnonymiseSchema.shape.reason
    .trim()
    .min(3, ERROR_MESSAGES.A_REASON_IS_REQUIRED_FOR_GUEST_DATA_ANONYMISATION),
});
