import localFont from 'next/font/local';

export const displayFont = localFont({
  src: './fonts/YoungSerif.ttf',
  weight: '400',
  variable: '--font-display',
  display: 'swap',
});
export const bodyFont = localFont({
  src: './fonts/Figtree.ttf',
  weight: '300 900',
  variable: '--font-body',
  display: 'swap',
});
