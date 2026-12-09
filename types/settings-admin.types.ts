import type { z } from 'zod';

import type { HotelSettings } from '@/db/types';
import type {
  CancellationSettingsFormSchema,
  ContactSettingsFormSchema,
  GeneralSettingsFormSchema,
  PaymentsSettingsFormSchema,
  PricingSettingsFormSchema,
  StayRulesFormSchema,
  TrackingSettingsFormSchema,
} from '@/schemas/settings-admin.schema';

export type {
  BankAccount,
  HotelSettings,
  NotificationLog,
  NotificationRecipient,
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

/** JSON API timestamps are ISO strings; database row types remain in db/types.ts. */
export type AdminHotelSettings = Omit<HotelSettings, 'updatedAt'> & {
  updatedAt: string;
};

export type GeneralSettingsFormInput = z.input<
  typeof GeneralSettingsFormSchema
>;
export type GeneralSettingsFormOutput = z.output<
  typeof GeneralSettingsFormSchema
>;
export type ContactSettingsFormInput = z.input<
  typeof ContactSettingsFormSchema
>;
export type ContactSettingsFormOutput = z.output<
  typeof ContactSettingsFormSchema
>;
export type StayRulesFormInput = z.input<typeof StayRulesFormSchema>;
export type StayRulesFormOutput = z.output<typeof StayRulesFormSchema>;
export type PricingSettingsFormInput = z.input<
  typeof PricingSettingsFormSchema
>;
export type PricingSettingsFormOutput = z.output<
  typeof PricingSettingsFormSchema
>;
export type PaymentsSettingsFormInput = z.input<
  typeof PaymentsSettingsFormSchema
>;
export type PaymentsSettingsFormOutput = z.output<
  typeof PaymentsSettingsFormSchema
>;
export type CancellationSettingsFormInput = z.input<
  typeof CancellationSettingsFormSchema
>;
export type CancellationSettingsFormOutput = z.output<
  typeof CancellationSettingsFormSchema
>;
export type TrackingSettingsFormInput = z.input<
  typeof TrackingSettingsFormSchema
>;
export type TrackingSettingsFormOutput = z.output<
  typeof TrackingSettingsFormSchema
>;

export interface NotificationTemplateTestResult {
  recipient: string;
}
export interface AdminSettingsData extends AdminSettingsOverviewResponse {
  paymentProvider: import('@/types/checkout.types').PaymentProvider;
}
