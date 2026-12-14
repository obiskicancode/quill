export const DEFAULT_BOOKING_LINK = '/checkout';

export const DEFAULT_NAVIGATION = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Rooms', href: '/rooms' },
  { label: 'Amenities', href: '/amenities' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Contact', href: '/contact' },
];

export const DEFAULT_POLICY_LINKS = [
  { label: 'Terms', href: '/policies/terms' },
  { label: 'Privacy', href: '/policies/privacy' },
  { label: 'Cancellation', href: '/policies/cancellation-policy' },
  { label: 'House rules', href: '/policies/house-rules' },
];

export const TRUST_BADGES = [
  { id: 'reviews', label: 'Google reviews' },
  { id: 'secure-payment', label: 'Secure payments' },
  { id: 'free-cancellation', label: 'Free cancellation' },
  { id: 'power-security', label: 'Reliable power and security' },
] as const;

export const MAX_MENU_LINKS = 8;
