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
      : 'Dela Hotel',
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

  // Replace recognized placeholders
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

  // Check if any unrecognized placeholder patterns like {{unknown}} exist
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
    key: 'enquiry_reply_availability_confirmed',
    name: 'Availability Confirmed & Quote',
    channel: 'email',
    subject:
      'Room Availability at {{hotel_name}} for {{check_in}} to {{check_out}}',
    body: `Dear {{guest_name}},

Thank you for contacting {{hotel_name}}.

We are pleased to confirm that our {{room_type}} is available for your requested stay from {{check_in}} to {{check_out}} for {{guests}} guest(s).

To confirm your reservation or discuss any special arrangements, please let us know and we will be delighted to prepare your stay.

Warm regards,
{{staff_name}}
{{hotel_name}}`,
  },
  {
    key: 'enquiry_reply_alternative_dates',
    name: 'Alternative Dates Offered',
    channel: 'email',
    subject: 'Update on your booking enquiry at {{hotel_name}}',
    body: `Dear {{guest_name}},

Thank you for your interest in {{hotel_name}}.

Our {{room_type}} is fully booked for your selected dates ({{check_in}} to {{check_out}}). However, we would love to welcome you on adjacent dates or suggest our alternative luxury rooms.

Would you be open to shifting your arrival by 1-2 days?

Warm regards,
{{staff_name}}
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
