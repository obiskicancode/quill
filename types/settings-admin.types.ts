import type { HotelSettings } from '@/db/types';

export type {
  BankAccount,
  HotelSettings,
  NotificationLog,
  NotificationRecipient,
  NotificationTemplate,
  SocialLink,
} from '@/db/types';

export type SettingsSectionKey =
  | 'general'
  | 'contact'
  | 'stay-rules'
  | 'pricing'
  | 'payments'
  | 'cancellation'
  | 'tracking';

export interface GoLiveChecklistItem {
  id: string;
  label: string;
  isReady: boolean;
  fixHref: string;
  fixLabel: string;
  details?: string;
}

export interface GoLiveChecklistResult {
  readyCount: number;
  totalCount: number;
  isFullyReady: boolean;
  items: GoLiveChecklistItem[];
}

export interface SectionSummary {
  key: SettingsSectionKey;
  title: string;
  description: string;
  summary: string;
  href: string;
}

export interface AdminSettingsOverviewResponse {
  settings: AdminHotelSettings;
  checklist: GoLiveChecklistResult;
  sections: SectionSummary[];
}

export interface PricingWorkedExampleInput {
  sampleNights: number;
  samplePricePerNightMinor: number;
  taxBps: number;
  serviceChargeBps: number;
  priceDisplayIncludesTax: boolean;
  otherLevy?: { label: string; amountMinor: number } | null;
}

export interface PricingWorkedExampleResult {
  nights: number;
  pricePerNightMinor: number;
  subtotalMinor: number;
  serviceChargeMinor: number;
  serviceChargePercent: number;
  taxMinor: number;
  taxPercent: number;
  taxIncluded: boolean;
  levyMinor: number;
  levyLabel: string | null;
  totalMinor: number;
}

export interface CancellationWorkedExampleInput {
  policyType: 'flexible' | 'moderate' | 'strict' | 'non_refundable' | 'custom';
  freeCancellationHours: number;
  refundBpsAfterWindow: number;
  samplePaidMinor?: number;
}

export interface CancellationDayExample {
  daysAhead: number;
  checkInDate: string;
  deadlineDisplay: string;
  inFreeWindow: boolean;
  refundMinor: number;
  retainedMinor: number;
  ruleExplanation: string;
}

export interface CancellationWorkedExampleResult {
  policyType: string;
  freeCancellationHours: number;
  refundPercentAfterWindow: number;
  samplePaidMinor: number;
  examples: CancellationDayExample[];
  plainSummary: string;
}

export interface ProviderConnectionStatus {
  provider: 'paystack' | 'flutterwave' | 'stripe';
  configured: boolean;
  mode: 'live' | 'test' | 'not_configured';
  message: string;
}

export interface NotificationTemplateRegistryItem {
  key: string;
  name: string;
  group: 'guest_booking' | 'guest_payment' | 'staff_alert' | 'enquiry_reply';
  channel: 'email' | 'whatsapp' | 'sms';
  isMandatory: boolean; // cannot be disabled
  allowedPlaceholders: readonly string[];
  requiredPlaceholders: readonly string[];
  defaultSubject?: string;
  defaultBody: string;
  sampleVariables: Record<string, string>;
}

export interface NotificationTemplateViewItem {
  id?: string;
  key: string;
  name: string;
  channel: 'email' | 'whatsapp' | 'sms';
  group: 'guest_booking' | 'guest_payment' | 'staff_alert' | 'enquiry_reply';
  subject?: string | null;
  body: string;
  isCustomized: boolean;
  isActive: boolean;
  isMandatory: boolean;
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export interface RecipientDTO {
  id: string;
  channel: 'email' | 'whatsapp' | 'sms';
  destination: string;
  label?: string | null;
  receivesBookings: boolean;
  receivesEnquiries: boolean;
  isActive: boolean;
}

export interface DeliveryLogFilter {
  status?: string;
  templateKey?: string;
  channel?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}

export interface GoLiveStats {
  activeRoomTypesWithCoverPhotoCount: number;
  onlineProviderConnected: boolean;
  activeBankAccountsCount: number;
  policiesPublished: boolean;
  activeAlertEmailRecipientsCount: number;
  lastTestEmailSentWithin30Days: boolean;
}

export interface SendMessagePayload {
  to: string;
  subject?: string;
  body: string;
  reservationId?: string;
  templateKey?: string;
  dedupeKey?: string;
}

export interface SendResult {
  ok: boolean;
  messageId?: string;
  status: 'queued' | 'sent' | 'not_connected' | 'failed';
  error?: string;
}

export interface NotificationChannelProvider {
  channel: 'email' | 'whatsapp' | 'sms';
  isConnected(): boolean;
  getStatusDescription(): string;
  send(payload: SendMessagePayload): Promise<SendResult>;
}

/** JSON API timestamps are ISO strings; database row types remain in db/types.ts. */
export type AdminHotelSettings = Omit<HotelSettings, 'updatedAt'> & {
  updatedAt: string;
};
