import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zodResolver } from '@hookform/resolvers/zod';
import { createFormControl } from 'react-hook-form';

import { nullableNumberInputValue } from '../lib/forms/number-input';
import {
  ContactSettingsFormSchema,
  GeneralSettingsFormSchema,
  PricingSettingsFormSchema,
} from '../schemas/settings-admin.schema';

function numberInput(name: string, value: string) {
  return { name, type: 'number', value };
}

describe('Settings numeric input registration', () => {
  it('submits a fractional percent after the edited field loses focus', async () => {
    const form = createFormControl({
      resolver: zodResolver(PricingSettingsFormSchema),
      defaultValues: {
        taxPercent: 7.5,
        serviceChargePercent: 0,
        priceIncludesTax: false,
        secondaryCurrency: 'none',
        secondaryRate: '',
        otherLevyLabel: '',
        otherLevyNaira: '',
      },
    });
    const taxRate = form.register('taxPercent', { valueAsNumber: true });
    const target = numberInput(taxRate.name, '7.5');
    taxRate.ref(target);
    target.value = '0.01';
    await taxRate.onChange({ type: 'change', target });
    await taxRate.onBlur({ type: 'blur', target });

    let saved = false;
    await form.handleSubmit((payload) => {
      saved = true;
      assert.equal(payload.taxBps, 1);
      assert.equal(payload.serviceChargeBps, 0);
    })();
    assert.equal(saved, true);
  });

  it('preserves zero and clears an optional coordinate on submit', async () => {
    const form = createFormControl({
      resolver: zodResolver(ContactSettingsFormSchema),
      defaultValues: {
        settings: {
          address: 'Example address',
          city: 'Lagos',
          whatsappNumber: '',
          publicEmail: 'hello@example.com',
          contactFormRecipient: 'staff@example.com',
          latitude: 6.428123,
          longitude: null,
        },
        publicPhones: [],
      },
    });
    const latitude = form.register('settings.latitude', {
      setValueAs: nullableNumberInputValue,
    });
    const target = numberInput(latitude.name, '6.428123');
    latitude.ref(target);

    for (const [value, expected] of [
      ['0', 0],
      ['-6.428123', -6.428123],
      ['', null],
    ] as const) {
      target.value = value;
      await latitude.onChange({ type: 'change', target });
      await latitude.onBlur({ type: 'blur', target });

      let saved = false;
      await form.handleSubmit((payload) => {
        saved = true;
        assert.equal(payload.latitude, expected);
        assert.equal(payload.longitude, null);
      })();
      assert.equal(saved, true);
    }
  });

  it('keeps untouched review defaults null when submitting a year change', async () => {
    const form = createFormControl({
      resolver: zodResolver(GeneralSettingsFormSchema),
      defaultValues: {
        settings: {
          displayName: 'Quill Apartments',
          yearEstablished: 2024,
          publicSite: {
            bookingHref: '/rooms',
            nav: [],
            policies: [],
            trust: [],
            reviews: { rating: null, count: null },
          },
        },
      },
    });

    for (const review of ['rating', 'count'] as const) {
      const field = form.register(`settings.publicSite.reviews.${review}`, {
        setValueAs: nullableNumberInputValue,
      });
      field.ref(numberInput(field.name, ''));
    }

    const year = form.register('settings.yearEstablished');
    const target = numberInput(year.name, '2024');
    year.ref(target);
    target.value = '2025';
    await year.onChange({ type: 'change', target });
    await year.onBlur({ type: 'blur', target });

    let saved = false;
    await form.handleSubmit((payload) => {
      saved = true;
      assert.equal(payload.yearEstablished, 2025);
      assert.deepEqual(payload.publicSite?.reviews, {
        rating: null,
        count: null,
      });
    })();
    assert.equal(saved, true);
  });
});
