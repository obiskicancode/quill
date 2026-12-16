import { expect, test } from './fixtures';

test('policies follows the published contact hero when an upload replaces the initial image', async ({
  db,
  page,
}) => {
  await db.query(
    `UPDATE site_pages SET status = 'published', published_at = now(),
       hero_image_url = '/images/gallery/g-1.webp', hero_image_alt = 'Contact entrance'
       WHERE slug = 'contact'`,
  );
  await page.goto('/policies');
  await expect(page.getByAltText('Contact entrance')).toHaveAttribute(
    'src',
    /g-1\.webp/,
  );

  const uploaded =
    'https://objectstorage.eu-frankfurt-1.oraclecloud.com/n/example/b/site/o/contact.webp';
  await page.route(uploaded, (route) =>
    route.fulfill({
      path: 'public/images/gallery/g-1.webp',
      contentType: 'image/webp',
    }),
  );
  await db.query(
    "UPDATE site_pages SET hero_image_url=$1, hero_image_alt='Updated entrance' WHERE slug='contact'",
    [uploaded],
  );
  await page.reload();
  await expect(page.getByAltText('Updated entrance')).toHaveAttribute(
    'src',
    uploaded,
  );
  await expect(page.getByAltText('Contact entrance')).toHaveCount(0);
});
