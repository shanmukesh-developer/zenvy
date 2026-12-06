const { getRestaurantModel } = require('../models/Restaurant');
const { getMenuItemModel } = require('../models/MenuItem');
const { Op } = require('sequelize');
const { stripItemSecrets } = require('../utils/publicFields');
// In-Campus Booking stalls are pickup-only (owner, 30 Oct 2026): they are found under In-Campus Booking, never in
// search, which opens the delivery store page (a dish added there was refused at checkout as BOOKING_ONLY_STALL).
const NOT_BOOKING_STALL = { [Op.or]: [{ campusBookingEnabled: false }, { campusBookingEnabled: null }] };

// Real rating only (0 = not rated yet → null, the app shows "New").
const realRating = (r) => (Number(r) > 0 ? Number(r) : null);
// LIKE wildcards typed by users are treated as plain spaces.
const cleanQuery = (q) => String(q || '').replace(/[%_]/g, ' ').trim().slice(0, 60);

// P1: responseCache key. The response depends only on the cleaned query (never on the caller), so
// /api/search and /api/users/search share entries. ASCII queries are lower-cased (ILIKE on Postgres
// and SQLite's LIKE are case-insensitive for ASCII); anything else keeps its exact spelling.
const searchCacheKey = (req) => {
  const raw = req && req.query ? req.query.q : '';
  const q = cleanQuery(Array.isArray(raw) ? raw[raw.length - 1] : raw);
  // Results differ per college (?college=srmap: only stores serving it), so the college is part of the key.
  const college = require('../utils/campuses').normalizeKey(req && req.query && req.query.college) || '';
  if (q.length < 2) return `search|trending|c=${college}`;
  return `search|q=${/^[ -~]*$/.test(q) ? q.toLowerCase() : q}|c=${college}`;
};

// @desc    Global search across restaurants and menu items
// @route   GET /api/search
const globalSearch = async (req, res) => {
  const q = cleanQuery(req.query.q);
  // ?college=srmap: only stores (and their items) that serve the student's college; a few more rows are read so the
  // filtered list still fills up.
  const campuses = require('../utils/campuses');
  const college = campuses.normalizeKey(req.query.college);
  const more = (n) => (college ? n * 4 : n);
  const serves = (store) => campuses.storeServes(store, college);
  
  try {
    const Restaurant = getRestaurantModel();
    const MenuItem = getMenuItemModel();
    
    // Check dialect to use appropriate case-insensitive operator
    const dialect = Restaurant.sequelize.getDialect();
    const likeOp = dialect === 'postgres' ? Op.iLike : Op.like;

    if (!q || q.trim().length < 2) {
      // Return Trending/Featured if no query
      // This is the food search (groceries search the catalogue), so the empty-search suggestions come from food
      // stores only (3 Nov 2026: the first available items in table order were six pickles).
      const FOOD_TYPES = { [Op.in]: ['RESTAURANT', 'LOCAL_VENDOR'] };
      // Independent reads: one round trip of wall time, not two.
      const [trendingRestaurants, trendingItems] = await Promise.all([
        Restaurant.findAll({
          where: { isActive: true, vendorType: FOOD_TYPES, ...(await require('../utils/receiptSettings').listingWhere()), [Op.and]: [NOT_BOOKING_STALL] },
          order: [['rating', 'DESC NULLS LAST']], // Postgres puts NULL first on plain DESC
          limit: more(4)
        }).then((rows) => rows.filter(serves).slice(0, 4)),
        MenuItem.findAll({
          where: { isAvailable: true },
          limit: more(6),
          include: [{ model: Restaurant, as: 'restaurant', attributes: ['id', 'name', 'imageUrl', 'vendorType', 'visibleCampuses'], where: { isActive: true, vendorType: FOOD_TYPES, ...(await require('../utils/receiptSettings').listingWhere()), [Op.and]: [NOT_BOOKING_STALL] } }]
        }).then((rows) => rows.filter((it) => serves(it.restaurant)).slice(0, 6)),
      ]);

      return res.json({
        restaurants: trendingRestaurants.map(r => ({
          _id: r.id, id: r.id, name: r.name, location: r.location, imageUrl: r.imageUrl, vendorType: r.vendorType, rating: realRating(r.rating)
        })),
        items: trendingItems.map(item => {
          const itemJSON = stripItemSecrets(item.toJSON());
          return {
            ...itemJSON,
            _id: itemJSON.id,
            restaurantId: { _id: itemJSON.restaurantId, name: itemJSON.restaurant ? itemJSON.restaurant.name : null, vendorType: itemJSON.restaurant ? itemJSON.restaurant.vendorType : null }
          };
        }),
        isTrending: true
      });
    }

    // Restaurants by name and menu items by name / description / category: independent reads, run
    // together (one round trip of wall time, not several).
    // Items: the first ITEM_LIMIT matches in any store, plus up to STALL_ITEM_LIMIT from Local stalls, read on their
    // own (phone test 6 Dec 2026: "lollipop" matched more than 15 restaurant dishes, so the unordered 15-row read
    // never reached Biryani Nation's or any other stall's dishes). One extra row tells whether the list was cut.
    const ITEM_LIMIT = 30;
    const STALL_ITEM_LIMIT = 10;
    const { LOCAL_VENDOR_TYPES } = require('../utils/vendorTypes');
    const listing = await require('../utils/receiptSettings').listingWhere();
    const itemWhere = {
      [Op.and]: [
        { isAvailable: true },
        {
          [Op.or]: [
            { name: { [likeOp]: `%${q}%` } },
            { description: { [likeOp]: `%${q}%` } },
            { category: { [likeOp]: `%${q}%` } }
          ]
        }
      ]
    };
    const itemRead = (storeWhere, n) => MenuItem.findAll({
      where: itemWhere,
      include: [{ model: Restaurant, as: 'restaurant', attributes: ['id', 'name', 'imageUrl', 'vendorType', 'visibleCampuses'], where: { isActive: true, ...listing, ...storeWhere, [Op.and]: [NOT_BOOKING_STALL] } }],
      limit: more(n + 1)
    }).then((rows) => rows.filter((it) => serves(it.restaurant)));
    const [restaurants, anyItems, stallItems] = await Promise.all([Restaurant.findAll({
      where: {
        name: { [likeOp]: `%${q}%` },
        isActive: true, ...listing, [Op.and]: [NOT_BOOKING_STALL]
      },
      limit: more(5)
    }).then((rows) => rows.filter(serves).slice(0, 5)),
    itemRead({}, ITEM_LIMIT),
    itemRead({ vendorType: { [Op.in]: LOCAL_VENDOR_TYPES } }, STALL_ITEM_LIMIT)]);
    const itemsCapped = anyItems.length > ITEM_LIMIT || stallItems.length > STALL_ITEM_LIMIT;
    const seen = new Set();
    const ql = q.toLowerCase();
    const menuItems = [...anyItems.slice(0, ITEM_LIMIT), ...stallItems.slice(0, STALL_ITEM_LIMIT)]
      .filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)))
      // Dishes whose name matches come before ones matched only by description or category.
      .map((it, i) => ({ it, i, byName: String(it.name || '').toLowerCase().includes(ql) ? 0 : 1 }))
      .sort((a, b) => (a.byName - b.byName) || (a.i - b.i))
      .map((x) => x.it);

    // Transform menuItems to match the expected format
    const items = menuItems.map(item => {
      const itemJSON = stripItemSecrets(item.toJSON());
      if (itemJSON.restaurant) delete itemJSON.restaurant.visibleCampuses;
      return {
        ...itemJSON,
        _id: itemJSON.id,
        restaurantId: {
          _id: itemJSON.restaurantId,
          name: itemJSON.restaurant ? itemJSON.restaurant.name : null,
          vendorType: itemJSON.restaurant ? itemJSON.restaurant.vendorType : null
        }
      };
    });

    res.json({
      restaurants: restaurants.map(r => ({
        _id: r.id,
        id: r.id,
        name: r.name,
        location: r.location,
        imageUrl: r.imageUrl,
        vendorType: r.vendorType,
        rating: realRating(r.rating)
      })),
      items,
      // true when more dishes matched than were sent (the app shows "30+" rather than the list size).
      itemsCapped
    });
  } catch (error) {
    console.error('[SEARCH_ERROR]', error);
    res.status(500).json({ message: 'Search is having a moment. Please try again.' });
  }
};

module.exports = { globalSearch, searchCacheKey };
