import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { HotelSettings } from '../db/types';
import {
  evaluateGoLiveChecklist,
  type GoLiveStats,
} from '../lib/settings/go-live';

describe('Go-Live Checklist Evaluator', () => {
  const completeSettings: Partial<HotelSettings> = {
    address: 'Plot 14 Victoria Island',
    city: 'Lagos',
    publicEmail: 'info@quillapartments.com',
    publicPhones: ['+23412345678'],
    whatsappNumber: '+2348012345678',
    checkInTime: '14:00:00',
    checkOutTime: '12:00:00',
    taxBps: 750,
    serviceChargeBps: 500,
    allowOnlinePayment: true,
    allowBankTransfer: true,
    cancellationPolicyType: 'moderate',
    description: 'Luxury hotel and apartments',
  };

  const completeStats: GoLiveStats = {
    activeRoomTypesWithCoverPhotoCount: 2,
    onlineProviderConnected: true,
    activeBankAccountsCount: 1,
    policiesPublished: true,
    activeAlertEmailRecipientsCount: 1,
    lastTestEmailSentWithin30Days: true,
  };

  it('1. Returns 9 of 9 ready and isFullyReady=true when all conditions pass', () => {
    const res = evaluateGoLiveChecklist(completeSettings, completeStats);
    assert.strictEqual(res.readyCount, 9);
    assert.strictEqual(res.totalCount, 9);
    assert.strictEqual(res.isFullyReady, true);
    assert.strictEqual(
      res.items.every((item) => item.isReady),
      true,
    );
  });

  it('2. Item 1 fails if contact details are incomplete', () => {
    const broken = { ...completeSettings, publicEmail: null };
    const res = evaluateGoLiveChecklist(broken, completeStats);
    const item = res.items.find((i) => i.id === 'contact_details');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
    assert.strictEqual(res.readyCount, 8);
    assert.strictEqual(res.isFullyReady, false);
  });

  it('3. Item 2 fails if check-in or check-out times are missing', () => {
    const broken = {
      ...completeSettings,
      checkInTime: null as unknown as string,
    };
    const res = evaluateGoLiveChecklist(broken, completeStats);
    const item = res.items.find((i) => i.id === 'checkin_checkout');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });

  it('4. Item 3 passes with explicit 0% tax and 0% service charge', () => {
    const zeroTax = { ...completeSettings, taxBps: 0, serviceChargeBps: 0 };
    const res = evaluateGoLiveChecklist(zeroTax, completeStats);
    const item = res.items.find((i) => i.id === 'pricing_tax');
    assert.ok(item);
    assert.strictEqual(item.isReady, true);
  });

  it('5. Item 4 fails if no active room type has a cover photo', () => {
    const noRooms = { ...completeStats, activeRoomTypesWithCoverPhotoCount: 0 };
    const res = evaluateGoLiveChecklist(completeSettings, noRooms);
    const item = res.items.find((i) => i.id === 'active_room_type');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });

  it('6. Item 5 fails if online payments enabled but provider disconnected', () => {
    const disconnected = { ...completeStats, onlineProviderConnected: false };
    const res = evaluateGoLiveChecklist(completeSettings, disconnected);
    const item = res.items.find((i) => i.id === 'payment_methods');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });

  it('7. Item 5 fails if bank transfer accepted but no active bank accounts', () => {
    const noBanks = { ...completeStats, activeBankAccountsCount: 0 };
    const res = evaluateGoLiveChecklist(completeSettings, noBanks);
    const item = res.items.find((i) => i.id === 'payment_methods');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });

  it('8. Item 8 fails if no email recipient receives booking alerts', () => {
    const noAlerts = { ...completeStats, activeAlertEmailRecipientsCount: 0 };
    const res = evaluateGoLiveChecklist(completeSettings, noAlerts);
    const item = res.items.find((i) => i.id === 'alert_recipients');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });

  it('9. Item 9 fails if no test email sent in the last 30 days', () => {
    const staleTest = {
      ...completeStats,
      lastTestEmailSentWithin30Days: false,
    };
    const res = evaluateGoLiveChecklist(completeSettings, staleTest);
    const item = res.items.find((i) => i.id === 'test_email');
    assert.ok(item);
    assert.strictEqual(item.isReady, false);
  });
});
