import { addDays } from 'date-fns';

import { expect, test } from './fixtures';

test('checkout uses the WhatsApp gutter on phones and tablets', async ({
  page,
}) => {
  const now = new Date();
  const stay = new URLSearchParams({
    room: 'e2e-room',
    checkIn: addDays(now, 12).toISOString().slice(0, 10),
    checkOut: addDays(now, 14).toISOString().slice(0, 10),
    adults: '2',
    children: '0',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/checkout?${stay}`);

  const bar = page.locator('[data-slot="mobile-action-bar"]');
  const action = bar.locator('button[form="checkout-form"]');
  const fab = page.getByRole('link', { name: /chat with us on whatsapp/i });
  await expect(fab).toHaveCount(0);

  for (const width of [390, 768, 820, 1023]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(action).toBeVisible();
    const [barBox, actionBox, amountBox] = await Promise.all([
      bar.boundingBox(),
      action.boundingBox(),
      bar.locator('p').boundingBox(),
    ]);
    if (!barBox || !actionBox || !amountBox)
      throw new Error('Expected the checkout amount and action to be visible');

    const leftGutter = amountBox.x - barBox.x;
    const rightGutter = barBox.x + barBox.width - actionBox.x - actionBox.width;
    expect(rightGutter).toBeCloseTo(leftGutter);
  }

  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(bar).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rooms/e2e-room');
  await expect(fab).toBeVisible();
  const roomBar = page.locator(
    '[data-slot="mobile-action-bar"][data-until="lg"]',
  );
  await expect(roomBar).toHaveCSS('padding-right', '88px');
});
