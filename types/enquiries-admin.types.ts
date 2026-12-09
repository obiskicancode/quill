export type EnquiryStatus = 'new' | 'replied' | 'converted' | 'closed' | 'spam';

export type EnquiryType =
  | 'booking_enquiry'
  | 'general'
  | 'group_booking'
  | 'event_conference'
  | 'corporate'
  | 'complaint_feedback';

export interface StaffOption {
  id: string;
  name: string;
  role: string;
}

export interface EnquiryListItemDTO {
  id: string;
  type: EnquiryType;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  checkIn: string | null;
  checkOut: string | null;
  guests: number | null;
  roomTypeInterest: string | null;
  status: EnquiryStatus;
  isSpam: boolean;
  isOverdue: boolean;
  readAt: string | null;
  assignedTo: StaffOption | null;
  duplicateCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryTabCounts {
  new: number;
  replied: number;
  converted: number;
  closed: number;
  all: number;
  spam: number;
}

export interface EnquiryListResponse {
  items: EnquiryListItemDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: EnquiryTabCounts;
}

export interface EnquiryTimelineItem {
  id: string;
  kind: 'original' | 'reply' | 'note' | 'status_change';
  createdAt: string;
  authorName: string | null;
  authorRole: string | null;
  channel?: 'email' | 'whatsapp' | null;
  deliveryStatus?:
    'sent' | 'queued' | 'submitted' | 'processing' | 'failed' | null;
  body: string;
  isStaffOnly: boolean;
}

export interface RelatedEnquiryItem {
  id: string;
  subject: string | null;
  type: EnquiryType;
  status: EnquiryStatus;
  createdAt: string;
}

export interface RelatedReservationItem {
  id: string;
  reference: string;
  status: string;
  checkIn: string;
  checkOut: string;
  totalMinor: number;
}

export interface ConvertedReservationSummary {
  id: string;
  reference: string;
  status: string;
  checkIn: string;
  checkOut: string;
  roomTypeName: string;
}

export interface EnquiryDetailDTO {
  id: string;
  type: EnquiryType;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  checkIn: string | null;
  checkOut: string | null;
  nights: number | null;
  guests: number | null;
  roomTypeInterest: string | null;
  status: EnquiryStatus;
  isSpam: boolean;
  isOverdue: boolean;
  readAt: string | null;
  source: string | null;
  ipAddress: string | null;
  assignedTo: StaffOption | null;
  reservationId: string | null;
  convertedReservation: ConvertedReservationSummary | null;
  createdAt: string;
  updatedAt: string;
  timeline: EnquiryTimelineItem[];
  relatedEnquiries: RelatedEnquiryItem[];
  relatedReservations: RelatedReservationItem[];
}

export interface EnquiryAvailabilityRoomAlternative {
  id: string;
  name: string;
  isAvailable: boolean;
  unitsFree: number;
  totalNaira: string;
}

export interface EnquiryAvailabilityDateSuggestion {
  checkIn: string;
  checkOut: string;
  isAvailable: boolean;
  unitsFree: number;
  totalNaira: string;
}

export interface EnquiryAvailabilityDTO {
  isAvailable: boolean;
  unitsFree: number;
  totalNaira: string | null;
  preferredRoomTypeName: string | null;
  checkedAt: string;
  alternatives: EnquiryAvailabilityRoomAlternative[];
  dateSuggestions: EnquiryAvailabilityDateSuggestion[];
  errorMessage: string | null;
}

export interface EnquiryNeighborsDTO {
  previousId: string | null;
  nextId: string | null;
  currentPosition: number;
  totalCount: number;
}

export interface EnquiryFilterState {
  q: string;
  type: string[];
  assignedTo: string;
  from: string;
  to: string;
  checkInFrom: string;
  checkInTo: string;
  overdue: boolean;
}
