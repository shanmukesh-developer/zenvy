// ZenWe load test (k6). Run against a STAGING copy of the backend with synthetic data, never production.
//
//   k6 run -e BASE_URL=https://staging.example -e STAGE=250 -e LOADTEST_KEY=... backend/loadtest/zenwe-k6-2026-12-06.js
//
// STAGE = peak virtual users of the browse scenario (50, 100, 250, 500, 750, 1000, 1500, 2000).
// LOADTEST_KEY (same value as the staging server's env) skips the per-IP rate limits only; auth is unchanged.
// Orders: ORDER_TOKEN = JWT of a synthetic test customer on staging; the order scenario quotes and places
// Cash-on-delivery orders with an Idempotency-Key, then cancels them (nothing reaches a real store).
//
// Safety: refuses to run when BASE_URL is the live Render API unless PROD_READONLY=1, which forces the
// browse scenario only, at most 20 VUs (a smoke check, not a load test).
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || '').replace(/\/$/, '');
const LIVE = /hostelbites-backend-jwmt\.onrender\.com/.test(BASE);
if (!BASE) throw new Error('Set BASE_URL to a staging backend.');
if (LIVE && __ENV.PROD_READONLY !== '1') throw new Error('BASE_URL is production. Use staging, or PROD_READONLY=1 for a 20-VU read-only smoke check.');

const PEAK = LIVE ? Math.min(20, Number(__ENV.STAGE || 20)) : Number(__ENV.STAGE || 50);
const ORDERS = !LIVE && !!__ENV.ORDER_TOKEN;
const headers = { 'Content-Type': 'application/json', ...(__ENV.LOADTEST_KEY ? { 'X-Loadtest-Key': __ENV.LOADTEST_KEY } : {}) };

const homeTrend = new Trend('zenwe_home_ms', true);
const menuTrend = new Trend('zenwe_menu_ms', true);
const searchTrend = new Trend('zenwe_search_ms', true);
const orderTrend = new Trend('zenwe_order_ms', true);
const orderDup = new Rate('zenwe_order_duplicates');

export const options = {
  scenarios: {
    // Students opening the app at lunch: home, a store menu, search, images.
    browse: {
      executor: 'ramping-vus', exec: 'browse', startVUs: 0,
      stages: [{ duration: '1m', target: Math.ceil(PEAK / 2) }, { duration: '2m', target: PEAK }, { duration: '3m', target: PEAK }, { duration: '1m', target: 0 }],
    },
    // About 2% of browsing users place an order in the peak minutes.
    ...(ORDERS ? { order: {
      executor: 'ramping-arrival-rate', exec: 'order', startRate: 0, timeUnit: '1m', preAllocatedVUs: 20, maxVUs: 200,
      stages: [{ duration: '1m', target: Math.ceil(PEAK * 0.02) }, { duration: '5m', target: Math.ceil(PEAK * 0.02) }, { duration: '1m', target: 0 }],
    } } : {}),
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    zenwe_home_ms: ['p(95)<500'],
    zenwe_menu_ms: ['p(95)<500'],
    zenwe_search_ms: ['p(95)<500'],
    ...(ORDERS ? { zenwe_order_ms: ['p(95)<1500'], zenwe_order_duplicates: ['rate==0'] } : {}),
  },
};

let stores = [];
export function setup() {
  const r = http.get(`${BASE}/api/users/restaurants?fields=summary`, { headers });
  const list = r.status === 200 ? r.json() : [];
  return { stores: (Array.isArray(list) ? list : []).slice(0, 40).map((s) => s.id || s._id).filter(Boolean) };
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const WORDS = ['biryani', 'chicken', 'paneer', 'egg', 'pizza', 'juice', 'rice', 'noodles', 'shawarma', 'tea'];

export function browse(data) {
  stores = data.stores || [];
  group('home', () => {
    const t = Date.now();
    const a = http.batch([
      ['GET', `${BASE}/api/users/restaurants?fields=summary`, null, { headers }],
      ['GET', `${BASE}/api/config/sections`, null, { headers }],
      ['GET', `${BASE}/api/config/home-slideshow`, null, { headers }],
    ]);
    homeTrend.add(Date.now() - t);
    check(a[0], { 'home 200': (r) => r.status === 200 });
  });
  sleep(2 + Math.random() * 3);
  if (stores.length) group('menu', () => {
    const r = http.get(`${BASE}/api/users/restaurants/${pick(stores)}`, { headers });
    menuTrend.add(r.timings.duration);
    check(r, { 'menu 200': (x) => x.status === 200 });
  });
  sleep(3 + Math.random() * 4);
  group('search', () => {
    const r = http.get(`${BASE}/api/search?q=${pick(WORDS)}`, { headers });
    searchTrend.add(r.timings.duration);
    check(r, { 'search 200': (x) => x.status === 200 });
  });
  sleep(4 + Math.random() * 6);
}

export function order(data) {
  const auth = { ...headers, Authorization: `Bearer ${__ENV.ORDER_TOKEN}` };
  const storeId = pick(data.stores || []);
  if (!storeId) return;
  const menu = http.get(`${BASE}/api/users/restaurants/${storeId}`, { headers }).json();
  const item = ((menu && menu.menu) || []).find((m) => m.isAvailable !== false);
  if (!item) return;
  // Same body as customer-mobile/app/checkout.tsx (toOrderLine). Synthetic test customer on staging only.
  const body = JSON.stringify({ items: [{ menuItemId: item.id || item._id, quantity: 1, name: item.name }], paymentMethod: 'COD', deliveryAddress: 'Load test gate', campus: __ENV.CAMPUS || 'srm-ap', deliverySlot: 'ASAP' });
  const key = `k6-${__VU}-${__ITER}-${Date.now()}`;
  const t = Date.now();
  const r1 = http.post(`${BASE}/api/orders`, body, { headers: { ...auth, 'Idempotency-Key': key } });
  // Same key again (a phone retrying on a bad network): must return the same order, never a second one.
  const r2 = http.post(`${BASE}/api/orders`, body, { headers: { ...auth, 'Idempotency-Key': key } });
  orderTrend.add(Date.now() - t);
  const id1 = r1.status < 300 ? (r1.json('_id') || r1.json('id')) : null;
  const id2 = r2.status < 300 ? (r2.json('_id') || r2.json('id')) : null;
  orderDup.add(!!id1 && !!id2 && id1 !== id2);
  check(r1, { 'order placed': (x) => x.status === 201 || x.status === 200 });
  if (id1) http.put(`${BASE}/api/orders/${id1}/cancel`, JSON.stringify({ reason: 'load test' }), { headers: auth });
}
