export const HOME_SECTION_LABELS = {
  search: 'Availability search',
  intro: 'Introduction',
  rooms: 'Rooms',
  amenities: 'Amenities',
  gallery: 'Gallery',
  reviews: 'Guest reviews',
  location: 'Location',
  cta: 'Booking call to action',
} as const;

export type HomeSection = keyof typeof HOME_SECTION_LABELS;

export const HOME_COPY = {
  heroBookLabel: 'Book Now',
  heroChatLabel: 'Chat on WhatsApp',
  introLinkLabel: 'Learn more about us',
  roomsHeading: 'Rooms and apartments',
  roomsIntro: 'Prices are per night.',
  roomsLinkLabel: 'See all rooms',
  amenitiesHeading: 'Amenities',
  amenitiesLinkLabel: 'See all amenities',
  galleryHeading: 'Photo gallery',
  galleryLinkLabel: 'View full gallery',
  reviewsHeading: 'What guests say',
  locationHeading: 'Find us',
  ctaChatLabel: 'Chat on WhatsApp',
} as const;
