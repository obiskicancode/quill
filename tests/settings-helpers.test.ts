import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bpsToPercentage,
  minorToNaira,
  nairaToMinor,
  percentageToBps,
} from '../lib/rate-resolution';
import { evaluateColorContrast } from '../lib/settings/contrast';
import {
  calculateCancellationWorkedExample,
  calculatePricingWorkedExample,
  CANCELLATION_PRESETS,
  checkPolicyTextContradictions,
} from '../lib/settings/worked-examples';

describe('Settings Money, Percentage & Worked Examples Helpers', () => {
  it('1. Correctly converts 7.5% VAT into 750 basis points and vice versa', () => {
    const bps = percentageToBps(7.5);
    assert.strictEqual(bps, 750);

    const pct = bpsToPercentage(750);
    assert.strictEqual(pct, 7.5);
  });

  it('2. Correctly converts a levy of ₦1,500.50 into 150050 minor units and back to formatted Naira', () => {
    const minor = nairaToMinor('1,500.50');
    assert.strictEqual(minor, 150050);

    const formatted = minorToNaira(minor, true);
    assert.strictEqual(formatted, '1,500.50');
  });

  it('3. Handles boundary & out-of-range money values safely', () => {
    assert.strictEqual(nairaToMinor(-500), 0);
    assert.strictEqual(nairaToMinor('invalid'), 0);
    assert.strictEqual(minorToNaira(null), '0');
    assert.strictEqual(percentageToBps(NaN), 0);
  });

  it('4. Calculates 3-night stay pricing worked example under 7.5% VAT and 5% service charge', () => {
    // 3 nights @ ₦50,000 = ₦150,000 (15000000 minor)
    // 5% service charge = ₦7,500 (750000 minor)
    // Subtotal + Service = ₦157,500 (15750000 minor)
    // 7.5% VAT on ₦157,500 = ₦11,812.50 -> rounded to 1181250 minor
    // Total = ₦169,312.50
    const res = calculatePricingWorkedExample({
      sampleNights: 3,
      samplePricePerNightMinor: 5000000,
      taxBps: 750,
      serviceChargeBps: 500,
      priceDisplayIncludesTax: false,
      otherLevy: null,
    });

    assert.strictEqual(res.subtotalMinor, 15000000);
    assert.strictEqual(res.serviceChargeMinor, 750000);
    assert.strictEqual(res.taxMinor, 1181250);
    assert.strictEqual(res.totalMinor, 16931250);
  });

  it('5. Evaluates cancellation presets (flexible, moderate, strict, non-refundable)', () => {
    assert.strictEqual(CANCELLATION_PRESETS.flexible.freeCancellationHours, 24);
    assert.strictEqual(CANCELLATION_PRESETS.moderate.freeCancellationHours, 72);
    assert.strictEqual(CANCELLATION_PRESETS.strict.freeCancellationHours, 168);
    assert.strictEqual(
      CANCELLATION_PRESETS.non_refundable.freeCancellationHours,
      0,
    );

    // Test non-refundable stay simulation (all days return ₦0 refund)
    const nonRef = calculateCancellationWorkedExample({
      policyType: 'non_refundable',
      freeCancellationHours: 0,
      refundBpsAfterWindow: 0,
      samplePaidMinor: 15000000, // ₦150,000
    });

    assert.strictEqual(nonRef.examples.length, 3);
    for (const ex of nonRef.examples) {
      assert.strictEqual(ex.refundMinor, 0);
      assert.strictEqual(ex.retainedMinor, 15000000);
    }
  });

  it('6. Detects contradiction between written text and structured cancellation hours', () => {
    const warning = checkPolicyTextContradictions(
      'Guests can cancel free of charge up to 24 hours prior to arrival.',
      72, // structured is 72h
      0,
    );
    assert.ok(warning);
    assert.ok(warning.includes('24 hours'));
    assert.ok(warning.includes('72 hours'));
  });

  it('7. WCAG 2.1 color contrast checker flags ratios below 4.5:1', () => {
    // Light yellow on white has low contrast
    const lightYellow = evaluateColorContrast('#FFFF88');
    assert.strictEqual(lightYellow.warnWhiteBackground, true);

    // Dark green (#0D5C3A) on white passes AA (> 4.5:1)
    const darkGreen = evaluateColorContrast('#0D5C3A');
    assert.strictEqual(darkGreen.warnWhiteBackground, false);
    assert.ok(darkGreen.ratioAgainstWhite >= 4.5);
  });
});
