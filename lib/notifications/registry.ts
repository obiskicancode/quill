import type { NotificationTemplateRegistryItem } from '@/types/settings-admin.types';

export const TEMPLATE_REGISTRY: Record<
  string,
  NotificationTemplateRegistryItem
> = {
  booking_confirmation: {
    key: 'booking_confirmation',
    name: 'Booking Confirmation',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: true,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'room_name',
      'check_in',
      'check_out',
      'nights',
      'guests',
      'total_amount',
      'paid_amount',
      'balance_amount',
      'hotel_name',
      'hotel_address',
      'hotel_phone',
      'manage_url',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'check_in', 'check_out'],
    defaultSubject:
      'Your Booking Confirmation - {{hotel_name}} (Ref: {{reference}})',
    defaultBody: `Dear {{guest_name}},\n\nThank you for choosing {{hotel_name}}. Your booking has been confirmed.\n\nBooking Reference: {{reference}}\nRoom: {{room_name}}\nCheck-in: {{check_in}}\nCheck-out: {{check_out}}\nNights: {{nights}}\nGuests: {{guests}}\n\nTotal: {{total_amount}}\nPaid: {{paid_amount}}\nBalance Due: {{balance_amount}}\n\nYou can view and manage your reservation at:\n{{manage_url}}\n\nWe look forward to welcoming you!\n{{hotel_name}}\n{{hotel_address}}\nTel: {{hotel_phone}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      room_name: 'Executive Deluxe Suite',
      check_in: '2026-11-15 (14:00)',
      check_out: '2026-11-18 (12:00)',
      nights: '3',
      guests: '2 adults',
      total_amount: '₦150,000.00',
      paid_amount: '₦150,000.00',
      balance_amount: '₦0.00',
      hotel_name: 'Dela Luxury Apartments',
      hotel_address: 'Plot 14 Victoria Island, Lagos, Nigeria',
      hotel_phone: '+234 1 234 5678',
      manage_url: 'https://delahotel.com/manage/DELA-789012',
    },
  },

  payment_receipt: {
    key: 'payment_receipt',
    name: 'Payment Receipt',
    group: 'guest_payment',
    channel: 'email',
    isMandatory: true,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'payment_reference',
      'amount',
      'payment_method',
      'payment_date',
      'hotel_name',
      'hotel_phone',
      'manage_url',
    ],
    requiredPlaceholders: [
      'guest_name',
      'reference',
      'amount',
      'payment_reference',
    ],
    defaultSubject: 'Payment Receipt: {{amount}} for {{reference}}',
    defaultBody: `Dear {{guest_name}},\n\nWe have received your payment of {{amount}} for booking {{reference}}.\n\nPayment Reference: {{payment_reference}}\nPayment Method: {{payment_method}}\nDate: {{payment_date}}\n\nView booking receipt and status:\n{{manage_url}}\n\nWarm regards,\n{{hotel_name}}\n{{hotel_phone}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      payment_reference: 'PAY-98765432',
      amount: '₦150,000.00',
      payment_method: 'Online Card (Paystack)',
      payment_date: '30 Oct 2026, 14:20',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
      manage_url: 'https://delahotel.com/manage/DELA-789012',
    },
  },

  payment_link: {
    key: 'payment_link',
    name: 'Payment Link',
    group: 'guest_payment',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'amount_due',
      'payment_url',
      'due_date',
      'hotel_name',
      'hotel_phone',
    ],
    requiredPlaceholders: [
      'guest_name',
      'reference',
      'amount_due',
      'payment_url',
    ],
    defaultSubject:
      'Payment Request for Booking {{reference}} - {{hotel_name}}',
    defaultBody: `Dear {{guest_name}},\n\nPlease complete your payment of {{amount_due}} for booking {{reference}}.\n\nSecure Payment Link:\n{{payment_url}}\n\nPlease note this payment link is valid until {{due_date}}.\n\nIf you have already paid or have questions, contact us at {{hotel_phone}}.\n\nThank you,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      amount_due: '₦75,000.00',
      payment_url: 'https://delahotel.com/pay/DELA-789012?token=xyz123',
      due_date: '31 Oct 2026, 18:00',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  bank_transfer_instructions: {
    key: 'bank_transfer_instructions',
    name: 'Bank Transfer Instructions',
    group: 'guest_payment',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'amount_due',
      'bank_name',
      'account_name',
      'account_number',
      'upload_proof_url',
      'hold_expires_at',
      'hotel_name',
    ],
    requiredPlaceholders: [
      'guest_name',
      'reference',
      'amount_due',
      'bank_name',
      'account_number',
      'upload_proof_url',
    ],
    defaultSubject:
      'Bank Transfer Instructions for {{reference}} - {{hotel_name}}',
    defaultBody: `Dear {{guest_name}},\n\nTo confirm your booking {{reference}}, please transfer {{amount_due}} to the following bank account:\n\nBank: {{bank_name}}\nAccount Name: {{account_name}}\nAccount Number: {{account_number}}\nReference to quote: {{reference}}\n\nYour room hold is reserved until {{hold_expires_at}}. After making payment, please upload your proof of transfer here:\n{{upload_proof_url}}\n\nThank you,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      amount_due: '₦150,000.00',
      bank_name: 'Zenith Bank PLC',
      account_name: 'Dela Apartments Ltd',
      account_number: '1012345678',
      upload_proof_url: 'https://delahotel.com/manage/DELA-789012?upload=proof',
      hold_expires_at: '30 Oct 2026, 16:30',
      hotel_name: 'Dela Luxury Apartments',
    },
  },

  transfer_rejected: {
    key: 'transfer_rejected',
    name: 'Transfer Proof Rejected',
    group: 'guest_payment',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'reason',
      'reupload_url',
      'hotel_name',
      'hotel_phone',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'reason', 'reupload_url'],
    defaultSubject:
      'Action Required: Bank Transfer Verification for {{reference}}',
    defaultBody: `Dear {{guest_name}},\n\nWe could not verify your transfer proof for booking {{reference}}.\n\nReason: {{reason}}\n\nPlease re-upload a clear receipt or contact our accounts desk:\n{{reupload_url}}\n\nHotline: {{hotel_phone}}\n\nThank you,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      reason: 'Transaction reference not found on bank statement',
      reupload_url: 'https://delahotel.com/manage/DELA-789012?upload=proof',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  booking_approved: {
    key: 'booking_approved',
    name: 'Booking Approved',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'room_name',
      'check_in',
      'check_out',
      'manage_url',
      'hotel_name',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'manage_url'],
    defaultSubject: 'Your Booking {{reference}} has been Approved!',
    defaultBody: `Dear {{guest_name}},\n\nGreat news! Your booking request {{reference}} for {{room_name}} has been reviewed and approved.\n\nCheck-in: {{check_in}}\nCheck-out: {{check_out}}\n\nManage your reservation:\n{{manage_url}}\n\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      room_name: 'Executive Deluxe Suite',
      check_in: '15 Nov 2026',
      check_out: '18 Nov 2026',
      manage_url: 'https://delahotel.com/manage/DELA-789012',
      hotel_name: 'Dela Luxury Apartments',
    },
  },

  booking_declined: {
    key: 'booking_declined',
    name: 'Booking Declined',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'reason',
      'hotel_name',
      'hotel_phone',
    ],
    requiredPlaceholders: ['guest_name', 'reference'],
    defaultSubject: 'Update regarding booking request {{reference}}',
    defaultBody: `Dear {{guest_name}},\n\nWe regret to inform you that your booking request {{reference}} could not be accommodated.\n\nNote: {{reason}}\n\nAny amounts held will be released immediately. If you have any questions, please reach us at {{hotel_phone}}.\n\nSincerely,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      reason: 'Property maintenance during requested stay dates',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  booking_changed: {
    key: 'booking_changed',
    name: 'Booking Modification Notice',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: true,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'changes_summary',
      'new_check_in',
      'new_check_out',
      'manage_url',
      'hotel_name',
    ],
    requiredPlaceholders: [
      'guest_name',
      'reference',
      'changes_summary',
      'manage_url',
    ],
    defaultSubject: 'Changes to your booking {{reference}} - {{hotel_name}}',
    defaultBody: `Dear {{guest_name}},\n\nYour booking {{reference}} has been updated.\n\nSummary of changes:\n{{changes_summary}}\n\nNew Check-in: {{new_check_in}}\nNew Check-out: {{new_check_out}}\n\nView your updated itinerary:\n{{manage_url}}\n\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      changes_summary: 'Dates updated from 15-18 Nov to 16-19 Nov',
      new_check_in: '16 Nov 2026 (14:00)',
      new_check_out: '19 Nov 2026 (12:00)',
      manage_url: 'https://delahotel.com/manage/DELA-789012',
      hotel_name: 'Dela Luxury Apartments',
    },
  },

  cancellation_notice: {
    key: 'cancellation_notice',
    name: 'Cancellation Notice',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: true,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'cancellation_date',
      'refund_amount',
      'refund_timeline',
      'hotel_name',
      'hotel_phone',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'refund_amount'],
    defaultSubject: 'Booking Cancellation Confirmed - {{reference}}',
    defaultBody: `Dear {{guest_name}},\n\nYour booking {{reference}} has been cancelled as requested on {{cancellation_date}}.\n\nRefund Details:\nRefund Amount: {{refund_amount}}\nTimeline: {{refund_timeline}}\n\nIf you have any questions, please contact {{hotel_name}} at {{hotel_phone}}.\n\nBest regards,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      cancellation_date: '30 Oct 2026',
      refund_amount: '₦150,000.00 (Full refund under free cancellation policy)',
      refund_timeline: '5-10 business days',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  refund_issued: {
    key: 'refund_issued',
    name: 'Refund Issued',
    group: 'guest_payment',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'refund_amount',
      'refund_method',
      'refund_reference',
      'hotel_name',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'refund_amount'],
    defaultSubject: 'Refund Processed for Booking {{reference}}',
    defaultBody: `Dear {{guest_name}},\n\nA refund of {{refund_amount}} has been processed for booking {{reference}}.\n\nMethod: {{refund_method}}\nTransaction Reference: {{refund_reference}}\n\nDepending on your banking provider, funds should reflect in your account within a few business days.\n\nSincerely,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      refund_amount: '₦150,000.00',
      refund_method: 'Original card (Paystack)',
      refund_reference: 'REF-76543210',
      hotel_name: 'Dela Luxury Apartments',
    },
  },

  arrival_reminder: {
    key: 'arrival_reminder',
    name: 'Pre-Arrival Reminder',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'guest_name',
      'reference',
      'check_in_date',
      'check_in_time',
      'hotel_name',
      'hotel_address',
      'directions_url',
      'hotel_phone',
    ],
    requiredPlaceholders: ['guest_name', 'reference', 'check_in_date'],
    defaultSubject:
      'We are looking forward to your arrival tomorrow! (Ref: {{reference}})',
    defaultBody: `Dear {{guest_name}},\n\nYour stay at {{hotel_name}} begins tomorrow!\n\nCheck-in Date: {{check_in_date}} (from {{check_in_time}})\nAddress: {{hotel_address}}\nDirections: {{directions_url}}\n\nNeed assistance or early arrival? Call us at {{hotel_phone}}.\n\nSafe travels,\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      reference: 'DELA-789012',
      check_in_date: 'Tomorrow, 31 Oct 2026',
      check_in_time: '14:00',
      hotel_name: 'Dela Luxury Apartments',
      hotel_address: 'Plot 14 Victoria Island, Lagos',
      directions_url: 'https://maps.google.com/?q=Dela+Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  thank_you: {
    key: 'thank_you',
    name: 'Post-Departure Thank You',
    group: 'guest_booking',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: ['guest_name', 'hotel_name', 'review_url'],
    requiredPlaceholders: ['guest_name', 'hotel_name'],
    defaultSubject: 'Thank you for staying at {{hotel_name}}',
    defaultBody: `Dear {{guest_name}},\n\nThank you for choosing {{hotel_name}}! We hope you enjoyed your stay.\n\nCould you take a moment to share your experience?\n{{review_url}}\n\nWe look forward to hosting you again soon.\n\nWarm regards,\nThe Management Team\n{{hotel_name}}`,
    sampleVariables: {
      guest_name: 'Amara Okafor',
      hotel_name: 'Dela Luxury Apartments',
      review_url: 'https://g.page/r/dela-apartments/review',
    },
  },

  staff_new_booking: {
    key: 'staff_new_booking',
    name: 'Staff Alert: New Booking',
    group: 'staff_alert',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'reference',
      'guest_name',
      'room_name',
      'check_in',
      'check_out',
      'total_amount',
      'payment_status',
      'admin_url',
    ],
    requiredPlaceholders: ['reference', 'guest_name', 'admin_url'],
    defaultSubject: '[Alert] New Booking: {{reference}} - {{guest_name}}',
    defaultBody: `New reservation received:\n\nReference: {{reference}}\nGuest: {{guest_name}}\nRoom: {{room_name}}\nCheck-in: {{check_in}}\nCheck-out: {{check_out}}\nTotal: {{total_amount}}\nPayment Status: {{payment_status}}\n\nOpen reservation in Admin:\n{{admin_url}}`,
    sampleVariables: {
      reference: 'DELA-789012',
      guest_name: 'Amara Okafor',
      room_name: 'Executive Deluxe Suite',
      check_in: '15 Nov 2026',
      check_out: '18 Nov 2026',
      total_amount: '₦150,000.00',
      payment_status: 'Paid in Full',
      admin_url: 'https://delahotel.com/admin/reservations/DELA-789012',
    },
  },

  staff_new_enquiry: {
    key: 'staff_new_enquiry',
    name: 'Staff Alert: New Enquiry',
    group: 'staff_alert',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'enquiry_id',
      'sender_name',
      'sender_email',
      'topic',
      'message',
      'admin_url',
    ],
    requiredPlaceholders: ['enquiry_id', 'sender_name', 'admin_url'],
    defaultSubject:
      '[Enquiry Alert] New {{topic}} enquiry from {{sender_name}}',
    defaultBody: `A new enquiry has been submitted on the website:\n\nEnquiry: {{enquiry_id}}\nSender: {{sender_name}} ({{sender_email}})\nTopic: {{topic}}\n\nMessage:\n{{message}}\n\nReply via Admin:\n{{admin_url}}`,
    sampleVariables: {
      enquiry_id: 'enq_12345',
      sender_name: 'Dr. Tunde Fashola',
      sender_email: 'tunde@example.com',
      topic: 'Group Booking & Corporate Retreat',
      message: 'Looking to book 8 suites for an executive retreat next month.',
      admin_url: 'https://delahotel.com/admin/enquiries?id=enq_12345',
    },
  },

  enquiry_auto_reply: {
    key: 'enquiry_auto_reply',
    name: 'Enquiry Auto-Acknowledgement',
    group: 'enquiry_reply',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'sender_name',
      'hotel_name',
      'response_hours',
      'hotel_phone',
    ],
    requiredPlaceholders: ['sender_name', 'hotel_name'],
    defaultSubject: 'We have received your enquiry - {{hotel_name}}',
    defaultBody: `Hello {{sender_name}},\n\nThank you for reaching out to {{hotel_name}}. We have received your message and our reservations team will respond within {{response_hours}} hours.\n\nIf your request is urgent, please call our 24/7 reception desk at {{hotel_phone}}.\n\nBest regards,\n{{hotel_name}}`,
    sampleVariables: {
      sender_name: 'Dr. Tunde Fashola',
      hotel_name: 'Dela Luxury Apartments',
      response_hours: '24',
      hotel_phone: '+234 1 234 5678',
    },
  },

  enquiry_reply_standard: {
    key: 'enquiry_reply_standard',
    name: 'Enquiry Reply: Standard Response',
    group: 'enquiry_reply',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'sender_name',
      'reply_body',
      'staff_name',
      'hotel_name',
      'hotel_phone',
    ],
    requiredPlaceholders: ['sender_name', 'reply_body'],
    defaultSubject: 'Re: Your enquiry with {{hotel_name}}',
    defaultBody: `Dear {{sender_name}},\n\nThank you for your enquiry.\n\n{{reply_body}}\n\nPlease let us know if you need any further information.\n\nWarm regards,\n{{staff_name}}\n{{hotel_name}}\nTel: {{hotel_phone}}`,
    sampleVariables: {
      sender_name: 'Dr. Tunde Fashola',
      reply_body:
        'We would be delighted to host your retreat. I have reserved 8 executive suites on hold for your review.',
      staff_name: 'Bukky Adeleke (Front Desk Manager)',
      hotel_name: 'Dela Luxury Apartments',
      hotel_phone: '+234 1 234 5678',
    },
  },

  enquiry_reply_quote: {
    key: 'enquiry_reply_quote',
    name: 'Enquiry Reply: Custom Stay Quote',
    group: 'enquiry_reply',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'sender_name',
      'quote_details',
      'total_price',
      'booking_link',
      'hotel_name',
    ],
    requiredPlaceholders: ['sender_name', 'total_price', 'booking_link'],
    defaultSubject: 'Custom Quote for Your Stay - {{hotel_name}}',
    defaultBody: `Dear {{sender_name}},\n\nFollowing your enquiry, here is your customized stay quote:\n\n{{quote_details}}\n\nTotal Estimated Rate: {{total_price}}\n\nTo lock in this offer and complete your reservation:\n{{booking_link}}\n\nBest regards,\n{{hotel_name}}`,
    sampleVariables: {
      sender_name: 'Dr. Tunde Fashola',
      quote_details:
        '8 Executive Suites x 3 Nights (15-18 Nov 2026)\nComplimentary Breakfast & Executive Lounge Access Included',
      total_price: '₦1,200,000.00 (Tax and service charges included)',
      booking_link: 'https://delahotel.com/checkout?quote=Q-88231',
      hotel_name: 'Dela Luxury Apartments',
    },
  },

  enquiry_reply_availability: {
    key: 'enquiry_reply_availability',
    name: 'Enquiry Reply: Availability Update',
    group: 'enquiry_reply',
    channel: 'email',
    isMandatory: false,
    allowedPlaceholders: [
      'sender_name',
      'room_type',
      'availability_dates',
      'alternative_options',
      'hotel_name',
    ],
    requiredPlaceholders: ['sender_name', 'room_type'],
    defaultSubject: 'Room Availability Update - {{hotel_name}}',
    defaultBody: `Dear {{sender_name}},\n\nThank you for checking with {{hotel_name}}.\n\nRegarding {{room_type}}, our availability for {{availability_dates}} is as follows:\n{{alternative_options}}\n\nPlease let us know if you would like to proceed with any of these options.\n\nWarm regards,\n{{hotel_name}}`,
    sampleVariables: {
      sender_name: 'Dr. Tunde Fashola',
      room_type: 'Penthouse Presidential Suite',
      availability_dates: '15-18 Nov 2026',
      alternative_options:
        'The Penthouse is fully booked, but our Two-Bedroom Executive Suites are available at ₦85,000/night.',
      hotel_name: 'Dela Luxury Apartments',
    },
  },
};

export function getTemplateRegistryEntry(
  key: string,
): NotificationTemplateRegistryItem | null {
  return Object.hasOwn(TEMPLATE_REGISTRY, key) ? TEMPLATE_REGISTRY[key] : null;
}

export function listTemplateRegistry(): NotificationTemplateRegistryItem[] {
  return Object.values(TEMPLATE_REGISTRY);
}

/**
 * Extracts all {{placeholder}} tokens from a string.
 */
export function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{\{([a-zA-Z0-9_]+)\}\}/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.slice(2, -2).trim())));
}

/**
 * Validates body and subject placeholders against registry definition.
 */
export function validateTemplateVariables(
  key: string,
  body: string,
  subject?: string | null,
): { valid: boolean; errors: string[] } {
  const entry = getTemplateRegistryEntry(key);
  if (!entry) {
    return { valid: false, errors: [`Unknown template key: "${key}"`] };
  }

  const errors: string[] = [];
  const textToCheck = `${subject ?? ''} ${body}`;
  const found = extractPlaceholders(textToCheck);

  // Check for unknown placeholders
  for (const ph of found) {
    if (!entry.allowedPlaceholders.includes(ph)) {
      errors.push(
        `Unknown placeholder "{{${ph}}}". Allowed placeholders: ${entry.allowedPlaceholders.map((p) => `{{${p}}}`).join(', ')}`,
      );
    }
  }

  // Check for missing required placeholders
  for (const req of entry.requiredPlaceholders) {
    if (!found.includes(req)) {
      errors.push(`Missing required placeholder "{{${req}}}"`);
    }
  }

  if (subject && /[\r\n]/.test(subject)) {
    errors.push('Subject cannot contain newline or carriage return characters');
  }

  if (body.length > 10000) {
    errors.push(
      `Body exceeds maximum allowed length of 10,000 characters (current: ${body.length})`,
    );
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Resolves placeholders in text safely with provided variable dictionary.
 */
export function resolvePlaceholders(
  text: string,
  variables: Record<string, string>,
): string {
  return text.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_, placeholder) => {
    return variables[placeholder] !== undefined
      ? String(variables[placeholder])
      : `{{${placeholder}}}`;
  });
}
