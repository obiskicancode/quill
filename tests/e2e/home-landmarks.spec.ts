import { expect, test } from './fixtures';

test('Find us follows published attractions in admin order, not legacy copy', async ({
  db,
  page,
}) => {
  // The disposable E2E template seeds the homepage as a draft.
  const published = await db.query(
    "UPDATE site_pages SET status = 'published', published_at = now() WHERE slug = 'home'",
  );
  expect(published.rowCount).toBe(1);
  await db.query('DELETE FROM nearby_attractions');
  await db.query(`
    INSERT INTO nearby_attractions (name, distance, sort_order, is_active)
    VALUES
      ('Hidden attraction', 'Keep private', 0, false),
      ('Rooftop Garden', 'Victoria Island', 40, true),
      ('Neighbourhood Museum', 'Lekki', 10, true),
      ('Art Centre', NULL, 20, true),
      ('Market Square', 'Ikoyi', 30, true),
      ('Fifth attraction', 'Beyond the homepage limit', 50, true)
  `);

  await page.goto('/');
  const landmarks = page.getByRole('list', { name: 'Nearby landmarks' });
  await expect(landmarks.getByRole('listitem')).toHaveText([
    'Neighbourhood Museum, Lekki',
    'Art Centre',
    'Market Square, Ikoyi',
    'Rooftop Garden, Victoria Island',
  ]);

  await db.query(`
    UPDATE nearby_attractions
       SET distance = 'Lekki Phase 1', sort_order = 25
     WHERE name = 'Neighbourhood Museum'
  `);
  await page.reload();
  await expect(landmarks.getByRole('listitem')).toHaveText([
    'Art Centre',
    'Neighbourhood Museum, Lekki Phase 1',
    'Market Square, Ikoyi',
    'Rooftop Garden, Victoria Island',
  ]);

  await db.query('UPDATE nearby_attractions SET is_active = false');
  await page.reload();
  await expect(landmarks).toHaveCount(0);
});
