import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bedTypesFromConfig,
  emptyFilters,
  featuredRoomCards,
  matchesFilters,
} from '@/lib/rooms/catalog';
import { parseRoomQuery, serializeRoomQuery } from '@/lib/rooms/query';
import type { RoomType } from '@/types/rooms.types';

function room(name: string, bedConfig: string, popular = false): RoomType {
  return {
    id: name,
    name,
    slug: name,
    description: '',
    bedConfig,
    bedTypes: bedTypesFromConfig(bedConfig),
    sizeSqm: 0,
    maxAdults: 2,
    maxChildren: 0,
    extraBed: { available: false, feeNgn: null },
    basePriceNgn: 75000,
    weekendPriceNgn: null,
    showPrice: true,
    breakfastIncluded: false,
    taxesIncluded: false,
    minStayNights: 1,
    popular,
    amenities: [],
    images: [],
  };
}

test('bed filters recognize mixed configurations and treat sofa beds as a separate option', () => {
  const rooms = [
    room('double', '1 Double Bed'),
    room('single', '2 Single Beds'),
    room('king', '1 King Bed'),
    room('king-sofa', '1 King Bed and 1 Double Sofa Bed'),
    room('mixed', '1 King Bed, 1 Queen Bed and 1 Double Sofa'),
    room('unclassified', 'Ask about bedding'),
  ];
  const results = (beds: RoomType['bedTypes']) =>
    rooms
      .filter((room) => matchesFilters(room, { ...emptyFilters, beds }))
      .map((room) => room.id);

  assert.deepEqual(results(['king']), ['king', 'king-sofa', 'mixed']);
  assert.deepEqual(results(['queen']), ['mixed']);
  assert.deepEqual(results(['double']), ['double']);
  assert.deepEqual(results(['twin']), ['single']);
  assert.deepEqual(results(['sofa']), ['king-sofa', 'mixed']);
  assert.deepEqual(results(['double', 'sofa']), [
    'double',
    'king-sofa',
    'mixed',
  ]);
  assert.equal(results([]).length, rooms.length);

  const query = parseRoomQuery(new URLSearchParams('beds=twin,sofa,unknown'));
  assert.deepEqual(query.filters.beds, ['twin', 'sofa']);
  assert.equal(
    new URLSearchParams(serializeRoomQuery(query)).get('beds'),
    'twin,sofa',
  );
});

test('homepage fills its room cards in catalogue order and prioritizes featured rooms', () => {
  const rooms = ['first', 'second', 'third', 'fourth'].map((name) =>
    room(name, '1 King Bed'),
  );
  assert.deepEqual(
    featuredRoomCards(rooms).map((room) => room.id),
    ['first', 'second', 'third'],
  );
  rooms[3].popular = true;
  assert.deepEqual(
    featuredRoomCards(rooms).map((room) => room.id),
    ['fourth', 'first', 'second'],
  );
  assert.deepEqual(featuredRoomCards([]), []);
});
