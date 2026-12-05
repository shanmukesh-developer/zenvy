// Home "rent due" counts only current tenants without a received rent record for this month. A tenant who paid
// and then moved out this month must not lower the due count of the tenants still living there (it did: due was
// confirmed tenants minus ALL received records, so the Home tile disagreed with the Payments tab).
const test = require('node:test');
const assert = require('node:assert');
const H = require('./helpers');

let admin; let pg; let room; let owner;
const ymd = (days) => new Date(Date.now() + 330 * 60 * 1000 + days * 86400000).toISOString().slice(0, 10);
const month = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 7);

const moveIn = async () => {
  const student = await H.mkUser();
  const req = await H.api('POST', `/api/pg/${room.id}/book`, student.token, { checkInDate: ymd(0) });
  assert.strictEqual(req.status, 201, JSON.stringify(req.body));
  const acc = await H.api('POST', `/api/pg-owner/bookings/${req.body.booking.id}/accept`, owner.token, {});
  assert.strictEqual(acc.status, 200, JSON.stringify(acc.body));
  return req.body.booking.id;
};

test.before(async () => {
  await H.setup();
  admin = await H.mkUser({ role: 'admin' });
  pg = await H.mkPg(admin);
  room = await H.mkRoom(admin, pg.id, { totalBeds: 4, availableBeds: 4, pricePerBed: 6000 });
  owner = await H.readyOwner(admin, [pg.id]);
});
test.after(H.teardown);

test('a paid tenant who moved out does not hide the rent still due from current tenants', async () => {
  const m = month();
  const staying1 = await moveIn();
  await moveIn();
  const leaving = await moveIn();

  const paid = await H.api('POST', '/api/pg-owner/rent', owner.token, { bookingId: leaving, month: m, method: 'upi' });
  assert.strictEqual(paid.status, 201, JSON.stringify(paid.body));
  const out = await H.api('POST', `/api/pg-owner/bookings/${leaving}/move-out`, owner.token, {});
  assert.strictEqual(out.status, 200, JSON.stringify(out.body));

  let home = await H.api('GET', '/api/pg-owner/home', owner.token);
  assert.strictEqual(home.status, 200, JSON.stringify(home.body));
  assert.strictEqual(home.body.counts.tenants, 2);
  assert.strictEqual(home.body.counts.rentReceived, 1, 'the moved-out tenant did pay this month');
  assert.strictEqual(home.body.counts.rentDue, 2, 'both tenants still living there owe this month');

  const paid2 = await H.api('POST', '/api/pg-owner/rent', owner.token, { bookingId: staying1, month: m, method: 'cash' });
  assert.strictEqual(paid2.status, 201, JSON.stringify(paid2.body));
  home = await H.api('GET', '/api/pg-owner/home', owner.token);
  assert.strictEqual(home.body.counts.rentReceived, 2);
  assert.strictEqual(home.body.counts.rentDue, 1);
});
