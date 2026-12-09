export interface EnquiryTemplateVariables {
  guest_name?: string | null;
  hotel_name?: string | null;
  check_in?: string | null;
  check_out?: string | null;
  room_type?: string | null;
  guests?: number | string | null;
  staff_name?: string | null;
}

export const SUPPORTED_PLACEHOLDERS = [
  '{{guest_name}}',
  '{{hotel_name}}',
  '{{check_in}}',
  '{{check_out}}',
  '{{room_type}}',
  '{{guests}}',
  '{{staff_name}}',
] as const;

/**
 * Strips carriage returns and newlines from email headers to prevent header injection attacks.
 */
export function sanitizeEmailHeader(header: string): string {
  return header.replace(/[\r\n\t]/g, ' ').trim();
}

/**
 * Resolves placeholders in an enquiry template.
 * Rejects with a list of unresolved placeholders if any {{variable}} remains without a value.
 */
export function resolveEnquiryTemplate(
  template: string,
  variables: EnquiryTemplateVariables,
):
  | { success: true; resolved: string }
  | { success: false; unresolved: string[] } {
  let resolved = template;
  const unresolved: string[] = [];

  const map: Record<string, string> = {
    guest_name: variables.guest_name ? String(variables.guest_name).trim() : '',
    hotel_name: variables.hotel_name
      ? String(variables.hotel_name).trim()
      : 'Quill Apartments',
    check_in: variables.check_in ? String(variables.check_in).trim() : '',
    check_out: variables.check_out ? String(variables.check_out).trim() : '',
    room_type: variables.room_type ? String(variables.room_type).trim() : '',
    guests:
      variables.guests !== undefined && variables.guests !== null
        ? String(variables.guests).trim()
        : '',
    staff_name: variables.staff_name
      ? String(variables.staff_name).trim()
      : 'Reservations Team',
  };

  for (const [key, val] of Object.entries(map)) {
    const pattern = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    if (pattern.test(resolved)) {
      if (!val) {
        unresolved.push(`{{${key}}}`);
      } else {
        resolved = resolved.replace(pattern, val);
      }
    }
  }

  const remaining = resolved.match(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g);
  if (remaining) {
    for (const item of remaining) {
      if (!unresolved.includes(item)) {
        unresolved.push(item);
      }
    }
  }

  if (unresolved.length > 0) {
    return {
      success: false,
      unresolved,
    };
  }

  return {
    success: true,
    resolved,
  };
}

/**
 * Default starter templates for enquiry replies
 */
export const DEFAULT_ENQUIRY_TEMPLATES = [
  {
    key: 'enquiry_reply_standard',
    name: 'Standard Enquiry Response',
    channel: 'email',
    subject: 'Response to your enquiry at {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for contacting {{hotel_name}} and for your interest in our services.

We appreciate the opportunity to assist you with your enquiry. Please find our response to your request below.

[Personalised response to the guest's enquiry]

Should you require any additional information, clarification or assistance with your arrangements, please do not hesitate to contact us. Our team will be delighted to assist you.

Thank you once again for considering {{hotel_name}}. We look forward to the opportunity of welcoming you.

Warm regards,
Reservations and Guest Services Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_quote',
    name: 'Accommodation Quotation',
    channel: 'email',
    subject: 'Accommodation quotation from {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for considering {{hotel_name}} for your upcoming stay.

Following your enquiry, we are pleased to provide the following accommodation quotation based on your requested travel dates and requirements.

ACCOMMODATION QUOTATION

Check-in Date: {{check_in}}
Check-out Date: {{check_out}}
Length of Stay: [Number of Nights]
Accommodation: {{room_type}}
Number of Guests: {{guests}}
Nightly Rate: [Room Rate]
Total Accommodation Cost: [Total Amount]

PAYMENT AND RESERVATION CONDITIONS

[Applicable deposit, payment and cancellation conditions]

Please note that this quotation is subject to availability and applicable rates at the time of booking. Accommodation is not guaranteed until the applicable reservation confirmation requirements have been fulfilled.

Should you wish to proceed with this quotation, kindly let us know so that our reservations team can assist you with the next steps.

We look forward to the opportunity of welcoming you to {{hotel_name}}.

Warm regards,
Reservations Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_availability',
    name: 'Accommodation Availability',
    channel: 'email',
    subject: 'Accommodation availability at {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for your accommodation enquiry and for considering {{hotel_name}} for your upcoming visit.

We have reviewed your requested travel dates and are pleased to provide the following availability information.

ACCOMMODATION AVAILABILITY

Requested Check-in: {{check_in}}
Requested Check-out: {{check_out}}

[Available room categories, rates and relevant accommodation details]

Please note that accommodation availability and rates are subject to change until a reservation has been confirmed.

If you would like to proceed with a reservation or require assistance selecting the most suitable accommodation option, our reservations team will be happy to assist you.

We appreciate your interest in our hotel and look forward to hearing from you.

Warm regards,
Reservations Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_custom',
    name: 'Custom Enquiry Response',
    channel: 'email',
    subject: 'Response from {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for reaching out to {{hotel_name}}.

[Personalised message]

We appreciate the opportunity to assist you and remain available should you require any further information or support.

Kind regards,
Guest Services Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_availability_confirmed',
    name: 'Availability Confirmed',
    channel: 'email',
    subject: 'Room availability at {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for your interest in staying at {{hotel_name}}.

We are delighted to inform you that accommodation is currently available for your requested travel dates.

AVAILABLE ACCOMMODATION

Room Category: {{room_type}}
Check-in Date: {{check_in}}
Check-out Date: {{check_out}}
Number of Guests: {{guests}}
Applicable Rate: [Room Rate]
Total Reservation Amount: [Total Amount]

RESERVATION PROCESS

To proceed with your reservation, kindly confirm your interest so that our team can guide you through the applicable booking and payment requirements.

Please note that this communication confirms current availability only and does not constitute a confirmed reservation. Accommodation remains subject to availability until the applicable booking requirements have been completed.

Should you have any special requests or require additional information, please feel free to contact us.

We look forward to welcoming you to {{hotel_name}}.

Warm regards,
Reservations Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_alternative_dates',
    name: 'Alternative Dates Offered',
    channel: 'email',
    subject: 'Update on your booking enquiry at {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for considering {{hotel_name}} for your upcoming stay.

Following a review of your requested travel dates, we regret to inform you that we are currently unable to accommodate your preferred reservation dates.

However, we would be delighted to assist you with alternative arrangements.

ALTERNATIVE ACCOMMODATION OPTIONS

[Alternative dates, available room categories and applicable rates]

If any of these options are suitable for your travel plans, kindly let us know so that we can assist you with the reservation process.

Please note that alternative accommodation options remain subject to availability and applicable rates at the time of confirmation.

We sincerely apologise for any inconvenience and appreciate your flexibility and understanding.

We hope to have the pleasure of welcoming you to {{hotel_name}}.

Warm regards,
Reservations Team
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_whatsapp_quick',
    name: 'WhatsApp Quick Follow-up',
    channel: 'whatsapp',
    subject: 'WhatsApp Enquiry Response',
    body: `Hello {{guest_name}}, thank you for contacting {{hotel_name}} regarding your stay ({{check_in}} to {{check_out}}). We have availability in our {{room_type}} for {{guests}} guest(s). Please reply here if you would like us to reserve this for you! - {{staff_name}}`,
  },
];

/** Staff-only drafting fields; these are never notification-service variables. */
export const ENQUIRY_EDITOR_FIELDS = [
  '[Guest Name]',
  '[Hotel Name]',
  '[Check-in Date]',
  '[Check-out Date]',
  '[Room Type]',
  '[Guest Count]',
  ...DEFAULT_ENQUIRY_TEMPLATES.flatMap(
    (template) => template.body.match(/\[[^\]\r\n]+\]/g) ?? [],
  ),
];

export function hasUnresolvedEnquiryFields(text: string): boolean {
  return (
    /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/.test(text) ||
    ENQUIRY_EDITOR_FIELDS.some((field) => text.includes(field))
  );
}
