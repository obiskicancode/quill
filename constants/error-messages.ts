import { formatMinor } from '@/lib/format';

export const ERROR_MESSAGES = {
  // General errors and UI fallbacks
  CHANGES_NOT_SAVED: "Your changes weren't saved.",
  COULD_NOT_COMPLETE_ACTION: "We couldn't complete that action. Try again.",
  COULD_NOT_SAVE_CHANGES: 'We could not save your changes. Please try again.',
  COULD_NOT_SEND_REQUEST: "We couldn't send the request. Try again.",
  DELETE_ERROR: 'Delete error',
  DELETE_FAILED: 'Delete failed',
  DELETE_FAILED_2: 'Delete failed.',
  ERROR: 'Error',
  FAILED_TO_COMPLETE_ACTION: 'Action failed. Please try again.',
  FAILED_TO_PERSIST_ORDER: 'Failed to persist order.',
  FAILED_TO_SAVE: "We couldn't save. Please try again.",
  FAILED_TO_UPDATE_STATUS: 'Failed to update status.',
  PROCESSING_FAILED: 'Processing failed',
  REORDER_ERROR: 'Reorder error',
  SAVE_FAILED: 'Save Failed',
  SAVE_FAILED_2: 'Save failed',
  SECTION_LOAD_FAILED: (label: string) => `We couldn't load ${label}`,
  SOMETHING_WENT_WRONG: 'Something went wrong. Please try again.',
  SOMETHING_WENT_WRONG_SHORT: 'Something went wrong.',
  SOMETHING_WENT_WRONG_TITLE: 'Something went wrong',
  THE_ACTION_COULD_NOT_BE_RUN: 'The action could not be run.',
  UNEXPECTED_ERROR: 'Something unexpected happened. Please try again.',
  UNEXPECTED_SERVER_ERROR: 'Unexpected server error',
  UPDATE_FAILED: 'Update failed',
  USECONFIRM_MUST_BE_USED_INSIDE_CONFIRMPROVIDER:
    'useConfirm must be used inside <ConfirmProvider>.',
  USEDRAWER_MUST_BE_USED_WITHIN_A_DRAWER:
    'useDrawer must be used within a Drawer.',
  USESIDEBAR_MUST_BE_USED_WITHIN_A_SIDEBARPROVIDER:
    'useSidebar must be used within a SidebarProvider.',

  // Guest details and form validation
  ADULT_REQUIRED: 'Add at least one adult.',
  ADULTS_INVALID: 'Enter the number of adults as a whole number.',
  AMOUNT_POSITIVE: 'Enter an amount greater than zero.',
  ARRIVAL_REQUIRED: 'Choose roughly when you will arrive.',
  AT_LEAST_ONE_ADULT_REQUIRED: 'Add at least one adult to the booking.',
  CHILDREN_INVALID: 'Enter the number of children as a whole number.',
  COUNTRY_REQUIRED: 'Choose your country.',
  EMAIL_ADDRESS_CANNOT_CONTAIN_CARRIAGE_RETURN_OR_NEWLINE_CHARACTERS:
    'Email address cannot contain carriage return or newline characters',
  EMAIL_INVALID: 'Enter a valid email address, like name@example.com.',
  EMAIL_REQUIRED: 'Enter your email address.',
  END_DATE_AFTER_START: 'The end date must be after the start date.',
  END_DATE_ON_OR_AFTER_START:
    'The end date must be on or after the start date.',
  ENTER_A_VALID_PHONE_NUMBER_FIRST: 'Enter a valid phone number first.',
  FIRST_LAST_NAME_REQUIRED: 'Enter your first and last name.',
  FIRST_NAME_REQUIRED: 'Enter the first name.',
  FULL_NAME_REQUIRED: 'Enter your full name.',
  GUEST_NAME_IS_REQUIRED: 'Guest name is required',
  GUEST_REQUIRED: 'Add at least one guest.',
  GUESTS_INVALID: 'Enter the number of guests as a whole number.',
  INVALID_EMAIL_ADDRESS: 'Enter a valid email address.',
  INVALID_NIGERIAN_PHONE:
    "Enter a valid phone number, including the country code if it isn't a Nigerian number.",
  INVALID_PERCENTAGE: 'Enter a valid percentage.',
  INVALID_PHONE:
    "Enter a valid phone number. Include the country code if it isn't from your selected country.",
  INVALID_WHATSAPP_NUMBER: 'Invalid WhatsApp Number',
  LAST_NAME_REQUIRED: 'Enter the last name.',
  MUST_BE_A_VALID_E_164_PHONE_NUMBER_E_G_2348012345678:
    'Must be a valid E.164 phone number (e.g. +2348012345678)',
  MUST_BE_A_VALID_EMAIL_ADDRESS_WITHOUT_NEWLINE_CHARACTERS:
    'Must be a valid email address without newline characters',
  NAME_IS_REQUIRED: 'Name is required',
  NAME_MIN_TWO: 'Enter a name of at least 2 characters.',
  NAME_REQUIRED: 'Enter your name.',
  NAME_TOO_LONG: 'Keep your name under 100 characters.',
  NOTE_TOO_LONG: 'Keep your note under 300 characters.',
  NOTES_TOO_LONG: 'Keep notes under 1,000 characters.',
  PHONE_INVALID: 'Enter a valid phone number.',
  PHONE_REQUIRED: 'Enter a phone number we can reach you on WhatsApp.',
  PHONE_TOO_LONG: 'That phone number is too long.',
  PLEASE_ENTER_A_VALID_EMAIL_ADDRESS: 'Please enter a valid email address',
  REASON_REQUIRED: 'Add a reason.',
  SELECT_AT_LEAST_ONE_ROOM: 'Select at least one room.',
  SELECT_AT_LEAST_ONE_ROOM_PLEASE: 'Please select at least one room.',
  START_END_DATES_REQUIRED: 'Choose a start and end date.',
  SUBJECT_CANNOT_CONTAIN_NEWLINES: 'Subject cannot contain newlines',
  TERMS_ACCEPTANCE_REQUIRED:
    'Accept the Terms, Privacy Policy, and Cancellation Policy to continue.',
  VALID_POSITIVE_VERIFIED_AMOUNT:
    'Enter the amount you verified. It must be greater than zero.',

  // Notifications, templates and recipients
  A_CONFIRMATION_NOTIFICATION_FAILED_TO_DELIVER:
    'A confirmation notification failed to deliver.',
  CANNOT_DEACTIVATE_OR_CHANGE_THIS_RECIPIENT_QUILL_APARTMENTS_REQUIRES_AT_LEAST_ONE_ACTIVE_EMAIL_RECIPIENT_TO:
    'Cannot deactivate or change this recipient. Quill Apartments requires at least one active email recipient to receive new booking alerts.',
  CANNOT_REMOVE_THIS_RECIPIENT_QUILL_APARTMENTS_REQUIRES_AT_LEAST_ONE_ACTIVE_EMAIL_RECIPIENT_TO_RECEIVE_NEW:
    'Cannot remove this recipient. Quill Apartments requires at least one active email recipient to receive new booking alerts.',
  CONFIRMATION_NOTIFICATION_FAILED_TO_DELIVER:
    'Confirmation notification failed to deliver.',
  COULD_NOT_QUEUE_REFUND_ISSUED_EMAIL: 'Could not queue refund issued email',
  COULD_NOT_QUEUE_SECURITY_ALERT_EMAIL: 'Could not queue security alert email',
  COULD_NOT_RECORD_PASSWORD_RESET_NOTIFICATION:
    'Could not record password reset notification',
  COULD_NOT_RECORD_STAFF_INVITATION_NOTIFICATION:
    'Could not record staff invitation notification',
  COULD_NOT_SEND_EMAIL: "We couldn't send the email. Please try again.",
  DESTINATION_IS_REQUIRED: 'Destination is required',
  EVENT_TYPE_AND_STATUS_MISMATCH: 'Event type and status mismatch',
  FAILED_TO_DELETE_RECIPIENT: 'Failed to delete recipient.',
  FAILED_TO_PROCESS_BULK_RETRY: 'Failed to process bulk retry.',
  FAILED_TO_RESEND_CONFIRMATION:
    "We couldn't resend confirmation email. Please try again.",
  FAILED_TO_RESEND_NOTIFICATION:
    "We couldn't resend notification. Please try again.",
  FAILED_TO_SAVE_RECIPIENT: 'Failed to save recipient.',
  FAILED_TO_TRIGGER_TEST_ALERT: 'Failed to trigger test alert.',
  MISSING_NOTIFICATION_VARIABLE: (name: string) =>
    `Missing notification variable: ${name}`,
  NO_RETRY_ELIGIBLE_FAILED_NOTIFICATIONS_FOUND_MATCHING_CURRENT_FILTERS:
    'No retry-eligible failed notifications found matching current filters.',
  NOTIFICATION_BOOKING_IS_UNAVAILABLE: 'Notification booking is unavailable',
  NOTIFICATION_CODE_OR_REQUIRED_VARIABLES_ARE_MISSING_INSPECT_THE_NOTIFICATION_RECORD:
    'Notification code or required variables are missing; inspect the notification record',
  NOTIFICATION_COULD_NOT_BE_QUEUED_FOR_RETRY:
    'Notification could not be queued for retry.',
  NOTIFICATION_FAILED: 'Notification failed',
  NOTIFICATION_FROM_IS_MISSING:
    'Set NOTIFICATION_FROM to an authorized email sender',
  NOTIFICATION_LOG_ENTRY_NOT_FOUND: 'Notification log entry not found',
  NOTIFICATION_RECIPIENT_ALREADY_EXISTS: (
    templateKey: string,
    destination: string,
  ) => `A recipient for ${templateKey} (${destination}) already exists.`,
  NOTIFICATION_RECIPIENT_NOT_FOUND: 'Notification recipient not found',
  NOTIFICATION_SERVICE_CONFIGURATION_IS_MISSING_OR_CONTAINS_PLACEHOLDERS:
    'Notification service configuration is missing or contains placeholders',
  NOTIFICATION_SERVICE_IDENTITY_MISMATCH:
    'Notification service identity mismatch',
  NOTIFICATION_SERVICE_REQUEST_FAILED: 'Notification service request failed',
  NOTIFICATION_SERVICE_SETUP_IS_REQUIRED_CONTACT_YOUR_DEPLOYMENT_ADMINISTRATOR:
    'Notification service setup is required. Contact your deployment administrator.',
  NOTIFICATION_SERVICE_STATUS: (status: number) =>
    `Notification service returned ${status}`,
  NOTIFICATION_TEMPLATE_CODE_IS_NOT_REGISTERED:
    'Notification template code is not registered',
  NOTIFICATION_VARIABLES_ARE_MISSING: 'Notification variables are missing',
  PLEASE_WAIT_30_SECONDS_BEFORE_SENDING_ANOTHER_TEST_ALERT_TO_THIS_RECIPIENT:
    'Please wait 30 seconds before sending another test alert to this recipient.',
  PLEASE_WAIT_30_SECONDS_BEFORE_SENDING_ANOTHER_TEST_EMAIL:
    'Please wait 30 seconds before sending another test email.',
  RECIPIENT_NOT_FOUND: 'Recipient not found',
  TEMPLATE_UNAVAILABLE_COMPLETE_THE_NOTIFICATION_SERVICE_SETUP_AND_CREATE_THIS_TEMPLATE:
    'Template unavailable. Complete the notification service setup and create this template.',
  TEMPLATE_UNAVAILABLE_FROM_THE_NOTIFICATION_SERVICE:
    'Template unavailable from the notification service',
  TEST_COULD_NOT_BE_QUEUED: 'Test could not be queued',
  UNKNOWN_NOTIFICATION_REQUEST: 'Unknown notification request',
  UNKNOWN_NOTIFICATION_TEMPLATE: 'Unknown notification template',
  VALID_RECIPIENT_EMAIL: 'Enter a valid email address for the recipient.',
  VALID_RECIPIENT_EMAIL_REQUIRED: 'Enter a valid recipient email address.',
  WHATSAPP_AND_SMS_DIRECT_SENDING_IS_NOT_CONNECTED_TEST_ALERTS_CAN_ONLY_BE_SENT_TO_EMAIL_CHANNELS:
    'WhatsApp and SMS direct sending is not connected. Test alerts can only be sent to email channels.',
  WORKER_QUEUES_MUST_CONTAIN_UNIQUE_QUEUE_KEYS_NOTIFICATIONS_REFUNDS_PAYMENTS_LIFECYCLE:
    'WORKER_QUEUES must contain unique queue keys: notifications,refunds,payments,lifecycle',

  // Network, rate limits and request validation
  AT_LEAST_ONE_ITEM_IS_REQUIRED_TO_REORDER:
    'At least one item is required to reorder',
  BOOKING_RATE_LIMITED:
    'Too many attempts. Please wait a minute and try again.',
  CONTACT_RATE_LIMITED:
    'Please wait a few minutes before sending another message.',
  COULD_NOT_CONNECT_TO_SERVER: 'Could not connect to server.',
  COULD_NOT_CONTACT_SERVER: 'Could not contact server.',
  COULD_NOT_REACH_GATEWAY:
    "We couldn't check the payment gateway. Please try again.",
  COULD_NOT_REACH_SERVER: "We couldn't reach the server. Please try again.",
  COULD_NOT_REACH_SERVER_CANCEL_UNKNOWN:
    "We couldn't reach the server, so we don't know if the cancellation went through. Trying again is safe: it will not cancel twice or refund twice. Please try again.",
  COULD_NOT_REACH_SERVER_CHANGE_UNKNOWN:
    "We couldn't reach the server, so we don't know if the change went through. Trying again is safe: it will not change your dates twice. Please try again.",
  COULD_NOT_REACH_SERVER_CONNECTION:
    "We couldn't reach the server. Check your connection and try again.",
  COULD_NOT_REACH_SERVER_SAVE_UNKNOWN:
    "We couldn't reach the server, so we don't know if your changes were saved. Trying again is safe. Please try again.",
  COULD_NOT_REACH_SERVER_UNKNOWN_OUTCOME:
    "We couldn't reach the server, so we don't know if that went through. Please try again.",
  DUPLICATE_IDS_ARE_NOT_ALLOWED: 'Duplicate IDs are not allowed',
  ERROR_REPORT_IS_TOO_LARGE: 'Error report is too large.',
  IDEMPOTENCY_KEY_REQUIRED: 'Please refresh the page and try again.',
  INVALID_CANCELLATION_DATA: 'Check the cancellation details and try again.',
  INVALID_DETAILS: 'Check the details and try again.',
  INVALID_ERROR_REPORT: 'Invalid error report.',
  INVALID_FILTER_QUERY: 'Invalid filter query',
  INVALID_INPUT: "Some details aren't valid. Please check them and try again.",
  INVALID_JSON_BODY: "We couldn't read that request. Please try again.",
  INVALID_JSON_INPUT: 'Invalid JSON input',
  INVALID_JSON_PAYLOAD: 'Invalid JSON payload',
  INVALID_ORIGIN: 'Invalid origin.',
  INVALID_PARAMETERS:
    "Some request details aren't valid. Please check them and try again.",
  INVALID_QUERY_PARAMETERS:
    "Some filters aren't valid. Please adjust them and try again.",
  INVALID_QUERY_PARAMETERS_2: 'Invalid query parameters',
  INVALID_REJECTION_PAYLOAD: 'Check the rejection details and try again.',
  INVALID_REORDER_PAYLOAD: 'Invalid reorder payload',
  INVALID_RESEND_PARAMETERS: 'Check the email address and try again.',
  INVALID_ROOM_DATA: 'Check the room details and try again.',
  INVALID_UPDATE_DATA: 'Invalid update data',
  INVALID_VERIFICATION_PAYLOAD: 'Check the verification details and try again.',
  NETWORK_ERROR: 'Network error',
  RATE_LIMITED: 'Too many requests. Please wait a moment.',
  REFERENCE_REQUIRED: 'Enter a reference.',
  REQUEST_IN_PROGRESS:
    'This request is already being processed. Please wait a moment and try again.',
  REQUEST_MISSING_DETAILS:
    'Some details are missing. Please check the form and try again.',
  REQUEST_REJECTED: "We couldn't process that request. Please try again.",
  REQUESTS_TOO_LONG: (max: number) =>
    `Keep requests under ${max.toLocaleString('en-NG')} characters.`,
  THE_REQUEST_COULD_NOT_BE_COMPLETED: 'The request could not be completed.',
  THIS_REQUEST_KEY_WAS_ALREADY_USED_FOR_DIFFERENT_DETAILS:
    'This request key was already used for different details.',
  TOO_MANY_REQUESTS: 'Too many requests.',
  VALIDATION_ERROR: 'Validation error',
  VALIDATION_FAILED: 'Validation failed',
  VERSION_CONFLICT_IDEMPOTENCY_KEY_WAS_USED_FOR_ANOTHER_REQUEST:
    'VERSION_CONFLICT: Idempotency key was used for another request.',
  VERSION_CONFLICT_REQUEST_IS_IN_PROGRESS:
    'VERSION_CONFLICT: Request is in progress.',
  VERSION_REQUIRED: 'Refresh the page and try again.',

  // Uploads, receipts and storage
  BRAND_UPLOAD_STORAGE_IS_UNAVAILABLE: 'Brand upload storage is unavailable.',
  CHOOSE_RECEIPT: 'Choose a receipt to upload.',
  CHOOSE_TRANSFER_RECEIPT: 'Choose your transfer receipt to upload.',
  COULD_NOT_UPLOAD_RECEIPT: "We couldn't upload the receipt. Please try again.",
  EACH_UPLOAD_PURPOSE_MUST_USE_A_SEPARATE_ORACLE_BUCKET:
    'Each upload purpose must use a separate Oracle bucket.',
  EVERY_UPLOAD_MUST_BE_A_FILE: 'Every upload must be a file.',
  FILE_SIZE_LIMIT: (maxMb: number) => `File exceeds size limit of ${maxMb} MB`,
  INVALID_MULTIPART_UPLOAD: 'Invalid multipart upload',
  INVALID_UPLOAD_KEY: 'Invalid upload key.',
  LOCAL_UPLOADS_ARE_ONLY_AVAILABLE_IN_DEVELOPMENT:
    'Local uploads are only available in development.',
  NO_FILE_UPLOADED: 'No file uploaded',
  NO_FILES_WERE_UPLOADED: 'No files were uploaded.',
  ORACLE_STORAGE_IS_NOT_CONFIGURED: 'Oracle storage is not configured.',
  ORACLE_STORAGE_IS_NOT_CONFIGURED_FOR_THIS_UPLOAD:
    'Oracle storage is not configured for this upload.',
  PRIVATE_RECEIPTS_HAVE_NO_PUBLIC_URL: 'Private receipts have no public URL.',
  PROOF_EMPTY: 'That file is empty. Choose another.',
  PROOF_STORAGE_NOT_CONFIGURED:
    "Receipt uploads aren't available right now. Please email the receipt to us.",
  PROOF_TOO_LARGE: (maxMb: number) =>
    `The file is too large. Keep it under ${maxMb} MB.`,
  PROOF_TYPE_INVALID: 'Upload a JPG, PNG, WebP or PDF file.',
  PUBLIC_STORAGE_IS_NOT_CONFIGURED: 'Public storage is not configured.',
  RECEIPT_NOT_FOUND: 'Receipt not found.',
  RECEIPT_STORAGE_FAILED: "We couldn't store the receipt. Please try again.",
  RECEIPT_STORAGE_IS_UNAVAILABLE: 'Receipt storage is unavailable.',
  RECEIPT_UPLOADS_UNAVAILABLE:
    'Receipt uploads are temporarily unavailable. Please email it to us.',
  STORAGE_OBJECT_IS_EMPTY: 'Storage object is empty.',
  STORAGE_PROVIDER_ADAPTER_MISSING: (_id: string) =>
    "Receipt uploads aren't available right now. Please email the receipt to us.",
  THE_RECEIPT_IMAGE_IS_INVALID_OR_CORRUPTED:
    'The receipt image is invalid or corrupted.',
  UPLOAD_ERROR: 'Upload error',
  UPLOAD_FAILED: 'Upload failed',
  UPLOAD_STORAGE_UNCONFIGURED: (purpose: string) =>
    `Upload storage is not configured for ${purpose}.`,

  // Stay dates, availability and pricing
  A_PRICING_QUOTE_IS_REQUIRED: 'A pricing quote is required.',
  A_ROOM_TYPE_AND_STAY_DATES_ARE_REQUIRED:
    'A room type and stay dates are required.',
  A_STAY_IS_REQUIRED_TO_CHECK_AVAILABILITY:
    'A stay is required to check availability.',
  A_VALID_STAY_IS_REQUIRED_TO_LOAD_A_QUOTE:
    'A valid stay is required to load a quote.',
  AVAILABILITY_SERVICE_UNAVAILABLE: 'Availability service unavailable',
  AVAILABILITY_UNAVAILABLE:
    "We couldn't check availability right now. Please try again.",
  BOOKING_WINDOW: (days: number) =>
    `We take bookings up to ${days} days ahead. Choose an earlier date.`,
  CALCULATION_ERROR: "We couldn't calculate that. Please check the details.",
  CHECK_GUEST_COUNT: 'Choose the right number of guests.',
  CHECK_PRICE_AVAILABILITY_FIRST: 'Check the price and availability first.',
  CHECK_STAY_DETAILS: 'Please check the stay details and try again.',
  CHECKIN_IN_PAST: "Check-in can't be in the past.",
  CHECKIN_IN_PAST_LATER_DATE:
    "Check-in can't be in the past. Choose a later date.",
  CHECKOUT_AFTER_CHECKIN: 'Check-out must be after check-in.',
  CHECKOUT_AFTER_CHECKIN_NEW_DATES:
    'Check-out must be after check-in. Choose new dates.',
  CHILDREN_CANNOT_BE_ACCOMMODATED_AT_THIS_PROPERTY:
    'Children cannot be accommodated at this property.',
  CHOOSE_CHECKOUT_OR_CLEAR: 'Choose a check-out date, or clear the dates.',
  CHOOSE_DATES: 'Choose your dates.',
  CHOOSE_VALID_DATES: 'Choose a valid check-in and check-out date.',
  COULD_NOT_CHECK_AVAILABILITY:
    "We couldn't check availability. Please try again.",
  COULD_NOT_RECHECK_AVAILABILITY:
    "We couldn't re-check availability. Please try again.",
  COULD_NOT_UPDATE_PRICE: "We couldn't update your price. Please try again.",
  CURRENT_DATES: 'Those are your current dates. Choose different dates.',
  DATE_FORMAT_REQUIRED: 'Enter a valid date in YYYY-MM-DD format.',
  EXTRA_BED_REQUIRED: (guests: number, bedPrice: string) =>
    `${guests} guests need the extra bed (${bedPrice}). Add it, or reduce the number of guests.`,
  FAILED_TO_QUERY_AVAILABILITY:
    "We couldn't query room availability. Please try again.",
  FAILED_TO_QUOTE_DATES: "We couldn't quote stay dates. Please try again.",
  FAILED_TO_QUOTE_STAY_CHANGE:
    "We couldn't quote stay change. Please try again.",
  GROUP_UNAVAILABLE: "This room can't take your group for these dates.",
  HOTEL_TIME_CANNOT_BE_RESOLVED: 'Hotel time cannot be resolved',
  INVALID_CALENDAR_DATE: 'Invalid calendar date.',
  INVALID_CALENDAR_RANGE: 'Invalid calendar range.',
  INVALID_DATE: 'Choose a valid date.',
  INVALID_DATE_CHANGE_PARAMETERS: 'Check the new dates and try again.',
  INVALID_DATE_FORMAT: 'Enter the date as YYYY-MM-DD.',
  INVALID_END_DATE_FORMAT: 'Choose a valid end date.',
  INVALID_HOTEL_DATE_TIME: 'Invalid hotel date/time',
  INVALID_OR_UNSUPPORTED_STAY_DATES: 'Invalid or unsupported stay dates.',
  INVALID_QUOTE_OR_PARAMS:
    "We couldn't calculate the quote. Please check the details.",
  INVALID_QUOTE_PARAMETERS: 'Check the dates and guests, then try again.',
  INVALID_START_DATE_FORMAT: 'Choose a valid start date.',
  MAX_NIGHTS: (maxNights: number) =>
    `The longest stay we take online is ${maxNights} nights. For longer stays, message us.`,
  MIN_NIGHTS: (minNights: number) =>
    `This room needs a stay of at least ${minNights} ${minNights === 1 ? 'night' : 'nights'}.`,
  MISSING_AVAILABILITY_PARAMETERS: 'Choose a room type and your dates.',
  NO_ROOMS_FOR_DATES: 'No rooms matched those dates.',
  NOT_AVAILABLE_FOR_DATES: "That room isn't available for these dates.",
  PRICE_CALCULATION_FAILED: "We couldn't calculate your price.",
  PRICE_CHANGED: 'The price has changed. Please review the new total.',
  PRICES_UNAVAILABLE: "Prices aren't available right now.",
  PRICING_QUOTE_CALCULATION_FAILED: (_status: string) =>
    "We couldn't calculate the price. Please try again.",
  PRICING_QUOTE_ERROR: (_status: string) =>
    "We couldn't calculate the price for those dates. Please try again.",
  PRICING_UNAVAILABLE:
    "We couldn't load the price right now. Please try again.",
  QUOTE_CHANGED_REVIEW:
    'The price or availability changed while you were deciding. Check the new details before you continue.',
  QUOTE_EXPIRED: 'That quote has expired. Choose your dates again.',
  QUOTE_NEW_STAY_FAILED: (_status: string) =>
    "We couldn't price the new dates. Please try again.",
  QUOTE_STALE:
    'The price or availability changed. Please review the new details.',
  ROOM_CAPACITY: (adults: number, children: number) =>
    `This room sleeps up to ${adults} adults and ${children} children.`,
  ROOM_CATEGORY_IS_UNAVAILABLE_FOR_THE_SELECTED_DATES:
    'Room category is unavailable for the selected dates.',
  ROOM_NOT_AVAILABLE_NEW_DATES:
    "That room isn't available for the new dates. Choose another room.",
  ROOM_UNAVAILABLE: "That room isn't available.",
  ROOM_UNAVAILABLE_DATES: 'That room is no longer available for these dates.',
  SAME_DAY_CUTOFF: (cutoff: string) =>
    `Same-day bookings close at ${cutoff}. Choose tomorrow or later.`,
  SELECT_AVAILABLE_ROOM: 'Choose an available room.',
  SELECT_VALID_STAY_AND_ROOM: 'Choose valid stay dates and an available room.',
  SELECTED_ROOM_NOT_AVAILABLE:
    "That room isn't available for the requested dates.",
  UNABLE_TO_COMPLETE_LIVE_RATE_CHECK: 'Unable to complete live rate check',

  // Checkout and reservation holds
  CONFIRMATION_EXPIRED_HOLD:
    "Confirmation can't be resent for an expired hold.",
  COULD_NOT_OPEN_CHECKOUT: "We couldn't open checkout. Please try again.",
  FIVE_MINUTES_LEFT: 'Five minutes left on your hold.',
  HOLD_ENDED_ROOM: 'The hold on your room has ended.',
  HOLD_ENDED_UNCHANGED:
    'The hold on your new dates has ended. Your current dates are unchanged.',
  HOLD_EXPIRED: 'The hold on this room has ended.',
  HOLD_EXPIRED_2: 'Hold expired',
  HOLD_EXPIRED_3: 'Hold expired.',
  HOLD_EXPIRED_ROOM: 'Your hold on this room has expired.',
  HOLD_EXPIRED_TITLE: 'Your hold on this room has expired',
  HOLD_NOT_EDITABLE:
    'This booking can no longer be changed because payment is already in progress.',
  RESERVATION_ALREADY_PROCESSING:
    'This reservation is already being processed.',
  TWO_MINUTES_LEFT: 'Two minutes left on your hold.',
  YOUR_HOLD_HAS_EXPIRED: 'Your hold has expired.',
  YOUR_HOLD_ON_THIS_ROOM_EXPIRED: 'Your hold on this room expired',

  // Guest booking access and changes
  A_BOOKING_REFERENCE_IS_REQUIRED: 'A booking reference is required.',
  BOOKING_CANNOT_CANCEL_ONLINE:
    "This booking can't be cancelled online anymore.",
  BOOKING_EMAIL_REQUIRED: 'Enter the email you booked with.',
  BOOKING_LOAD_FAILED: "We couldn't load your booking. Please try again.",
  BOOKING_NOT_CANCELLED_YET: "The booking hasn't been cancelled yet.",
  BOOKING_NOT_FOUND: "We couldn't find that booking.",
  BOOKING_REFERENCE_INVALID:
    'Enter the booking reference from your email, like QUILL-AB12CD.',
  BOOKING_STATUS_CHANGED:
    'Your booking status changed. The page has been updated.',
  CANCEL_ACKNOWLEDGEMENT_REQUIRED:
    'Please confirm that you understand this cannot be undone.',
  CANNOT_CANCEL_ONLINE: 'This booking cannot be cancelled online.',
  CHANGE_AWAITING_VERIFICATION:
    'This change is already waiting for verification.',
  CHANGE_WINDOW: (hours: number) =>
    `You can change dates online up to ${hours} hours before check-in.`,
  CHECK_FORM: 'Please check the highlighted details and try again.',
  CSRF_FAILED:
    'This request could not be verified. Reload the page and try again.',
  DATES_CANNOT_BE_USED: "Those dates can't be used.",
  DATES_CANNOT_CHANGE_ONLINE: "Dates can't be changed online.",
  DATES_CANNOT_CHANGE_ONLINE_TITLE: "Dates can't be changed online",
  DATES_NOT_CHANGED_YET: "Your dates haven't been changed yet.",
  ITEM_NOT_FOUND: "We couldn't find that item.",
  MAX_DATE_CHANGES: (count: number) =>
    `This booking has already been changed ${count} ${count === 1 ? 'time' : 'times'}, which is the most we allow online.`,
  NO_PENDING_DATE_CHANGE: 'There is no date change waiting for payment.',
  NOT_FOUND_BARE: "We couldn't find that.",
  ROOM_CANNOT_CHANGE_ONLINE: "This room can't be changed online.",
  ROOM_NOT_BOOKABLE_ONLINE: "That room can't be booked online.",
  ROOM_NOT_FOUND: "We couldn't find that room.",
  SEARCH_DATES_REQUIRED: 'Choose your check-in and check-out dates.',
  SECURITY_SESSION_ENDED:
    'Your session ended for security. Look up your booking again to continue.',
  SESSION_EXPIRED: 'Your session has ended. Please verify again.',
  SIGN_OUT_TO_END_SESSION: 'Use Sign out to end this session.',
  SIGNED_OUT_BOOKING: "You've signed out of this booking.",
  SOME_DETAILS_NEED_FIXING:
    'Some details need fixing. Please check the highlighted fields.',
  STAY_COMPLETE_NOTHING_TO_CANCEL:
    "This stay is already complete, so there's nothing to cancel.",
  THE_BOOKING_CHANGED_OR_IS_NO_LONGER_AVAILABLE_REFRESH_AND_TRY_AGAIN:
    'The booking changed or is no longer available. Refresh and try again.',
  VERIFY_BOOKING_FIRST: 'Verify your booking first.',
  VERIFY_BOOKING_TO_VIEW: 'Verify your booking to see it.',
  VERIFY_NOT_FOUND:
    "We couldn't find a booking with those details. Check the reference and email and try again.",
  VERIFY_TOO_MANY_ATTEMPTS:
    'Too many attempts. Please wait before trying again.',
  WAIT_FOR_EMAIL: 'Please wait before asking for another email.',

  // Reservations, arrivals and departures
  ALREADY_CHECKED_IN_EARLY_LEAVE:
    "You've already checked in. Please speak to reception if you need to leave early.",
  ASSOCIATED_RESERVATION_NOT_FOUND:
    "We couldn't find the reservation linked to that payment.",
  BACKDATE_REASON_REQUIRED: 'Add a reason for backdating this room block.',
  BOOKING_ALREADY_CANCELLED: 'This booking is already cancelled.',
  BOOKING_EXPIRED_CANNOT_CANCEL:
    "This booking expired because it wasn't paid in time, so there's nothing to cancel.",
  BULK_NO_SHOW_PARTIAL_FAILURE: (
    completed: number,
    total: number,
    failures: string,
  ) => `${completed} of ${total} marked. Still waiting: ${failures}`,
  CANCELLATION_OVERRIDE_REASON:
    'Add a reason for overriding the cancellation policy.',
  CANCELLATION_REASON_REQUIRED: 'Add a reason for the cancellation.',
  CANNOT_CANCEL_CHECKED_IN:
    "Checked-in stays can't be cancelled online. They must be completed through check-out.",
  CANNOT_CHANGE_DATES_ONLINE_STATUS:
    "Dates can't be changed online for a booking in this status.",
  CANNOT_CHANGE_DATES_PAST:
    "You can't change dates after the check-in date has passed.",
  CANNOT_CHANGE_DATES_STATUS:
    'Stay dates can only be changed for pending or confirmed bookings.',
  CANNOT_CHECK_IN_STATUS: (_status: string) =>
    "This reservation can't be checked in yet. Confirm it first.",
  CANNOT_CHECK_OUT_STATUS: (_status: string) =>
    "This reservation can't be checked out yet. The guest must be checked in first.",
  CANNOT_EDIT_INACTIVE_BOOKING: "You can't edit cancelled or expired bookings.",
  CHECK_IN_IS_ONLY_ALLOWED_ON_OR_AFTER_ARRIVAL:
    'Check-in is only allowed on or after arrival.',
  CHECKED_IN_MUST_CHECKOUT:
    'Checked-in stays must be completed through check-out.',
  CHECKIN_FAILED: "We couldn't check the guest in.",
  CHECKIN_ON_OR_AFTER_ARRIVAL:
    'Guests can only check in on or after the arrival date.',
  CHECKIN_PASSED: 'The check-in date has already passed.',
  CHECKIN_REQUIRED: 'Choose your check-in date.',
  CHECKIN_REQUIRES_CONFIRMATION:
    'The reservation must be confirmed before check-in.',
  CHECKIN_RESPONSE_INVALID:
    "We couldn't read the check-in response. Please try again.",
  CHECKOUT_FAILED: "We couldn't check the guest out.",
  CHECKOUT_REQUIRED: 'Choose your check-out date.',
  CHECKOUT_REQUIRES_CHECKIN: 'The guest must be checked in before check-out.',
  CHECKOUT_RESPONSE_INVALID:
    "We couldn't read the check-out response. Please try again.",
  DATES_ONLY_PENDING_CONFIRMED:
    'Dates can only be changed for pending or confirmed reservations.',
  DECLINE_REASON_REQUIRED: 'Add a reason for declining this reservation.',
  DETAILS_CANNOT_EDIT: "These details can't be edited.",
  DETAILS_CANNOT_EDIT_STATUS:
    "Details can't be edited for a booking in this status.",
  DISCOUNT_REASON_REQUIRED: 'Add a reason for the discount.',
  FAILED_TO_APPROVE_BOOKING: "We couldn't approve booking. Please try again.",
  FAILED_TO_CANCEL_RESERVATION:
    "We couldn't cancel reservation. Please try again.",
  FAILED_TO_CHANGE_DATES:
    "We couldn't change reservation dates. Please try again.",
  FAILED_TO_CHANGE_DATES_UI: "We couldn't change dates. Please try again.",
  FAILED_TO_CHECK_IN: "We couldn't check in reservation. Please try again.",
  FAILED_TO_CHECK_IN_WITH_REASON: (reason: string) =>
    `We couldn't check the guest in: ${reason}`,
  FAILED_TO_CHECK_OUT: "We couldn't check out reservation. Please try again.",
  FAILED_TO_CHECK_OUT_WITH_REASON: (reason: string) =>
    `We couldn't check the guest out: ${reason}`,
  FAILED_TO_CREATE_RESERVATION:
    "We couldn't create reservation. Please try again.",
  FAILED_TO_DECLINE_BOOKING: "We couldn't decline booking. Please try again.",
  FAILED_TO_GET_NEIGHBORS:
    "We couldn't get neighboring reservations. Please try again.",
  FAILED_TO_GET_RESERVATION_NEIGHBORS: 'Failed to get reservation neighbors:',
  FAILED_TO_LOAD_BOOKING: "We couldn't load booking. Please try again.",
  FAILED_TO_LOAD_RESERVATION_DETAIL:
    "We couldn't load reservation detail. Please try again.",
  FAILED_TO_LOAD_RESERVATION_DETAIL_2: 'Failed to load reservation detail:',
  FAILED_TO_LOAD_RESERVATIONS:
    "We couldn't load reservations. Please try again.",
  FAILED_TO_LOAD_RESERVATIONS_LIST: 'Failed to load reservations list:',
  FAILED_TO_MARK_NO_SHOW: "We couldn't mark as no-show. Please try again.",
  FAILED_TO_PREVIEW_CANCELLATION:
    "We couldn't preview cancellation. Please try again.",
  FAILED_TO_PROCESS_APPROVAL:
    "We couldn't process approval action. Please try again.",
  FAILED_TO_REASSIGN_ROOM: "We couldn't reassign room. Please try again.",
  FAILED_TO_UPDATE_DETAILS: "We couldn't update details. Please try again.",
  GUEST_ALREADY_CHECKED_IN: 'The guest is already checked in.',
  INVALID_APPROVAL_DATA: 'Check the approval details and try again.',
  INVALID_CHECKIN_DATE: 'Choose a valid check-in date.',
  INVALID_CHECKOUT_DATE: 'Choose a valid check-out date.',
  INVALID_DECLINE_DATA: 'Check the decline reason and try again.',
  INVALID_NO_SHOW_DATA: 'Check the no-show details and try again.',
  INVALID_RESERVATION_DATA: 'Check the reservation details and try again.',
  INVALID_RESERVATION_OR_PAYMENT_ID: 'Invalid reservation or payment ID.',
  INVALID_RESERVATION_QUERY_FILTERS:
    "Some reservation filters aren't valid. Please adjust them and try again.",
  INVALID_ROOM_REASSIGNMENT: 'Choose a valid room and try again.',
  MISSING_RESERVATION_ID:
    "We couldn't identify that reservation. Refresh the page and try again.",
  NO_ROOMS_SELECTED_DATES:
    'No rooms are available for those dates and room type.',
  NO_SHOW_CANNOT_CANCEL_ONLINE:
    "This booking was marked as a no-show, so it can't be cancelled online.",
  NO_SHOW_ON_OR_AFTER_ARRIVAL:
    'A no-show can only be marked on or after the arrival date.',
  NO_SHOW_TOO_EARLY:
    "A no-show can't be marked before the arrival date has begun.",
  ONLY_CONFIRMED_NO_SHOW: 'Only confirmed bookings can be marked as a no-show.',
  ONLY_CONFIRMED_RESERVATIONS_NO_SHOW:
    'Only confirmed reservations can be marked as no-show.',
  ONLY_PENDING_APPROVAL:
    'Only pending reservations in manual approval mode can be approved or declined.',
  ONLY_PENDING_CONFIRMED_CANCEL:
    'Only pending or confirmed bookings can be cancelled.',
  ONLY_PENDING_CONFIRMED_RESERVATIONS_CANCEL:
    'Only pending or confirmed reservations can be cancelled.',
  OVERRIDE_REASON_REQUIRED: 'Add a reason for overriding the hotel rules.',
  PLEASE_ACKNOWLEDGE_CANCELLATION:
    "Please confirm that you understand this can't be undone.",
  RESERVATION_CANCELLED:
    'This booking has been cancelled and can no longer be paid.',
  RESERVATION_COMPLETED_OR_CANCELLED:
    'This reservation is already completed or cancelled.',
  RESERVATION_CREATION_RETRIES_EXHAUSTED:
    'Reservation creation ran out of retries.',
  RESERVATION_FULLY_PAID: 'This reservation is already fully paid.',
  RESERVATION_IS_NOT_CHECKED_IN: 'Reservation is not checked in.',
  RESERVATION_NOT_AWAITING_APPROVAL:
    "This reservation isn't waiting for approval.",
  RESERVATION_NOT_FOUND: "We couldn't find that reservation.",
  RESERVATION_VERSION_CONFLICT:
    'This reservation was changed somewhere else. Reload the page and review the latest details.',
  ROOM_ALREADY_RESERVED: 'That room is already reserved for these dates.',
  ROOM_REASSIGN_INACTIVE: 'Rooms can only be reassigned on active bookings.',
  ROOM_REASSIGN_NOT_FOUND: "That room doesn't exist or is inactive.",
  ROOM_REASSIGN_TYPE_MISMATCH: 'Choose a room of the same room type.',
  STAFF_DISCOUNT_REASON_REQUIRED: 'Add a reason for the staff discount.',
  STAFF_TERMS_REQUIRED: 'Accept the terms on behalf of the guest to continue.',
  VERSION_CONFLICT_RESERVATION_CHANGED:
    'VERSION_CONFLICT: Reservation changed.',

  // Payments and transfers
  AMOUNT_EXCEEDS_BALANCE: (balance: string) =>
    `The amount can't be more than the balance due (${balance}).`,
  AMOUNT_EXCEEDS_PAYMENT_BALANCE: (balance: string) =>
    `The amount can't be more than the payment balance (${balance}).`,
  CANNOT_CHANGE_DATES_PAYMENT_PENDING:
    "Dates can't be changed while a payment is waiting to be confirmed.",
  CANNOT_RECORD_PAYMENT_CANCELLED:
    "You can't record payments for cancelled or expired bookings.",
  CHANGE_NOT_AWAITING_TRANSFER:
    'This date change is not waiting for a transfer.',
  CONNECTION_TESTING_IS_UNAVAILABLE_FOR_THIS_PAYMENT_ADAPTER:
    'Connection testing is unavailable for this payment adapter.',
  COULD_NOT_CANCEL_BOOKING:
    'We could not cancel this booking. Please try again.',
  COULD_NOT_CHANGE_DATES: 'We could not change your dates. Please try again.',
  COULD_NOT_CHECK_DATES: "We couldn't check those dates. Please try again.",
  COULD_NOT_FIND_BOOKING: "We couldn't find that booking. Please try again.",
  COULD_NOT_REACH_SERVER_PAYMENT_UNKNOWN:
    "We couldn't reach the server. Trying again is safe: it will not take the payment twice. Please try again.",
  COULD_NOT_REFRESH_BOOKING:
    "We couldn't refresh your booking. Please try again.",
  COULD_NOT_VERIFY_BOOKING:
    "We couldn't verify that booking. Please try again.",
  DATE_CHANGE_AWAITING_PAYMENT:
    'A date change is waiting for payment. Finish it or let it expire first.',
  EMAIL_REQUIRED_FOR_ONLINE_PAYMENT:
    'Add an email address before paying online.',
  FAILED_TO_CONNECT_TO_PAYSTACK_VERIFICATION_ENDPOINT:
    'Failed to connect to Paystack verification endpoint.',
  FAILED_TO_LOAD_PAYMENTS: "We couldn't load payments. Please try again.",
  FAILED_TO_PROCESS_TRANSFER:
    "We couldn't process bank transfer. Please try again.",
  FAILED_TO_RECORD_PAYMENT: "We couldn't record payment. Please try again.",
  FAILED_TO_REJECT_TRANSFER: "We couldn't reject transfer. Please try again.",
  FAILED_TO_VERIFY_TRANSFER: "We couldn't verify transfer. Please try again.",
  FILE_TOO_LARGE: 'That file is too large. Choose one under 10 MB.',
  INVALID_EVENT: "We couldn't process that payment update.",
  INVALID_PAYMENT_DATA: 'Check the payment details and try again.',
  INVALID_PAYMENT_REQUEST:
    "We couldn't start that payment. Check your details and try again.",
  INVALID_SIGNATURE: "We couldn't verify that payment. Please try again.",
  MINIMUM_PAYMENT: 'The minimum payment is ₦1.00.',
  MISSING_PAYMENT_ID:
    "We couldn't identify that payment. Refresh the page and try again.",
  NETWORK_ERROR_ATTEMPTING_CONNECTION_TEST:
    'Network error attempting connection test.',
  NEW_DATES_UNAVAILABLE_AT_PAYMENT_COMPLETION:
    'New dates unavailable at payment completion',
  NOTHING_TO_PAY_ONLINE: "There's nothing to pay online for this reservation.",
  ONLINE_PAYMENTS_UNAVAILABLE: "Online payments aren't available right now.",
  ONLY_PENDING_BANK_TRANSFERS:
    'Only pending bank transfers can be verified or rejected.',
  ORIGINAL_PAYMENT_MISSING: 'Original payment missing',
  PAYMENT_EXCEEDS_BALANCE: (amountMinor: number, balanceMinor: number) =>
    `The payment (${formatMinor(amountMinor)}) can't be more than the balance due (${formatMinor(balanceMinor)}).`,
  PAYMENT_FAILED_NOTHING_TO_CANCEL:
    "That payment didn't go through, so there's nothing to cancel.",
  PAYMENT_NOT_APPLIED: (_reference: string) =>
    "We couldn't apply that payment. Please contact us.",
  PAYMENT_NOT_FOUND: "We couldn't find that payment.",
  PAYMENT_PROVIDER_ADAPTER_MISSING: (_provider: string) =>
    "That payment method isn't available right now.",
  PAYMENT_PROVIDER_IS_MANAGED_BY_THE_SERVER_CONFIGURATION:
    'Payment provider is managed by the server configuration.',
  PAYMENT_PROVIDER_IS_NOT_ONLINE: 'Payment provider is not online',
  PAYMENT_PROVIDER_REJECTED:
    "The payment provider couldn't complete that request. Please try again.",
  PAYMENT_PROVIDER_UNREACHABLE:
    "We couldn't reach the payment provider. Try again.",
  PAYMENT_RECEIVED_AFTER_THE_CHANGE_HOLD_EXPIRED:
    'Payment received after the change hold expired',
  PAYMENT_RECEIVED_AFTER_THE_HOLD_EXPIRED:
    'Payment received after the hold expired.',
  PAYMENT_RECORD_NOT_FOUND: "We couldn't find that payment record.",
  PAYMENT_REFERENCE_REQUIRED: 'Enter the payment reference.',
  PAYMENT_UNRESOLVED_FOR_SEVEN_DAYS_RECONCILE_WITH_PROVIDER:
    'Payment unresolved for seven days; reconcile with provider',
  PAYMENT_VERIFICATION_PROVIDER_IS_NOT_CONFIGURED:
    'Payment verification provider is not configured',
  PAYMENT_VERIFICATION_UNAVAILABLE: 'Payment verification unavailable',
  PAYMENTS_NOT_CONFIGURED:
    "Payments aren't available right now. Please try again later.",
  PAYSTACK_IS_NOT_CONFIGURED_ENVIRONMENT_VARIABLE_PAYMENT_PAYSTACK_SECRET_KEY_IS_MISSING:
    'Paystack is not configured. Environment variable PAYMENT_PAYSTACK_SECRET_KEY is missing.',
  PAYSTACK_NOT_CONFIGURED:
    "Card payments aren't available right now. Please try again later.",
  PAYSTACK_REJECTED_CREDENTIALS_UNAUTHORIZED_CHECK_PAYMENT_PAYSTACK_SECRET_KEY:
    'Paystack rejected credentials (unauthorized). Check PAYMENT_PAYSTACK_SECRET_KEY.',
  POSITIVE_PAYMENT_AMOUNT: 'Enter a payment amount greater than zero.',
  REJECTION_REASON_DETAILED:
    'Add a detailed reason so we can tell the guest why their payment was rejected.',
  REJECTION_REASON_REQUIRED: 'Add a reason for rejecting this payment.',
  RESERVATION_NOT_AWAITING_TRANSFER:
    "This reservation isn't waiting for a transfer.",
  SELECT_AT_LEAST_ONE_ACCEPTED_METHOD: 'Select at least one accepted method',
  SELECT_AT_LEAST_ONE_PAYMENT: 'Select at least one payment.',
  SESSION_ENDED_VERIFY_CONTINUE:
    'Your session ended. Verify again to continue. Nothing you entered here is lost.',
  SESSION_ENDED_VERIFY_CONTINUE_DATES:
    'Your session ended. Verify again to continue. The dates you picked are kept.',
  SESSION_ENDED_VERIFY_SAVE:
    'Your session ended. Verify again to save. What you typed is kept.',
  THE_CONFIGURED_PAYMENT_ADAPTER_IS_UNAVAILABLE_OR_MISSING_CREDENTIALS:
    'The configured payment adapter is unavailable or missing credentials.',
  THE_PAYMENT_HOLD_HAS_EXPIRED: 'The payment hold has expired.',
  THE_PROVIDER_DID_NOT_RETURN_THE_EXPECTED_VERIFICATION_RESPONSE:
    'The provider did not return the expected verification response.',
  UNKNOWN_PAYMENT_PROVIDER: "That payment method isn't available right now.",
  UNSUPPORTED_PAYMENT_PROVIDER_2: 'Unsupported payment provider.',
  VALID_PAYMENT_AMOUNT: 'Enter a valid payment amount.',
  VERIFIED_PAYMENT_COULD_NOT_BE_APPLIED:
    'Verified payment could not be applied',
  WEBHOOK_ALREADY_PROCESSED: 'This payment event has already been processed.',
  WEBHOOK_EVENT_COULD_NOT_BE_CLAIMED: 'Webhook event could not be claimed',
  WEBHOOK_EVENT_NOT_FOUND: "We couldn't find that payment event.",
  WEBHOOK_FAILED: "We couldn't process that payment update. Please try again.",

  // Refunds and reconciliation
  COULD_NOT_WORK_OUT_REFUND:
    "We couldn't work out your refund. Please try again.",
  FAILED_TO_ISSUE_REFUND: "We couldn't issue refund. Please try again.",
  FAILED_TO_PROCESS_REFUND_PAYOUT:
    "We couldn't process refund payout. Please try again.",
  FAILED_TO_RECONCILE: "We couldn't reconcile. Please try again.",
  FAILED_TO_RECORD_REFUND_PAYOUT:
    "We couldn't record refund payout. Please try again.",
  FAILED_TO_UNRECONCILE: "We couldn't unreconcile. Please try again.",
  FAILED_TO_UNRECONCILE_PAYMENT:
    "We couldn't unreconcile payment. Please try again.",
  INCOMPLETE_REFUND_VERIFICATION: 'Incomplete refund verification',
  INVALID_PAYOUT_INPUT: 'Check the payout details and try again.',
  INVALID_PROVIDER_REFUND_OBLIGATION: 'Invalid provider refund obligation',
  INVALID_REFUND_AMOUNT: 'Enter a valid refund amount.',
  INVALID_REFUND_LOOKUP_RESPONSE: 'Invalid refund lookup response',
  INVALID_REFUND_REQUEST: 'Check the refund details and try again.',
  INVALID_REFUND_STATUS: 'Invalid refund status',
  NO_REFUNDABLE_BALANCE:
    "There's no refundable balance left on this reservation.",
  ONLY_MANAGERS_ISSUE_REFUNDS: 'Only managers and owners can issue refunds.',
  OWNERS_ONLY_UNRECONCILE: 'Only owners can unreconcile payments.',
  PAYOUT_AMOUNT_POSITIVE: 'Payout amount must be greater than zero.',
  PAYOUT_EXCEEDS_REFUND_DUE: (amountMinor: number, dueMinor: number) =>
    `The payout (${formatMinor(amountMinor)}) cannot exceed the refund amount due (${formatMinor(dueMinor)}).`,
  PAYOUT_EXCEEDS_REFUND_DUE_SIMPLE: (dueMinor: number) =>
    `The payout can't be more than the refund due (${formatMinor(dueMinor)}).`,
  PAYOUT_EXCEEDS_REMAINING: (amountMinor: number) =>
    `The payout exceeds remaining un-refunded payments (${formatMinor(amountMinor)}).`,
  PREVIOUS_REFUND_OUTCOME_UNKNOWN_PROVIDER_RECONCILIATION_REQUIRED_BEFORE_RESUBMISSION:
    'Previous refund outcome unknown; provider reconciliation required before resubmission',
  PROVIDER_RECHECK_FAILED:
    "We couldn't recheck this payment with the provider.",
  PROVIDER_REFUND_STATUS: (status: string) => `Provider refund ${status}`,
  PROVIDER_REFUNDS_ARE_ONLY_AVAILABLE_FOR_ONLINE_PAYMENTS_USE_A_MANUAL_REFUND_METHOD:
    'Provider refunds are only available for online payments. Use a manual refund method.',
  REFUND_ALREADY_PROCESSED: 'This refund has already been processed.',
  REFUND_AMOUNT_BETWEEN: (maxMinor: number) =>
    `Enter a refund between ${formatMinor(0)} and ${formatMinor(maxMinor)}.`,
  REFUND_AMOUNT_CHANGED_REVIEW:
    'The refund amount changed while you were reviewing it. Check the new amount before you continue.',
  REFUND_AMOUNT_EXCEEDS_REFUNDABLE: (
    amountMinor: number,
    refundableMinor: number,
  ) =>
    `The refund (${formatMinor(amountMinor)}) is more than the refundable amount (${formatMinor(refundableMinor)}).`,
  REFUND_AMOUNT_MUST_BE_A_POSITIVE_INTEGER:
    'Refund amount must be a positive integer.',
  REFUND_AMOUNT_POSITIVE: 'Enter a refund amount greater than zero.',
  REFUND_EXCEEDS_AVAILABLE_BALANCE: (
    amountMinor: number,
    availableMinor: number,
  ) =>
    `The refund (${formatMinor(amountMinor)}) is more than the available refundable balance (${formatMinor(availableMinor)}).`,
  REFUND_EXCEEDS_BALANCE: 'The refund is more than the net payment balance.',
  REFUND_EXCEEDS_REMAINING_REFUNDABLE_BALANCE:
    'Refund exceeds remaining refundable balance.',
  REFUND_INITIATION_REJECTED: 'Refund initiation rejected',
  REFUND_ONLY_PAID_PAYMENTS:
    'Refunds can only be issued against paid payments.',
  REFUND_OUTCOME_UNKNOWN: 'Refund outcome unknown',
  REFUND_OVERRIDE_REASON_PROMPT:
    'Add a reason for overriding the refund amount.',
  REFUND_PAYMENT_NOT_FOUND: "We couldn't find that refund payment.",
  REFUND_PREVIEW_CHANGED: 'The refund amount has changed. Please review it.',
  REFUND_PROVIDER_IN_PROGRESS:
    'This refund is being processed by the payment provider. Check its status before paying it out manually.',
  REFUND_PROVIDER_IS_NOT_CONFIGURED: 'Refund provider is not configured',
  REFUND_REASON_REQUIRED: 'Add a reason for the refund.',
  REFUND_VERIFICATION_MISMATCH: 'Refund verification mismatch',
  REFUND_VERIFICATION_UNAVAILABLE: 'Refund verification unavailable',
  UNKNOWN_REFUND_OBLIGATION: 'Unknown refund obligation',
  UNRECOGNIZED_REFUND_STATUS: 'Unrecognized refund status',
  UNRECONCILE_REASON_REQUIRED:
    'Add a reason of at least 5 characters to unreconcile this payment.',
  UNRECONCILE_REASON_TOO_SHORT: 'Add a reason of at least 5 characters.',
  VALID_PAYOUT_AMOUNT: 'Enter a valid payout amount.',

  // Bank accounts
  ACCOUNT_NAME_IS_REQUIRED: 'Account name is required',
  ACCOUNT_NUMBER_MUST_BE_EXACTLY_10_DIGITS:
    'Account number must be exactly 10 digits',
  BANK_ACCOUNT_IS_NOT_CONFIGURED: 'Bank account is not configured',
  BANK_ACCOUNT_NOT_FOUND: 'Bank account not found',
  BANK_NAME_IS_REQUIRED: 'Bank name is required',
  BANK_TRANSFER_REQUIRES_AN_ACTIVE_RECEIVING_BANK_ACCOUNT:
    'Bank transfer requires an active receiving bank account.',
  CANNOT_DEACTIVATE_THIS_ACCOUNT_AT_LEAST_ONE_ACTIVE_BANK_ACCOUNT_IS_REQUIRED_WHILE_BANK_TRANSFER_IS_AN:
    'Cannot deactivate this account. At least one active bank account is required while bank transfer is an accepted payment method.',
  CANNOT_DELETE_THIS_ACCOUNT_AT_LEAST_ONE_ACTIVE_BANK_ACCOUNT_IS_REQUIRED_WHILE_BANK_TRANSFER_IS_AN_ACCEPTED:
    'Cannot delete this account. At least one active bank account is required while bank transfer is an accepted payment method.',
  EXPECTED_UNIQUE_BANK_ACCOUNT_IDS: 'Expected unique bank account IDs',
  FAILED_TO_DELETE_ACCOUNT: 'Failed to delete account.',
  FAILED_TO_NOTIFY_OWNERS_OF_BANK_ACCOUNT_MODIFICATION:
    'Failed to notify owners of bank account modification:',
  FAILED_TO_REORDER_ACCOUNTS: 'Failed to reorder accounts.',
  FAILED_TO_SAVE_ACCOUNT: 'Failed to save account.',
  FAILED_TO_TOGGLE_ACCOUNT_STATUS: 'Failed to toggle account status.',
  YOU_MUST_HAVE_AT_LEAST_ONE_ACTIVE_BANK_ACCOUNT_WHILE_BANK_TRANSFER_IS_AN_ACCEPTED_METHOD:
    'You must have at least one active bank account while bank transfer is an accepted method.',

  // Contact, enquiries and replies
  A_CONVERTED_ENQUIRY_CANNOT_BE_REOPENED_OR_CHANGED_TO_ANOTHER_STATUS:
    'A converted enquiry cannot be reopened or changed to another status.',
  A_REASON_IS_REQUIRED_FOR_GUEST_DATA_ANONYMISATION:
    'A reason is required for guest data anonymisation',
  AN_ERROR_OCCURRED_DURING_BULK_UPDATE: 'An error occurred during bulk update.',
  ANONYMISATION_FAILED: 'Anonymisation failed',
  ASSIGNMENT_FAILED: 'Assignment failed',
  BULK_ACTION_FAILED: 'Bulk action failed',
  CANNOT_CONVERT: 'Cannot convert',
  CANNOT_OPEN_WHATSAPP_GUEST_PHONE_NUMBER_IS_MISSING:
    'Cannot open WhatsApp: guest phone number is missing.',
  CHOOSE_AN_ACTIVE_STAFF_MEMBER: 'Choose an active staff member.',
  CONSENT_REQUIRED: 'Agree to the Privacy Policy so we can reply to you.',
  CONVERSION_BLOCKED: 'Conversion blocked',
  COULD_NOT_SEND_ENQUIRY: "We couldn't send your enquiry. Please try again.",
  COULD_NOT_SEND_MESSAGE: "We couldn't send your message. Please try again.",
  CREATE_A_RESERVATION_BEFORE_MARKING_AN_ENQUIRY_CONVERTED:
    'Create a reservation before marking an enquiry converted.',
  ENQUIRY_DOES_NOT_SPECIFY_CHECK_IN_AND_CHECK_OUT_DATES:
    'Enquiry does not specify check-in and check-out dates.',
  ENQUIRY_IS_MISSING_OR_HAS_NO_USABLE_CONTACT_DETAILS:
    'Enquiry is missing or has no usable contact details.',
  ENQUIRY_LACKS_USABLE_CONTACT_DETAILS_FOR_GUEST_BOOKING:
    'Enquiry lacks usable contact details for guest booking.',
  ENQUIRY_MESSAGE_TOO_LONG: (max: number) =>
    `Keep your message under ${max.toLocaleString('en-NG')} characters.`,
  ENQUIRY_MESSAGE_TOO_SHORT: 'Tell us a little more, at least 10 characters.',
  ENQUIRY_NOT_FOUND: 'Enquiry not found',
  ENQUIRY_NOT_FOUND_2: 'Enquiry Not Found',
  ENQUIRY_NOT_SENT: "Your enquiry wasn't sent.",
  ENQUIRY_RATE_LIMITED:
    'Please wait a few minutes before sending another enquiry.',
  ERROR_ADDING_NOTE: 'Error adding note',
  ERROR_ANONYMISING_DATA: 'Error anonymising data',
  ERROR_ASSIGNING_STAFF: 'Error assigning staff',
  ERROR_UPDATING_SPAM_FLAG: 'Error updating spam flag',
  ERROR_UPDATING_STATUS: 'Error updating status',
  FAILED_TO_ADD_NOTE: 'Failed to add note',
  FAILED_TO_ANONYMISE_ENQUIRY: 'Failed to anonymise enquiry',
  FAILED_TO_RECORD_REPLY: 'Failed to record reply',
  FAILED_TO_SEND_REPLY: 'Failed to send reply',
  FAILED_TO_UPDATE_ENQUIRY: 'Failed to update enquiry',
  INTERNAL_NOTE_CANNOT_BE_EMPTY: 'Internal note cannot be empty',
  INVALID_ANONYMISATION_REQUEST: 'Invalid anonymisation request',
  INVALID_BULK_ACTION_PAYLOAD: 'Invalid bulk action payload',
  INVALID_ENQUIRY_ID: 'Invalid enquiry ID',
  INVALID_NOTE_CONTENT: 'Invalid note content',
  INVALID_REPLY_PAYLOAD: 'Invalid reply payload',
  MESSAGE_NOT_SENT: "Your message wasn't sent.",
  NOTE_IS_TOO_LONG_MAX_2000_CHARACTERS:
    'Note is too long (max 2000 characters)',
  PLEASE_REPLACE_ALL_TEMPLATE_FIELDS_BEFORE_SENDING:
    'Please replace all template fields before sending.',
  PLEASE_SELECT_AT_LEAST_ONE_ENQUIRY: 'Please select at least one enquiry',
  RATE_LIMITED_ENQUIRY:
    'You have sent a few messages already. Please wait a few minutes, or message us on WhatsApp.',
  REPLY_MESSAGE_CANNOT_BE_EMPTY: 'Reply message cannot be empty',
  SPAM_ENQUIRIES_CANNOT_BE_CONVERTED_TO_BOOKINGS:
    'Spam enquiries cannot be converted to bookings.',
  SUBJECT_TOO_LONG: 'Keep the subject under 120 characters.',
  THIS_ENQUIRY_WAS_UPDATED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_AND_TRY_AGAIN:
    'This enquiry was updated by someone else. Review their changes and try again.',
  THIS_REPLY_IS_ALREADY_BEING_PROCESSED:
    'This reply is already being processed.',
  THIS_RETRY_KEY_BELONGS_TO_A_DIFFERENT_REPLY:
    'This retry key belongs to a different reply.',
  TOPIC_REQUIRED: 'Choose what your message is about.',

  // Sign-in, passwords and two-factor authentication
  ADMIN_ACCOUNT_LOCKED:
    'Too many failed attempts. Try again when the countdown ends.',
  ADMIN_CSRF_FAILED:
    "We couldn't verify that request. Reload the page and try again.",
  ADMIN_CURRENT_PASSWORD_INVALID: 'Your current password is incorrect.',
  ADMIN_EMAIL_TOO_LONG: 'Keep the email address under 255 characters.',
  ADMIN_FORBIDDEN: "You don't have permission to view that page.",
  ADMIN_INVALID_CREDENTIALS: 'Email or password is incorrect.',
  ADMIN_MFA_ALREADY_ENABLED:
    'Two-factor authentication is already on. Turn it off first to set it up again.',
  ADMIN_MFA_EXPIRED: 'Your sign-in attempt expired. Start again.',
  ADMIN_MFA_INVALID: 'That code is not valid. Try again.',
  ADMIN_MFA_NOT_ENABLED: "Two-factor authentication isn't enabled.",
  ADMIN_MFA_SETUP_REQUIRED:
    'Owners must set up two-factor authentication before continuing.',
  ADMIN_NAME_REQUIRED: 'Enter a first and last name.',
  ADMIN_NAME_TOO_LONG: 'Keep names under 100 characters.',
  ADMIN_PASSWORD_MISMATCH: "The passwords don't match.",
  ADMIN_PASSWORD_TOO_COMMON:
    'That password is too common. Choose something less predictable.',
  ADMIN_PASSWORD_TOO_LONG: 'Keep your password under 200 characters.',
  ADMIN_PASSWORD_TOO_SHORT: 'Use at least 10 characters for your password.',
  ADMIN_PASSWORD_UNCHANGED: "Choose a password you haven't used here before.",
  ADMIN_PHONE_TOO_LONG: 'Keep the phone number under 30 characters.',
  ADMIN_RESET_INVALID: 'This reset link is invalid or has expired.',
  ADMIN_SESSION_EXPIRED: 'Your session expired. Sign in again to continue.',
  ADMIN_STEP_UP_REQUIRED:
    'For your security, enter your password or 2FA code to continue.',
  COULD_NOT_CHANGE_PASSWORD: "We couldn't change your password. Try again.",
  COULD_NOT_CONFIRM_CODE: "We couldn't confirm the code. Try again.",
  COULD_NOT_COPY_CODES:
    "We couldn't copy automatically. Save each code manually.",
  COULD_NOT_COPY_SETUP_KEY: "We couldn't copy the setup key. Copy it manually.",
  COULD_NOT_LOAD_SESSIONS: "We couldn't load your sessions. Please try again.",
  COULD_NOT_RESET_PASSWORD: "We couldn't reset your password. Try again.",
  COULD_NOT_SAVE_PROFILE: "We couldn't save your profile. Try again.",
  COULD_NOT_SIGN_IN:
    "We couldn't sign in. Check your connection and try again.",
  COULD_NOT_SIGN_OUT_SESSION:
    "We couldn't sign out that session. Please try again.",
  COULD_NOT_START_2FA_SETUP: "We couldn't start setup. Try again.",
  COULD_NOT_VERIFY_CODE: "We couldn't verify that code. Try again.",
  COULD_NOT_VERIFY_STEP_UP_AUTHENTICATION:
    'Could not verify step-up authentication.',
  FAILED_TO_RESET_2FA: "We couldn't reset 2FA. Please try again.",
  INVALID_PASSWORD_OR_2FA: "That password or 2FA code isn't valid. Try again.",
  JWT_SECRETS_MISSING:
    'Sign-in is temporarily unavailable. Please try again later.',
  MFA_ENCRYPTION_KEY_MISSING:
    'Two-factor authentication is temporarily unavailable. Please try again later.',
  MFA_SECRET_INVALID:
    "We couldn't set up two-factor authentication. Please start again.",
  PASSWORD_IS_REQUIRED_TO_CONFIRM_SENSITIVE_CHANGES:
    'Password is required to confirm sensitive changes',
  PASSWORD_REQUIRED: 'Enter your password.',
  SECURITY_VERIFICATION_REQUIRED: "Verify it's you",
  SIX_DIGIT_CODE_REQUIRED: 'Enter the 6-digit verification code.',
  STEP_UP_CREDENTIALS_REQUIRED: 'Enter your password or 2FA code to continue.',
  STEP_UP_PROMPT: 'Enter your password or 6-digit 2FA code.',
  VERIFICATION_FAILED: "We couldn't verify those details.",
  VERIFICATION_FAILED_CREDENTIALS:
    'Verification failed. Check your password or 2FA code and try again.',

  // Staff, permissions and audit
  ACCESS_DENIED: 'Access denied',
  ADMIN_AUDIT_FAILED: "We couldn't save the audit entry. Please try again.",
  ADMIN_OWNER_MFA_CANNOT_DISABLE:
    'Owners must keep two-factor authentication on.',
  AN_AUDIT_ENTRY_IS_REQUIRED: 'An audit entry is required.',
  AUDIT_ENTRY_NOT_FOUND:
    "We couldn't find that audit entry, or you don't have access to it.",
  CANNOT_CHANGE_OWN_ROLE:
    "You can't change your own role. Ask another owner, or update your account from your profile page.",
  CANNOT_DEACTIVATE_LAST_OWNER:
    "You can't deactivate the last active owner. There must always be at least one active owner.",
  CANNOT_DEACTIVATE_SELF: "You can't deactivate your own account.",
  CANNOT_RESET_MFA_LAST_OWNER:
    "You can't reset 2FA for the only active owner. Add another active owner first.",
  EMAIL_ALREADY_IN_USE: 'That email is already in use by another staff member.',
  FAILED_CREATE_STAFF_INVITATION: "We couldn't create staff invitation.",
  FAILED_TO_DEACTIVATE_STAFF:
    "We couldn't deactivate staff member. Please try again.",
  FAILED_TO_INVITE_STAFF: "We couldn't invite staff member. Please try again.",
  FAILED_TO_LOAD_AUDIT_LOGS: "We couldn't load audit logs. Please try again.",
  FAILED_TO_LOAD_STAFF_MEMBERS:
    "We couldn't load staff members. Please try again.",
  FAILED_TO_LOG_AUDIT: "We couldn't log audit entry. Please try again.",
  FAILED_TO_LOG_PROOF_VIEW_AUDIT: 'Failed to log proof view audit:',
  FAILED_TO_REACTIVATE_STAFF:
    "We couldn't reactivate staff member. Please try again.",
  FAILED_TO_RESEND_INVITATION:
    "We couldn't resend invitation. Please try again.",
  FAILED_TO_SEND_INVITATION: "We couldn't send invitation. Please try again.",
  FAILED_TO_UPDATE_STAFF: "We couldn't update staff member. Please try again.",
  FAILED_TO_UPDATE_STAFF_PROFILE: "We couldn't update. Please try again.",
  INVALID_STAFF_INVITE_INPUT:
    'Check the staff invitation details and try again.',
  INVALID_STAFF_USER_ID: 'Invalid staff user ID',
  INVALID_STEP_UP_INPUT: 'Check your password or 2FA code and try again.',
  MANAGERS_ONLY_BACKDATE:
    'Only managers and owners can change a room block to start in the past.',
  MANAGERS_ONLY_BACKDATED_BLOCKS:
    'Only managers and owners can create room blocks that start in the past.',
  MANAGERS_ONLY_BLOCK_REASON: (reason: string) =>
    `Only managers and owners can choose the "${reason}" block reason.`,
  MANAGERS_ONLY_CREATE_BACKDATE:
    'Only managers and owners can create a room block that starts in the past.',
  MANAGERS_ONLY_CREATE_BLOCK_REASON: (reason: string) =>
    `Only managers and owners can create a block with the "${reason}" reason.`,
  MANAGERS_ONLY_PAST_CHECKIN:
    'Only managers and owners can create reservations with a past check-in date.',
  MANAGERS_ONLY_SET_BLOCK_REASON: (reason: string) =>
    `Only managers and owners can set the block reason to "${reason}".`,
  ONLY_MANAGERS_APPROVE: 'Only managers and owners can approve reservations.',
  ONLY_MANAGERS_CANCEL: 'Only managers and owners can cancel reservations.',
  ONLY_MANAGERS_CHANGE_DATES: 'Only managers and owners can change dates.',
  ONLY_MANAGERS_DECLINE: 'Only managers and owners can decline reservations.',
  ONLY_MANAGERS_RECORD_PAYMENTS:
    'Only managers and owners can record payments.',
  OWNERS_ONLY_AUDIT_EXPORT: 'Only owners can export audit logs.',
  RECEPTION_CANNOT_DISCOUNT: "Reception staff can't apply discounts.",
  STAFF_MEMBER_NOT_FOUND: "We couldn't find that staff member.",
  STAFF_USER_NOT_FOUND: "We couldn't find that staff account.",
  YOUR_ROLE_DOES_NOT_INCLUDE_THIS_PERMISSION:
    'Your role does not include this permission.',

  // Room types and inventory
  A_ROOM_TYPE_ID_IS_REQUIRED: 'A room type ID is required.',
  BASE_PRICE_MUST_BE_POSITIVE: 'The base price must be greater than ₦0.',
  BASE_PRICE_NEGATIVE: "The base price can't be negative.",
  FAILED_TO_CHECK_ROOM_IMPACT:
    "We couldn't check room impact. Please try again.",
  FAILED_TO_CREATE_EXTRA: "We couldn't create extra. Please try again.",
  FAILED_TO_CREATE_ROOM_TYPE: "We couldn't create room type. Please try again.",
  FAILED_TO_CREATE_ROOM_UNIT: "We couldn't create room unit. Please try again.",
  FAILED_TO_DELETE_EXTRA: "We couldn't delete extra. Please try again.",
  FAILED_TO_DELETE_ROOM_TYPE: "We couldn't delete room type. Please try again.",
  FAILED_TO_DELETE_ROOM_UI: "We couldn't delete room. Please try again.",
  FAILED_TO_GET_ROOM_TYPE: "We couldn't get room type. Please try again.",
  FAILED_TO_LIST_ROOM_TYPES: "We couldn't list room types. Please try again.",
  FAILED_TO_LOAD_AVAILABLE_ROOMS:
    "We couldn't load available rooms. Please try again.",
  FAILED_TO_RELOAD_ROOM_TYPES:
    "We couldn't reload room types. Please try again.",
  FAILED_TO_REORDER_ROOM_TYPES:
    "We couldn't reorder room types. Please try again.",
  FAILED_TO_SAVE_EXTRA: "We couldn't save extra. Please try again.",
  FAILED_TO_SAVE_ROOM_UNIT: "We couldn't save room unit. Please try again.",
  FAILED_TO_UPDATE_EXTRA: "We couldn't update extra. Please try again.",
  FAILED_TO_UPDATE_ROOM: "We couldn't update room. Please try again.",
  FAILED_TO_UPDATE_ROOM_TYPE: "We couldn't update room type. Please try again.",
  FAILED_TO_UPDATE_SORT_ORDER:
    "We couldn't save the new order. Refresh the page and try again.",
  INVALID_ROOM_ID:
    "We couldn't identify that room. Refresh the page and try again.",
  INVALID_ROOM_TYPE_DATA: 'Check the room type details and try again.',
  INVALID_ROOM_TYPE_ID:
    "We couldn't identify that room type. Refresh the page and try again.",
  ONLY_OWNER_UNLOCK_SLUG:
    'Only owners can unlock and change published room URLs.',
  PRICE_NEGATIVE: "The price can't be negative.",
  ROOM_HAS_RESERVATIONS:
    "This room has past or upcoming reservations, so it can't be deleted. Set it to inactive instead.",
  ROOM_NUMBER_EXISTS: (roomNumber: string) =>
    `Room ${roomNumber} already exists. Choose a different room number.`,
  ROOM_NUMBER_IN_USE: (roomNumber: string) =>
    `Room ${roomNumber} is already in use. Choose a different room number.`,
  ROOM_NUMBER_REQUIRED: 'Enter the room number.',
  ROOM_TYPE_HAS_BOOKINGS:
    "This room type has booking history, so it can't be deleted. Deactivate it instead to hide it from guests.",
  ROOM_TYPE_ID_REQUIRED: 'Choose a room type.',
  ROOM_TYPE_INACTIVE: "That room type doesn't exist or is inactive.",
  ROOM_TYPE_LIMIT_OWNER_ONLY: 'Only an owner can exceed this room type limit.',
  ROOM_TYPE_LIMIT_REACHED: (limit: number) =>
    `You have reached the room type limit (${limit}). Only an owner can exceed it.`,
  ROOM_TYPE_NOT_FOUND: "We couldn't find that room type.",
  ROOM_TYPE_SLUG_EXISTS: (slug: string) =>
    `A room type with the slug "${slug}" already exists. Choose a different slug.`,
  ROOM_TYPE_SLUG_IN_USE: (slug: string) =>
    `The slug "${slug}" is already used by another room type. Choose a different slug.`,
  ROOM_TYPE_SLUG_LOCKED:
    'Changing the slug of a live room type breaks public links. Confirm the slug unlock to continue.',

  // Amenities, extras and rate rules
  A_RATE_RULE_IS_REQUIRED: 'A rate rule is required.',
  ADD_EXTRAS_NOT_OFFERED:
    "Extras can't be added after booking online. Contact us if you need to add one.",
  AMENITY_ASSIGNED_ROOM_TYPES: (names: string) =>
    `This amenity is used by: ${names}. Remove it from those room types before deleting it.`,
  AMENITY_KEY_EXISTS: (key: string) =>
    `An amenity with the key "${key}" already exists. Choose a different key.`,
  AMENITY_KEY_IN_USE: (key: string) =>
    `The key "${key}" is already used by another amenity. Choose a different key.`,
  AMENITY_LABEL_REQUIRED: 'Enter a label for the amenity.',
  AMENITY_NOT_FOUND: "We couldn't find that amenity.",
  CANNOT_DELETE_ASSIGNED_AMENITY: (label: string, count: number) =>
    `"${label}" is used by ${count} room type${count === 1 ? '' : 's'}. Remove it from them before deleting it.`,
  EXTRA_HAS_BOOKINGS:
    "This extra has been booked before, so it can't be deleted. Deactivate it instead so it's no longer offered.",
  EXTRA_NAME_REQUIRED: 'Enter a name for the extra.',
  EXTRA_NOT_FOUND: "We couldn't find that extra.",
  EXTRA_SLUG_EXISTS: (slug: string) =>
    `An extra with the slug "${slug}" already exists. Choose a different slug.`,
  EXTRA_SLUG_IN_USE: (slug: string) =>
    `The slug "${slug}" is already used by another extra. Choose a different slug.`,
  EXTRAS_CANNOT_ADD_STATUS:
    "Extras can't be added to a booking in this status.",
  FAILED_TO_CHECK_RATE_OVERLAP:
    "We couldn't check rate overlap. Please try again.",
  FAILED_TO_CREATE_AMENITY: "We couldn't create amenity. Please try again.",
  FAILED_TO_CREATE_RATE_RULE: "We couldn't create rate rule. Please try again.",
  FAILED_TO_DELETE_AMENITY: "We couldn't delete amenity. Please try again.",
  FAILED_TO_DELETE_RATE_RULE: "We couldn't delete rate rule. Please try again.",
  FAILED_TO_LIST_AMENITIES: "We couldn't list amenities. Please try again.",
  FAILED_TO_LIST_EXTRAS: "We couldn't list extras. Please try again.",
  FAILED_TO_LIST_RATE_RULES: "We couldn't list rate rules. Please try again.",
  FAILED_TO_LOAD_AMENITIES_CATALOG:
    "We couldn't load amenities catalog. Please try again.",
  FAILED_TO_LOAD_RATE_RULES_UI:
    "We couldn't load rate rules. Please try again.",
  FAILED_TO_RELOAD_AMENITIES: "We couldn't reload amenities. Please try again.",
  FAILED_TO_RELOAD_EXTRAS: "We couldn't reload extras. Please try again.",
  FAILED_TO_REORDER_AMENITIES:
    "We couldn't reorder amenities. Please try again.",
  FAILED_TO_REORDER_EXTRAS: "We couldn't reorder extras. Please try again.",
  FAILED_TO_SAVE_AMENITIES: "We couldn't save amenities. Please try again.",
  FAILED_TO_SAVE_AMENITY: "We couldn't save amenity. Please try again.",
  FAILED_TO_SAVE_RATE_RULE: "We couldn't save rate rule. Please try again.",
  FAILED_TO_UPDATE_AMENITIES: "We couldn't update amenities. Please try again.",
  FAILED_TO_UPDATE_AMENITY: "We couldn't update amenity. Please try again.",
  FAILED_TO_UPDATE_RATE_RULE: "We couldn't update rate rule. Please try again.",
  INVALID_AMENITIES_LIST: 'Choose valid amenities and try again.',
  INVALID_AMENITY_DATA: 'Check the amenity details and try again.',
  INVALID_EXTRA_DATA: 'Check the extra details and try again.',
  INVALID_RATE_RULE_DATA: 'Check the rate rule details and try again.',
  KEY_MIN_TWO: 'Use at least 2 characters for the key.',
  KEY_PATTERN_INVALID:
    'Use lowercase letters, numbers, and underscores for the key.',
  LABEL_MIN_TWO: 'Use at least 2 characters for the label.',
  MAX_QUANTITY_MIN_ONE: 'Set the maximum quantity to at least 1.',
  RATE_RULE_NOT_FOUND: "We couldn't find that rate rule.",
  RESERVATION_EXTRA_IS_NOT_IN_THE_CATALOG:
    'Reservation extra is not in the catalog',
  RESERVATION_EXTRA_MUST_REFERENCE_A_CATALOG_EXTRA:
    'Reservation extra must reference a catalog extra',
  RULE_NAME_REQUIRED: 'Enter a name for the rate rule.',

  // Room blocks and calendar
  ACTION_BLOCKED: 'Action blocked',
  BLOCK_CONFLICT_CANNOT_SAVE:
    'This room block overlaps an existing reservation or block. Change the dates or rooms and try again.',
  BLOCK_DURATION_TOO_LONG: "Room blocks can't be longer than 365 nights.",
  BLOCK_LAST_NIGHT_BEFORE_START:
    "The last blocked night can't be earlier than the start date.",
  BLOCK_VERSION_CONFLICT:
    'This room block was modified by another user. Please refresh and try again.',
  CONFIRMATION_BLOCKED_APPROVAL:
    "Confirmation can't be sent while the hotel is still reviewing the booking.",
  CONFLICT_S_DETECTED_CANNOT_SAVE_BLOCK:
    'Conflict(s) Detected — Cannot Save Block',
  DAYS_OPTIONS_INVALID: 'Choose 14, 30, or 60 days.',
  DELETE_BLOCKED: 'Delete blocked',
  FAILED_TO_CHECK_BLOCK_CONFLICTS:
    "We couldn't check block conflicts. Please try again.",
  FAILED_TO_CREATE_BLOCK: "We couldn't create room block. Please try again.",
  FAILED_TO_DELETE_BLOCK: "We couldn't delete room block. Please try again.",
  FAILED_TO_GET_PRICE_CALENDAR:
    "We couldn't get price calendar. Please try again.",
  FAILED_TO_LIST_BLOCKS: "We couldn't list room blocks. Please try again.",
  FAILED_TO_LOAD_CALENDAR: "We couldn't load calendar data. Please try again.",
  FAILED_TO_LOAD_CALENDAR_2: 'Failed to Load Calendar',
  FAILED_TO_LOAD_ROOM_BLOCKS: "We couldn't load room blocks. Please try again.",
  FAILED_TO_REFRESH_CALENDAR:
    "We couldn't refresh calendar data. Please try again.",
  FAILED_TO_SAVE_ROOM_BLOCK: "We couldn't save room block. Please try again.",
  FAILED_TO_UPDATE_BLOCK: "We couldn't update room block. Please try again.",
  INVALID_BLOCK_PARAMETERS: 'Check the room block details and try again.',
  INVALID_CALENDAR_QUERY:
    "The calendar filters aren't valid. Please adjust them and try again.",
  MISSING_BLOCK_ID:
    "We couldn't identify that room block. Refresh the page and try again.",
  ROOM_BLOCK_CREATE_CONFLICT:
    'This block overlaps another reservation or block. Choose different dates or rooms.',
  ROOM_BLOCK_NOT_FOUND: "We couldn't find that room block.",
  ROOM_BLOCK_UPDATE_CONFLICT:
    'This change overlaps another reservation or block. Choose different dates or rooms.',
  ROOM_BLOCKED_FOR_DATES:
    'That room is blocked for maintenance or a hotel hold during these dates.',
  ROOM_STATUS_CHANGE_BLOCKED: (
    status: string,
    reservations: number,
    blocks: number,
  ) =>
    `This room can't be set to "${status}" yet. It has ${reservations} upcoming reservation${reservations === 1 ? '' : 's'} and ${blocks} active block${blocks === 1 ? '' : 's'}. Reassign or remove them first.`,
  ROOMS_HAVE_CONFLICTS: 'Some rooms overlap with other reservations or blocks.',
  SCHEDULING_CONFLICT:
    'That change conflicts with another reservation or block.',
  UNPUBLISHING_THIS_LEGAL_PAGE_IS_BLOCKED_BECAUSE_THE_PUBLIC_CHECKOUT_FLOW_CONTACT_FORM_AND_FOOTER_REQUIRE_IT:
    'Unpublishing this legal page is blocked because the public checkout flow, contact form, and footer require it for compliance.',
  UNPUBLISHING_THIS_PAGE_IS_BLOCKED: 'Unpublishing this page is blocked.',

  // Dashboard and reporting
  EXPORT_RATE_LIMITED:
    "You've exported too many times. Please wait a minute and try again.",
  FAILED_TO_CALCULATE_QUOTE_PERIOD:
    "We couldn't calculate quote. Please try again.",
  FAILED_TO_EXPORT: 'Export failed. Please try again.',
  FAILED_TO_EXPORT_OR_RATE_LIMITED:
    'Export failed or rate limited. Please try again.',
  FAILED_TO_EXPORT_RESERVATIONS_CSV: 'Failed to export reservations CSV:',
  FAILED_TO_GENERATE_CSV: "We couldn't generate CSV export. Please try again.",
  FAILED_TO_LOAD_14_DAY_OCCUPANCY:
    "We couldn't load 14-day occupancy data. Please try again.",
  FAILED_TO_LOAD_DASHBOARD_OCCUPANCY: 'Failed to load dashboard occupancy:',
  FAILED_TO_LOAD_DASHBOARD_REVENUE: 'Failed to load dashboard revenue:',
  FAILED_TO_LOAD_DASHBOARD_SUMMARY:
    "We couldn't load dashboard summary. Please try again.",
  FAILED_TO_LOAD_DASHBOARD_SUMMARY_2: 'Failed to load dashboard summary:',
  FAILED_TO_LOAD_DAY_DATA: "We couldn't load day data. Please try again.",
  FAILED_TO_LOAD_DAY_DETAILS: "We couldn't load day details. Please try again.",
  FAILED_TO_LOAD_OCCUPANCY:
    "We couldn't load occupancy data. Please try again.",
  FAILED_TO_LOAD_OCCUPANCY_UI: "We couldn't load occupancy. Please try again.",
  FAILED_TO_LOAD_REVENUE: "We couldn't load revenue data. Please try again.",
  FAILED_TO_LOAD_REVENUE_UI: "We couldn't load revenue. Please try again.",
  FAILED_TO_LOAD_SUMMARY: "We couldn't load summary. Please try again.",
  INVALID_EXPORT_FILTERS:
    "Some export filters aren't valid. Please adjust them and try again.",
  INVALID_OCCUPANCY_PARAMETERS: 'Choose a valid date range for occupancy.',
  INVALID_REVENUE_RANGE: 'Choose a valid date range for revenue.',

  // Site pages and content management
  ANSWER_IS_REQUIRED: 'Answer is required',
  BIO_CANNOT_EXCEED_500_CHARACTERS: 'Bio cannot exceed 500 characters',
  COULD_NOT_LOAD_PAGE: "We couldn't load this page. Please try again.",
  DESCRIPTION_CANNOT_EXCEED_1_000_CHARACTERS:
    'Description cannot exceed 1,000 characters',
  ERROR_DELETING_ATTRACTION: 'Error deleting attraction.',
  ERROR_DELETING_FACILITY: 'Error deleting facility.',
  ERROR_DELETING_FAQ: 'Error deleting FAQ.',
  ERROR_DELETING_MEMBER: 'Error deleting member.',
  ERROR_DELETING_TESTIMONIAL: 'Error deleting testimonial.',
  ERROR_SAVING_ATTRACTION: 'Error saving attraction.',
  ERROR_SAVING_FACILITY: 'Error saving facility.',
  ERROR_SAVING_FAQ: 'Error saving FAQ.',
  ERROR_SAVING_PAGE: 'Error saving page.',
  ERROR_SAVING_TEAM_MEMBER: 'Error saving team member.',
  ERROR_SAVING_TESTIMONIAL: 'Error saving testimonial.',
  FACILITY_NAME_IS_REQUIRED: 'Facility name is required',
  FACILITY_NOT_FOUND: 'Facility not found',
  FAILED_TO_DELETE_LINK: 'Failed to delete link.',
  FAILED_TO_RESTORE_REVISION: 'Failed to restore revision.',
  FAQ_NOT_FOUND: 'FAQ not found.',
  FEATURED_TESTIMONIAL_LIMIT: (limit: number) =>
    `A maximum of ${limit} testimonials can be featured on the home page. Remove one before featuring another.`,
  INVALID_PAGE_SECTIONS: 'Invalid page sections',
  INVALID_REVISION_ID: 'Invalid revision ID',
  META_DESCRIPTION_MUST_BE_UNDER_320_CHARACTERS:
    'Meta description must be under 320 characters',
  META_DESCRIPTION_TOO_LONG: 'Keep the meta description under 320 characters.',
  META_TITLE_MUST_BE_UNDER_160_CHARACTERS:
    'Meta title must be under 160 characters',
  META_TITLE_TOO_LONG: 'Keep the meta title under 160 characters.',
  NEARBY_ATTRACTION_NOT_FOUND: 'Nearby attraction not found.',
  OPENING_HOURS_CANNOT_EXCEED_255_CHARACTERS:
    'Opening hours cannot exceed 255 characters',
  PAGE_BODY_CANNOT_EXCEED_50_000_CHARACTERS:
    'Page body cannot exceed 50,000 characters',
  PAGE_NOT_PUBLISHED: (_slug: string) => "That page isn't available right now.",
  QUESTION_IS_REQUIRED: 'Question is required',
  QUOTE_CANNOT_EXCEED_600_CHARACTERS: 'Quote cannot exceed 600 characters',
  QUOTE_IS_REQUIRED: 'Quote is required',
  SITE_PAGE_NOT_FOUND: (slug: string) => `Site page '${slug}' not found.`,
  SLUG_CANNOT_BE_MODIFIED_WITHOUT_CONFIRMATION:
    'Slug cannot be modified without confirmation.',
  SLUG_MIN_TWO: 'Use at least 2 characters for the slug.',
  SLUG_MUST_BE_LOWERCASE_ALPHANUMERIC_WITH_HYPHENS:
    'Slug must be lowercase alphanumeric with hyphens',
  SLUG_PATTERN_INVALID:
    'Use lowercase letters, numbers, and hyphens for the slug.',
  TARGET_REVISION_NOT_FOUND_OR_DOES_NOT_BELONG_TO_THIS_PAGE:
    'Target revision not found or does not belong to this page.',
  TEAM_MEMBER_NOT_FOUND: 'Team member not found.',
  TESTIMONIAL_NOT_FOUND: 'Testimonial not found.',
  THE_HOME_PAGE_CANNOT_BE_UNPUBLISHED_BECAUSE_IT_SERVES_AS_THE_ROOT_OF_THE_HOTEL_WEBSITE:
    'The home page cannot be unpublished because it serves as the root of the hotel website.',
  THIS_PAGE_WAS_CHANGED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_BEFORE_SAVING:
    'This page was changed by someone else. Review their changes before saving.',
  TITLE_IS_REQUIRED: 'Title is required',

  // Images, gallery and branding
  ALT_TEXT_IS_REQUIRED_BEFORE_PUBLISHING_A_FACILITY_WITH_AN_IMAGE:
    'Alt text is required before publishing a facility with an image',
  ALT_TEXT_IS_REQUIRED_BEFORE_PUBLISHING_A_GALLERY_PHOTO:
    'Alt text is required before publishing a gallery photo',
  ALT_TEXT_IS_REQUIRED_WHEN_A_GUEST_PHOTO_IS_PROVIDED:
    'Alt text is required when a guest photo is provided',
  ALT_TEXT_IS_REQUIRED_WHEN_A_PHOTO_IS_PROVIDED:
    'Alt text is required when a photo is provided',
  ALT_TEXT_REQUIRED: 'Add alt text for this image.',
  ALT_TEXT_REQUIRED_FOR_ACCESSIBILITY:
    'Add alt text so everyone can understand this image.',
  ALT_TEXT_REQUIRED_PUBLISHING: 'Add alt text before publishing this image.',
  CANNOT_DELETE_FACILITY_BECAUSE_GALLERY_IMAGES_ARE_LINKED:
    'Cannot delete facility because gallery images are linked',
  CATEGORY_IS_REQUIRED_FOR_CATEGORIZE_ACTION:
    'Category is required for categorize action.',
  FAILED_TO_DELETE_IMAGE: "We couldn't delete image. Please try again.",
  FAILED_TO_DELETE_PHOTO: "We couldn't delete photo. Please try again.",
  FAILED_TO_PROCESS_GALLERY_UPLOAD: 'Failed to process gallery upload.',
  FAILED_TO_REORDER_PHOTOS: "We couldn't reorder photos. Please try again.",
  FAILED_TO_SET_COVER_PHOTO: "We couldn't set cover photo. Please try again.",
  FAILED_TO_UPDATE_IMAGE: "We couldn't update image. Please try again.",
  FAILED_TO_UPDATE_PHOTO_DETAILS:
    "We couldn't update photo details. Please try again.",
  FAILED_TO_UPLOAD_IMAGE: 'Failed to upload image.',
  FAILED_TO_UPLOAD_PHOTO: "We couldn't upload photo. Please try again.",
  FAVICON_MUST_BE_A_SQUARE_PNG_IMAGE_OF_AT_LEAST_512X512_PIXELS:
    'Favicon must be a square PNG image of at least 512x512 pixels.',
  GALLERY_PHOTO_NOT_FOUND: 'Gallery photo not found.',
  GALLERY_UPLOAD_FILE_LIMIT: (limit: number) =>
    `You can upload at most ${limit} files at once.`,
  HERO_IMAGE_MUST_BE_AT_LEAST_1200PX_WIDE_AND_600PX_HIGH:
    'Hero image must be at least 1200px wide and 600px high.',
  IMAGE_DIMENSIONS_BELOW_MIN: (
    width: number,
    height: number,
    minWidth: number,
    minHeight: number,
  ) =>
    `This image is ${width}x${height} pixels. Use at least ${minWidth}x${minHeight} pixels.`,
  IMAGE_DIMENSIONS_UNREADABLE:
    "We couldn't read that image. Try uploading it again.",
  IMAGE_EXCEEDS_THE_PERMITTED_SIZE: 'Image exceeds the permitted size.',
  IMAGE_FILE_REQUIRED: 'Choose an image to upload.',
  IMAGE_FORMAT_UNSUPPORTED: 'Choose a JPEG, PNG, or WebP image.',
  IMAGE_INVALID: "That image can't be used. Choose a different file.",
  IMAGE_IS_REQUIRED: 'Image is required',
  IMAGE_NOT_FOUND: "We couldn't find that image.",
  IMAGE_TOO_LARGE: 'That image is too large. Choose one under 10 MB.',
  IMAGE_TOO_SMALL: 'That file is empty or too small. Choose another image.',
  IMAGE_UPLOAD_FAILED: 'Image upload failed.',
  IMAGES_MUST_BE_BETWEEN_1_BYTE_AND_10_MB:
    'Images must be between 1 byte and 10 MB.',
  INVALID_BRAND_ASSET_TYPE: 'Invalid brand asset type',
  INVALID_GALLERY_CATEGORY: 'Invalid gallery category',
  INVALID_GALLERY_LIMIT: 'Invalid gallery limit',
  INVALID_GALLERY_METADATA: 'Invalid gallery metadata',
  INVALID_GALLERY_PAGE: 'Invalid gallery page',
  INVALID_GALLERY_STATUS: 'Invalid gallery status',
  INVALID_IMAGE_FORMAT: 'Invalid image format.',
  INVALID_IMAGE_UPDATE_DATA: 'Check the image details and try again.',
  INVALID_OR_CORRUPTED_IMAGE: 'Invalid or corrupted image',
  LOGO_MUST_BE_AT_LEAST_120PX_WIDE_AND_40PX_HIGH:
    'Logo must be at least 120px wide and 40px high.',
  MISSING_ALT_TEXT_ALT_TEXT_IS_REQUIRED_BEFORE_PUBLISHING:
    'Missing alt text. Alt text is required before publishing.',
  NO_MATCHING_IMAGES_FOUND_FOR_BULK_ACTION:
    'No matching images found for bulk action.',
  ONLY_PNG_JPEG_AND_WEBP_IMAGES_ARE_ALLOWED_SVGS_ARE_NOT_ACCEPTED:
    'Only PNG, JPEG, and WebP images are allowed. SVGs are not accepted.',
  PHOTO_USED_BY_PAGE_PREVIEWS: (pages: string) =>
    `This photo is configured as the Open Graph share preview image for page(s): ${pages}. Select a replacement image on those pages first.`,
  PHOTO_USED_BY_ROOM_TYPES: (roomTypes: string) =>
    `This photo is currently set as the primary cover photo for active room type(s): ${roomTypes}. Change their cover photo before deleting.`,
  ROOM_TYPE_ALT_TEXT_REQUIRED:
    'Add alt text to every photo before publishing this room type.',
  ROOM_TYPE_MAX_PHOTOS: 'You can add up to 8 photos.',
  SELECT_AT_LEAST_ONE_PHOTO: 'Select at least one photo',
  SOME_SELECTED_PHOTOS_NO_LONGER_EXIST_REFRESH_THE_GALLERY:
    'Some selected photos no longer exist. Refresh the gallery.',
  THIS_IMAGE_IS_USED_BY_SITE_CONTENT_OR_BRANDING_CHOOSE_A_REPLACEMENT_BEFORE_DELETING_IT:
    'This image is used by site content or branding. Choose a replacement before deleting it.',
  UNABLE_TO_READ_IMAGE_DIMENSIONS: 'Unable to read image dimensions',
  USE_A_LOCAL_IMAGE_PATH_OR_AN_HTTPS_URL:
    'Use a local image path or an HTTPS URL',

  // Content security and sanitization
  ANSWER_CONTAINS_UNSUPPORTED_OR_UNSAFE_MARKUP:
    'Answer contains unsupported or unsafe markup.',
  DATA_PSEUDO_PROTOCOL_URLS_DATA_ARE_NOT_PERMITTED:
    'Data pseudo-protocol URLs (data:) are not permitted.',
  EMBEDDED_DATA_URL_IMAGES_ARE_NOT_PERMITTED_IN_CONTENT_TEXT:
    'Embedded data: URL images are not permitted in content text.',
  EMBEDDED_IFRAMES_IFRAME_ARE_NOT_PERMITTED:
    'Embedded iframes (<iframe>) are not permitted.',
  INLINE_JAVASCRIPT_EVENT_HANDLERS_E_G_ONERROR_ONCLICK_ARE_NOT_PERMITTED:
    'Inline JavaScript event handlers (e.g. onerror=, onclick=) are not permitted.',
  JAVASCRIPT_PSEUDO_PROTOCOL_URLS_JAVASCRIPT_ARE_NOT_PERMITTED:
    'JavaScript pseudo-protocol URLs (javascript:) are not permitted.',
  RAW_INLINE_STYLES_STYLE_ARE_NOT_PERMITTED:
    'Raw inline styles (style=...) are not permitted.',
  SCRIPT_TAGS_SCRIPT_ARE_NOT_PERMITTED:
    'Script tags (<script>) are not permitted.',

  // Hotel settings and configuration
  A_VALID_SETTINGS_VERSION_IS_REQUIRED: 'A valid settings version is required',
  ALL_PHONE_NUMBERS_MUST_BE_VALID_E_164_NUMBERS:
    'All phone numbers must be valid E.164 numbers',
  BOOKING_COOKIE_SECRET_MISSING:
    "We couldn't start your booking session. Please try again later.",
  CITY_IS_REQUIRED: 'City is required',
  CONSENT_PROVIDER_MISSING:
    "We couldn't load this page. Please try again later.",
  COUNTRY_CODE_MUST_BE_2_CHARACTERS_E_G_NG:
    'Country code must be 2 characters (e.g. NG)',
  DEPOSIT_CANNOT_EXCEED_99: 'Deposit cannot exceed 99%',
  DEPOSIT_MUST_BE_AT_LEAST_1: 'Deposit must be at least 1%',
  DESCRIPTION_CANNOT_EXCEED_500_CHARACTERS:
    'Description cannot exceed 500 characters',
  DISPLAY_NAME_IS_REQUIRED: 'Display name is required',
  ENGLISH_MUST_REMAIN_ENABLED: 'English must remain enabled',
  FAILED_TO_CREATE_SOCIAL_LINK: 'Failed to create social link.',
  GOOGLE_ANALYTICS_ID_MUST_MATCH_PATTERN_G_XXXXXXXX:
    'Google Analytics ID must match pattern G-XXXXXXXX',
  HOTEL_POLICY_SETTINGS_ARE_NOT_CONFIGURED:
    'Hotel policy settings are not configured',
  HOTEL_PRICING_SETTINGS_MISSING:
    'The hotel pricing settings are missing. Please contact support.',
  HOTEL_SETTINGS_MISSING:
    'The hotel settings are missing. Please contact support.',
  HOTEL_SETTINGS_NOT_FOUND: 'Hotel settings not found',
  HOTEL_SETTINGS_NOT_INITIALIZED: 'Hotel settings not initialized',
  HOTEL_SETTINGS_RECORD_NOT_FOUND: 'Hotel settings record not found',
  INVALID_SETTINGS: 'Invalid settings',
  MAP_EMBED_URL_MUST_BE_HTTPS_AND_HOSTED_ON_GOOGLE_MAPS_OR_OPENSTREETMAP:
    'Map embed URL must be HTTPS and hosted on Google Maps or OpenStreetMap',
  MESSAGE_CANNOT_EXCEED_300_CHARACTERS: 'Message cannot exceed 300 characters',
  META_PIXEL_ID_MUST_BE_NUMERIC_8_TO_20_DIGITS:
    'Meta Pixel ID must be numeric (8 to 20 digits)',
  MINIMUM_NIGHTS_CANNOT_BE_GREATER_THAN_MAXIMUM_NIGHTS:
    'Minimum nights cannot be greater than maximum nights',
  MUST_BE_A_VALID_HEX_COLOR_CODE_E_G_0D5C3A:
    'Must be a valid hex color code (e.g. #0D5C3A)',
  MUST_BE_A_VALID_IANA_TIMEZONE_E_G_AFRICA_LAGOS:
    'Must be a valid IANA timezone (e.g. Africa/Lagos)',
  MUST_BE_A_VALID_URL: 'Must be a valid URL',
  MUST_BE_HH_MM_FORMAT: 'Must be HH:MM format',
  PAY_AT_HOTEL_MODE_REQUIRES_PAY_AT_HOTEL_TO_BE_AN_ACCEPTED_METHOD:
    'Pay at hotel mode requires "Pay at hotel" to be an accepted method',
  SERVICE_CHARGE_CANNOT_EXCEED_100: 'Service charge cannot exceed 100%',
  SOCIAL_LINK_ALREADY_EXISTS: (platform: string) =>
    `A link for ${platform} already exists. Please edit the existing entry.`,
  SOCIAL_LINK_NOT_FOUND: 'Social link not found',
  STREET_ADDRESS_IS_REQUIRED: 'Street address is required',
  TAX_PERCENTAGE_CANNOT_EXCEED_100: 'Tax percentage cannot exceed 100%',
  THESE_SETTINGS_WERE_CHANGED_BY_SOMEONE_ELSE_REVIEW_THEIR_CHANGES_BEFORE_SAVING:
    'These settings were changed by someone else. Review their changes before saving.',
  TIMEZONE_IS_REQUIRED: 'Timezone is required',
  UNKNOWN_SETTINGS_SECTION: (section: string) =>
    `Unknown settings section: ${section}`,
  URL_IS_REQUIRED: 'URL is required',
  URL_MUST_USE_HTTPS_PROTOCOL: 'URL must use HTTPS protocol',
  WHATSAPP_NUMBER_MUST_BE_A_VALID_E_164_PHONE_NUMBER:
    'WhatsApp number must be a valid E.164 phone number',

  // Workers and background tasks
  BACKGROUND_WORKER_IS_NOT_READY: 'Background worker is not ready',
  DOMAIN_SETTLEMENT_FAILED: 'Domain settlement failed',
  INVALID_BACKGROUND_TASK_ENVELOPE: 'Invalid background task envelope',
  INVALID_LIFECYCLE_JOB_KIND: 'Invalid lifecycle job kind',
  LIFECYCLE_INTERVAL_MS_MUST_BE_AN_INTEGER_BETWEEN_1000_AND_2147483647:
    'LIFECYCLE_INTERVAL_MS must be an integer between 1000 and 2147483647.',
  MAINTENANCE_TASKS_FAILED: (count: number) =>
    `${count} maintenance task(s) failed`,
  QUEUE_STARTUP_TIMED_OUT: 'Queue startup timed out',
  REDIS_URL_IS_REQUIRED_FOR_THE_LIFECYCLE_QUEUE:
    'REDIS_URL is required for the lifecycle queue.',
  REDIS_URL_MUST_USE_REDIS_OR_REDISS:
    'REDIS_URL must use redis:// or rediss://.',
  TASK_FAILED: 'Task failed',
  TASK_IS_NOT_BLOCKED: 'Task is not blocked',
  UNKNOWN_BACKGROUND_TASK_KIND: 'Unknown background task kind',
  WORKER_CONCURRENCY_INVALID: (variable: string) =>
    `${variable} must be an integer between 1 and 50`,
  WORKER_HAS_NO_ENABLED_RESPONSIBILITIES:
    'Worker has no enabled responsibilities',
  WORKER_HEALTH_PORT_MUST_BE_AN_INTEGER_BETWEEN_1_AND_65535:
    'WORKER_HEALTH_PORT must be an integer between 1 and 65535',
  WORKER_IS_NOT_READY: 'Worker is not ready',

  // Database and migrations
  DATABASE_CONSTRAINT_MISSING: (name: string) =>
    `database is missing constraint ${name}`,
  DATABASE_EXTENSION_MISSING: (name: string) =>
    `database is missing extension ${name}`,
  DATABASE_PAYMENT_COLUMN_MISSING: (name: string) =>
    `database is missing payments.${name}`,
  DATABASE_TRIGGER_MISSING: (name: string) =>
    `database is missing enabled trigger ${name}`,
  DATABASE_UNIQUE_INDEX_MISSING: (name: string) =>
    `database is missing valid unique index ${name}`,
  DATABASE_URL_DOES_NOT_INCLUDE_A_DATABASE_NAME:
    'DATABASE_URL does not include a database name',
  DATABASE_URL_IS_NOT_A_VALID_POSTGRESQL_CONNECTION_URL:
    'DATABASE_URL is not a valid PostgreSQL connection URL',
  DATABASE_URL_MISSING:
    'The booking service is temporarily unavailable. Please try again later.',
  INVALID_DATABASE_PROTOCOL: 'Invalid database protocol',
  MIGRATION_0001_POSTGRES_EXTRAS_SQL_MUST_ENABLE_BTREE_GIST:
    '0001_postgres_extras.sql must enable btree_gist',
  MIGRATION_0001_POSTGRES_EXTRAS_SQL_MUST_USE_GUARDED_DO_BLOCKS:
    '0001_postgres_extras.sql must use guarded DO blocks',
  MIGRATION_0008_LIFECYCLE_HARDENING_SQL_MUST_ADD_REFUND_WORKER_COLUMNS:
    '0008_lifecycle_hardening.sql must add refund worker columns',
  MIGRATION_JOURNAL_ENTRIES_MISSING: (files: string) =>
    `SQL files missing from journal: ${files}`,
  MIGRATION_SQL_FILES_MISSING: (entries: string) =>
    `journal entries without SQL files: ${entries}`,
  MIGRATION_VERIFICATION_FAILED: (reason: string) =>
    `Migration verification failed: ${reason}`,

  // Bootstrap, demo and E2E seeds
  CANNOT_DEMOTE_LAST_OWNER:
    "You can't demote the last active owner. Promote another active staff member to owner first.",
  CANNOT_PICK_FROM_AN_EMPTY_LIST: 'Cannot pick from an empty list',
  DEMO_DATABASE_HOST_ALLOWLIST_HINT: (flag: string) =>
    `Add it to DEMO_DB_HOST_ALLOWLIST or pass ${flag} on a non-production host.`,
  DEMO_DATABASE_HOST_REFUSED: (host: string) =>
    `Refusing to seed demo data on database host "${host}". `,
  DEMO_NOTIFICATION_FAILURE: 'DEMO notification failure',
  DEMO_PROCESSING_ERROR: 'DEMO processing error',
  DEMO_WEBHOOK_IS_MISSING_ITS_SOURCE_PAYMENT:
    'Demo webhook is missing its source payment.',
  E2E_TEMPLATE_DATABASE_URL_MUST_POINT_TO_A_SEPARATE_TEMPLATE_DATABASE_NOT_DATABASE_URL:
    'E2E_TEMPLATE_DATABASE_URL must point to a separate template database, not DATABASE_URL.',
  E2E_TEMPLATE_MUST_BE_A_SEPARATE_DATABASE_WITH_E2E_IN_ITS_NAME:
    'E2E template must be a separate database with e2e in its name.',
  E2E_TEMPLATE_MUST_BE_ON_THE_SAME_LOCAL_POSTGRESQL_SERVER_AS_DATABASE_URL:
    'E2E template must be on the same local PostgreSQL server as DATABASE_URL.',
  ENVIRONMENT_VARIABLE_REQUIRED: (name: string) => `${name} must be set`,
  HOTEL_CANCELLATION_SETTINGS_USE_AN_INVALID_OR_OUTDATED_FORMAT_RUN_PNPM_DB_MIGRATE_BEFORE_PNPM_SEED_DEMO:
    'Hotel cancellation settings use an invalid or outdated format. Run `pnpm db:migrate` before `pnpm seed:demo`.',
  HOTEL_SETTINGS_ARE_MISSING_RUN_PNPM_SEED_BOOTSTRAP_FIRST:
    'Hotel settings are missing. Run `pnpm seed:bootstrap` first.',
  OWNER_EMAIL_IS_NOT_A_VALID_EMAIL_ADDRESS:
    'OWNER_EMAIL is not a valid email address',
  REFUSING_TO_RUN_DEMO_AND_E2E_SEED_DATA_ARE_NEVER_ALLOWED_WHEN_NODE_ENV_PRODUCTION:
    'Refusing to run: demo and E2E seed data are never allowed when NODE_ENV=production.',
  RUN_SEED_BOOTSTRAP_BEFORE_E2E_DATA: 'Run seed:bootstrap before E2E data.',
  SEED_AMENITY_MISSING: (key: string) =>
    `Amenity "${key}" is missing. Run \`pnpm seed:bootstrap\` first.`,
  SEED_DATE_INVALID: (value: string) =>
    `SEED_NOW is not a valid date: ${value}`,
  SEED_PASSWORD_INVALID: (variable: string, reason: string) =>
    `${variable}: ${reason}`,

  // Recovery and operational tooling
  AN_ACTIVE_OWNER_IDENTITY_IS_REQUIRED_FOR_THE_AUDIT_RECORD:
    'An active owner identity is required for the audit record',
  COMMAND_FAILED: (command: string, details: Uint8Array) =>
    `${command} failed: ${details}`,
  EXPLICIT_DISPOSABLE_DATABASE_URL_AND_RECOVERY_TEST_CONTAINER_ARE_REQUIRED:
    'Explicit disposable database URL and RECOVERY_TEST_CONTAINER are required',
  INVALID_TEST_CONTAINER_NAME: 'Invalid test container name',
  RECOVERY_VERIFICATION_REQUIRES_AN_EXPLICITLY_NAMED_LOCAL_QUILL_TEST_DATABASE:
    'Recovery verification requires an explicitly named local quill_test database',
  RESTORED_ALLOCATION_EXCLUSION_IS_MISSING:
    'Restored allocation exclusion is missing',
  RESTORED_ALLOCATION_HAS_ORPHANED_ROOMS:
    'Restored allocation has orphaned rooms',
  RESTORED_TABLE_COUNTS_DIFFER: 'Restored table counts differ',
  UNRESOLVED_BOOKING_REFUND_OR_DELIVERY_OBLIGATIONS_REQUIRE_REVIEW:
    'Unresolved booking, refund or delivery obligations require review',
  USAGE_PNPM_WORKER_RESUME_TASK_ID_OWNER_EMAIL_REASON_OF_AT_LEAST_10_CHARACTERS:
    'Usage: pnpm worker:resume <task-id> <owner-email> <reason of at least 10 characters>',
} as const;
