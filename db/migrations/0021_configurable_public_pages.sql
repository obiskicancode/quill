INSERT INTO
  site_pages (
    slug,
    title,
    intro,
    template,
    status,
    hero_image_url,
    hero_image_alt,
    content,
    meta_description,
    published_at
  )
VALUES
  (
    'rooms',
    'Rooms & Accommodation',
    'Add your dates to see the total for your stay, including taxes and fees.',
    'default',
    'published',
    NULL,
    NULL,
    '{"body":[],"bodyMarkdown":"","structured":{}}',
    'Compare rooms and apartments, check availability for your dates and book direct.',
    CURRENT_TIMESTAMP
  ),
  (
    'enquiry',
    'Booking enquiry',
    'Check dates, ask about a group stay or reserve a room by enquiry. We reply within a few hours.',
    'default',
    'published',
    '/images/pages/contact-hero.webp',
    'A guest asking a question at reception',
    '{"body":[],"bodyMarkdown":"","structured":{}}',
    'Ask about dates and room availability before you book. We will get back to you quickly.',
    CURRENT_TIMESTAMP
  )
ON CONFLICT (slug) DO NOTHING;
