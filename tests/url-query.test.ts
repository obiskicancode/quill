import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { bookingStayPatch, parseBookingStay } from '../lib/booking/query';
import { parseGalleryView } from '../lib/content/gallery-query';
import { enquiryQueryString, parseEnquiryQuery } from '../lib/enquiries/query';
import {
  patchQuery,
  queryEnum,
  queryInteger,
  queryUuid,
} from '../lib/url-query';
import type { GalleryImageRecord } from '../types/content.types';

const id = '12345678-1234-4234-8234-123456789012';

describe('URL view state', () => {
  it('patches repeated filters atomically without dropping unrelated parameters', () => {
    const query = patchQuery(
      'type=general&type=corporate&page=4&utm_source=mail',
      {
        type: ['event_conference', 'group_booking'],
        page: null,
        tab: 'all',
      },
    );
    assert.deepEqual(query.getAll('type'), [
      'event_conference',
      'group_booking',
    ]);
    assert.equal(query.has('page'), false);
    assert.equal(query.get('utm_source'), 'mail');
    assert.equal(query.get('tab'), 'all');
    assert.deepEqual(
      patchQuery(query.toString(), { type: [] }).getAll('type'),
      [],
    );
  });

  it('validates enum, identifier and numeric parameters', () => {
    const query = new URLSearchParams({ tab: 'unknown', staff: id });
    assert.equal(
      queryEnum(query, 'tab', ['profile', 'sessions'] as const, 'profile'),
      'profile',
    );
    assert.equal(queryUuid(query, 'staff'), id);
    assert.equal(queryUuid(new URLSearchParams('staff=bad'), 'staff'), null);
    for (const page of [
      '0',
      '-1',
      'NaN',
      'Infinity',
      '1.5',
      '2oops',
      '9007199254740992',
      '101',
      '',
    ]) {
      assert.equal(
        queryInteger(new URLSearchParams({ page }), 'page', 1, 1, 100),
        1,
      );
    }
    assert.equal(
      queryInteger(new URLSearchParams('page=25'), 'page', 1, 1, 100),
      25,
    );
  });

  it('sanitizes malformed enquiry fields independently and preserves valid filters', () => {
    const view = parseEnquiryQuery(
      new URLSearchParams(
        `tab=invalid&page=NaN&pageSize=999&sort=unknown&from=2026-02-30&assignedTo=${id}&q=booking&type=general&type=corporate&overdue=true`,
      ),
    );
    assert.equal(view.tab, 'new');
    assert.equal(view.page, 1);
    assert.equal(view.pageSize, 25);
    assert.equal(view.sort, 'createdAt');
    assert.equal(view.from, undefined);
    assert.equal(view.assignedTo, id);
    assert.equal(view.q, 'booking');
    assert.deepEqual(view.type, ['general', 'corporate']);
    assert.equal(view.overdue, true);
    assert.deepEqual(
      parseEnquiryQuery(new URLSearchParams(enquiryQueryString(view))),
      view,
    );
  });

  it('recovers shared photos outside a gallery filter and ignores missing photos', () => {
    const photo: GalleryImageRecord = {
      id,
      category: 'rooms',
      roomTypeId: 'suite',
      facilityId: null,
      url: '/photo.jpg',
      thumbnailUrl: '/thumb.jpg',
      altText: 'Suite',
      caption: '',
      width: 1000,
      height: 750,
      sortOrder: 0,
      isPublished: true,
      color: null,
      blurDataURL: null,
    };
    const other: GalleryImageRecord = {
      ...photo,
      id: 'another-photo',
      category: 'dining',
      roomTypeId: null,
    };
    assert.deepEqual(
      parseGalleryView(new URLSearchParams(`category=dining&image=${id}`), [
        photo,
        other,
      ]),
      { category: 'all', room: null, imageId: id, page: 1 },
    );
    assert.deepEqual(
      parseGalleryView(
        new URLSearchParams('category=invalid&image=missing&page=-2'),
        [photo],
      ),
      { category: 'all', room: null, imageId: null, page: 1 },
    );
    assert.equal(
      parseGalleryView(
        new URLSearchParams('category=rooms&room=suite&page=2'),
        [photo],
      ).page,
      2,
    );
  });
  it('leaves identical patches unchanged so they do not add history entries', () => {
    const search = 'page=3&type=general&type=corporate&q=room';
    assert.equal(
      patchQuery(search, {
        page: 3,
        type: ['general', 'corporate'],
        missing: null,
      }).toString(),
      search,
    );
  });

  it('preserves partial booking dates and applies extra-bed rules atomically', () => {
    const room = {
      baseGuests: 2,
      extraBed: { available: true, priceMinor: 1000, maxExtra: 1 },
    };
    let params = new URLSearchParams(
      'checkIn=2026-12-20&adults=2&utm_source=email',
    );
    assert.equal(parseBookingStay(params, room).checkOut, null);
    params = patchQuery(
      params.toString(),
      bookingStayPatch(params, room, { adults: 3 }),
    );
    assert.equal(parseBookingStay(params, room).extraBed, true);
    params = patchQuery(
      params.toString(),
      bookingStayPatch(params, room, { extraBed: false }),
    );
    assert.equal(params.get('extraBed'), '0');
    params = patchQuery(
      params.toString(),
      bookingStayPatch(params, room, { checkOut: '2026-12-23' }),
    );
    assert.equal(parseBookingStay(params, room).extraBed, false);
    params = patchQuery(
      params.toString(),
      bookingStayPatch(params, room, { adults: 2 }),
    );
    params = patchQuery(
      params.toString(),
      bookingStayPatch(params, room, { adults: 3 }),
    );
    assert.equal(parseBookingStay(params, room).extraBed, true);
    assert.equal(params.get('checkIn'), '2026-12-20');
    assert.equal(params.get('checkOut'), '2026-12-23');
    assert.equal(params.get('utm_source'), 'email');
  });
});
