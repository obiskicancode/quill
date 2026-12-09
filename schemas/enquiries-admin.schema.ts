import { z } from 'zod';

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
    .refine((value) => !/[\r\n]/.test(value), 'Subject cannot contain newlines')
    .optional(),
  body: z.string().trim().min(1, 'Reply message cannot be empty').max(5000),
  templateKey: z.string().optional(),
  closeAfterSending: z.boolean().default(false),
  idempotencyKey: z.string().min(1).max(128),
});

export type EnquiryReplyInput = z.infer<typeof EnquiryReplySchema>;

export const EnquiryNoteSchema = z.object({
  body: z
    .string()
    .min(1, 'Internal note cannot be empty')
    .max(2000, 'Note is too long (max 2000 characters)'),
});

export type EnquiryNoteInput = z.infer<typeof EnquiryNoteSchema>;

export const EnquiryBulkActionSchema = z.object({
  action: z.enum(['assign', 'close', 'spam', 'not_spam']),
  ids: z
    .array(z.string().uuid('Invalid enquiry ID'))
    .min(1, 'Please select at least one enquiry'),
  assignedTo: z.string().uuid('Invalid staff user ID').nullable().optional(),
});

export type EnquiryBulkActionInput = z.infer<typeof EnquiryBulkActionSchema>;

export const EnquiryAnonymiseSchema = z.object({
  reason: z
    .string()
    .min(3, 'A reason is required for guest data anonymisation')
    .max(255),
  version: z.iso.datetime(),
});

export type EnquiryAnonymiseInput = z.infer<typeof EnquiryAnonymiseSchema>;

export const EnquiryNoteFormSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Internal note cannot be empty')
    .max(2000, 'Note is too long (max 2000 characters)'),
});

export const EnquiryReplyFormSchema = EnquiryReplySchema.omit({
  idempotencyKey: true,
})
  .extend({
    selectedTemplateKey: z.string().default('none'),
  })
  .refine((values) => !/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/.test(values.body), {
    path: ['body'],
    message: 'Please resolve all template placeholders before sending.',
  });

export const EnquiryAnonymiseFormSchema = EnquiryAnonymiseSchema.omit({
  version: true,
}).extend({
  reason: EnquiryAnonymiseSchema.shape.reason
    .trim()
    .min(3, 'A reason is required for guest data anonymisation'),
});
