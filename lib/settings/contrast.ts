/**
 * WCAG 2.1 Color Contrast Utilities.
 */

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const sanitized = hex.replace('#', '').trim();
  if (sanitized.length === 3) {
    return {
      r: parseInt(sanitized[0] + sanitized[0], 16),
      g: parseInt(sanitized[1] + sanitized[1], 16),
      b: parseInt(sanitized[2] + sanitized[2], 16),
    };
  }
  if (sanitized.length === 6) {
    return {
      r: parseInt(sanitized.slice(0, 2), 16),
      g: parseInt(sanitized.slice(2, 4), 16),
      b: parseInt(sanitized.slice(4, 6), 16),
    };
  }
  return null;
}

/**
 * Computes sRGB relative luminance according to WCAG 2.1 definition.
 */
export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;

  const [rs, gs, bs] = [rgb.r / 255, rgb.g / 255, rgb.b / 255].map((val) => {
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Calculates contrast ratio between two hex colors: (L1 + 0.05) / (L2 + 0.05).
 * Returns a ratio between 1 and 21.
 */
export function getContrastRatio(hex1: string, hex2: string): number {
  const lum1 = getRelativeLuminance(hex1);
  const lum2 = getRelativeLuminance(hex2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  const ratio = (lighter + 0.05) / (darker + 0.05);
  return Math.round(ratio * 100) / 100;
}

export interface ContrastEvaluation {
  ratioAgainstWhite: number;
  ratioAgainstOffWhite: number;
  ratioWhiteTextOnColor: number;
  warnWhiteBackground: boolean;
  warnWhiteText: boolean;
}

export function evaluateColorContrast(colorHex: string): ContrastEvaluation {
  const white = '#FFFFFF';
  const offWhite = '#F9F9FB';

  const ratioAgainstWhite = getContrastRatio(colorHex, white);
  const ratioAgainstOffWhite = getContrastRatio(colorHex, offWhite);
  const ratioWhiteTextOnColor = getContrastRatio(white, colorHex);

  return {
    ratioAgainstWhite,
    ratioAgainstOffWhite,
    ratioWhiteTextOnColor,
    warnWhiteBackground: ratioAgainstWhite < 4.5,
    warnWhiteText: ratioWhiteTextOnColor < 4.5,
  };
}
