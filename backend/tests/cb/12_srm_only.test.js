// In-Campus Booking is for SRM AP students only (owner, 5 Dec 2026): Amrita sees no counters and cannot book;
// no college (older apps) still works for SRM.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const H = require('../c5/helpers');

test('booking colleges: SRM and unknown yes, Amrita no', () => {
  const { bookingCollegeOk, BOOKING_COLLEGES } = H.r('modules/campusBooking/services/stalls');
  assert.deepEqual([...BOOKING_COLLEGES], ['srmap']);
  assert.equal(bookingCollegeOk('srmap'), true);
  assert.equal(bookingCollegeOk(null), true);
  assert.equal(bookingCollegeOk('amrita'), false);
});
