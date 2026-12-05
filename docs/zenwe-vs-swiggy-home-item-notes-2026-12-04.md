# ZenWe vs Swiggy: Home page and item section (secret experiment, 4 Dec 2026)

Private notes. Never push.

## Goal
Compare these between ZenWe (customer app) and Swiggy, on the owner's phone:
1. Home page: layout, order of sections, header, search, banners, categories, restaurant cards.
2. Item section (restaurant menu and dish cards): photo size, price, veg/non-veg mark, ADD button, options, basket bar.
3. Graphics Swiggy uses: illustration style, icons, colours, shadows, rounded corners, motion, offer badges.

Then decide what ZenWe should take into the secret version. Swiggy's own images, logos and art are not copied; only ideas for layout and style are used, with our own art (see the realistic cut-out art rule).

## Status
- 4 Dec: the PC could not see the phone. adb found no device by USB or Wi-Fi; only Windows Phone Link is running.
- Needed: USB debugging on and "Allow" tapped on the phone, or Wireless debugging pairing.

## Screens to capture (saved under docs/swiggy-compare-2026-12-04/)
| # | ZenWe | Swiggy |
|---|-------|--------|
| 1 | Home, top (no scroll) | Home, top (no scroll) |
| 2 | Home, scrolled once | Home, scrolled once |
| 3 | Home, scrolled to the restaurant list | Home, scrolled to the restaurant list |
| 4 | Restaurant menu, top | Restaurant menu, top |
| 5 | Dish card plus ADD / options sheet | Dish card plus ADD / customise sheet |
| 6 | Basket bar after adding an item | Cart bar after adding an item |

## Findings (owner's vivo V2439, 1:05–1:08 PM, 4 Dec)
Screens are in `docs/swiggy-compare-2026-12-04/` (zenwe-01…05, swiggy-01…08).

### Home page
| Area | ZenWe now | Swiggy | Take for ZenWe? |
|---|---|---|---|
| Top panel | Maroon panel, greeting + avatar, Deliver-to, Non-veg / Veg folder tabs | Deep purple panel, address, Food / Dineout folder tabs with small 3D icons | Already close. Optional: tiny 3D art on our Non-veg / Veg tabs |
| Search | Full-width white pill, rotating dish names | White pill + mic, separate VEG switch box beside it | Maybe the mic later; we already have Veg tabs |
| Hero | One big dish slideshow (14% OFF, Order now ₹250) | Two saturated offer tiles side by side, 3D object art, round arrow button | Keep ours (owner loves the hero) |
| Food types | Photos in white circles with ring | Cut-out dishes sitting in bronze bowls, no circles | Possible later with new cut-out art |
| Deal cards | Small round photo floating over a white card, -41% pill, + button | **Square photo, dark fade at bottom, offer printed BIG on the photo ("₹125 OFF / ABOVE ₹199"), heart, then name · ★ rating · time · cuisine** | **Built in experiment** |
| Section feel | Fire "HOT DEALS TODAY" banner | Plain bold headings ("Top rated near you", "What's on your mind?") | Keep fire banner |
| Filters | Restaurants / Fast food / Tiffins tabs | Chips: Filter, Sort by, 99 Store, Offers… | Later |
| Restaurant list | Full-width storefront photo cards with Open + time slot | Row: square food photo on the left (offer overlay), name, ★ rating (count) • mins, cuisines, area • km on the right | Later (needs food cover photos per store) |

### Item section (restaurant menu)
| Area | ZenWe now | Swiggy | Take for ZenWe? |
|---|---|---|---|
| Header | Storefront hero photo + floating white info card (Open now, name, intro, area, FSSAI) | Black header + floating white card: name, time \| area, green rating pill, offer strip with % badge and 2/10 pager | Similar already |
| Filters | Veg / Non-veg / Egg / Under ₹99 chips + category pills | Veg and Non-veg as small toggles, Ratings 4.0+, Bestseller | Later |
| Dish layout | 1 column: text left, 90 px photo right, Add pill over the photo | **2-column grid: big square photo on a clean background, veg mark + ★ Bestseller tag + rating pill, name, price, outlined ADD below** | **Built in experiment** |
| Basket | Yellow round basket button with count | Black round "ITEMS / Menu" button | Keep ours |

### Swiggy graphics in short
- Real food photos shot on a plain marble/white background, all the same style. That is what makes their grid look premium.
- Offer text printed on the photo over a dark fade.
- Small 3D object art (burger, cloche, % coupons in a bowl, salad) on bright tiles.
- Green star rating pills, orange accents, thin grey outlines, big rounded corners (about 20 px).

### Built in the secret experiment (D: only)
1. Home "Hot deals" cards → square photo cards with the % OFF and NOW ₹ price printed on the photo.
2. Restaurant menu → 2-column dish grid with big photos, veg mark + first tag (★ Bestseller style), price and outlined Add.
3. Menu filters → Veg / Non-veg / Egg as small toggles (food mark + switch, like Swiggy's); Under ₹99 as an outlined chip;
   new ★ Bestseller chip (only when some dishes carry a "Bestseller" tag).
4. Menu sections → with "All" selected, dishes sit under "Category (count)" headers that fold open/closed (like Swiggy's
   "Recommended (20)"). Category pills and search still work as before.
5. Home restaurant list → Swiggy-style rows: a real dish photo from the store on the left (its most-discounted dish
   with a photo; veg dishes only in Veg mode; the storefront photo if no dish has one), "UP TO 41% OFF" printed on
   the photo from real prices (or the store's own promo text), heart on the photo; name, New/★ rating, open dot +
   slot time, cuisines and area on the right. Closed stores are dimmed as before.
6. Home filter chips → Swiggy-style row above the list: "Sort by ˅" (sheet: Relevance, Best offers first, Open now first,
   Name A to Z), "Open now", "Offers" (stores with a real discount of 5%+ or a promo), then the existing filters
   (Pure veg, Under ₹99, Favourites, Featured…) only when stores match. Chips stack; heading "N restaurants to explore".
Owner, 4 Dec: keep experimenting; do not roll out until the owner says so.

No ratings were added to dish cards: ZenWe has no real dish ratings yet, and the no-mock rule forbids making them up.

---
## 100+ CHANGE TRACKER (owner, 4 Dec): whole app, colour grading, perfection; ZenWe look (not a Swiggy copy); no AI symbols; web-checked; ONE phone test at the end
Rules: [dont-copy-swiggy-look] [no-ai-symbols-human-touch] [no-mocks]. Rejected: dish quick-view sheet.

### Done (web-checked)
1. Home deal cards: square photo cards
2. Home deal cards: ZenWe coupon-ticket badge (notched, brand colour) instead of text-on-dark-fade
3. Home deal cards: price + struck original under the name
4. Menu: 2-column dish grid with big photos
5. Menu: Veg / Non-veg / Egg as round ZenWe pills that fill with the diet colour
6. Menu: Bestseller chip (only when the store tagged dishes)
7. Menu: folding sections "Name · count" with a brand accent bar
8. Menu: "ZenWe picks" section first (store tags or real 10%+ cuts)
9. Menu: offer strip in store card with brand ticket icon (real prices / store promo)
10. Menu: "Sections" pill (brand colour) + section list in a deep brand shade, jumps to a section
11. Menu: Sections pill fades while scrolling; extra space under the last row
12. Menu: compact top bar after the hero (back, store name, search)
13. Menu: "Customisable" under the Add button
14. Menu: basket bar "N items added / Item total"
15. Menu: brand-colour New / rating pill on the store card
16. Menu: category pills hidden while sections + Sections pill cover them
17. Home: restaurant rows with a real dish photo
18. Home: rows' coupon-ticket "UP TO X% OFF" from real prices
19. Home: rows' campus delivery-slot pill (ZenWe-only info)
20. Home: rows' New / rating badge in brand colour
21. Home: chip row: Sort by sheet, Open now, Offers + existing filters (round pills)
22. Home: heading "N places delivering to campus"
23. App-wide: removed AI-style sparkle symbols (spin popup icon, promo art glyphs)
24. Home header: guests see a gold "Sign in ›" pill in place of the word Guest (opens login)
25. Home header: greeting text more readable on maroon
26. Diet tabs: unselected tab label clearer (88% white, 700) / selected 900
27. Home hero: NEW ZenWe-only "Next delivery <slot> · order by <time>" strip from real store slots
28. Slideshow: each slide has an accessible label "Deal 2 of 4 …"
29. Slideshow: "Order now" never wraps to two lines
30. Slideshow: "You save ₹X" as a soft pill with a tag icon
31. Slideshow: dish name larger (16) for clarity
32. Slideshow: store logo bigger, white backing so dark logos show
33. Slideshow: store name bolder / brighter
34. Slideshow: "OFF TODAY" bolder with more letter spacing
35. Slideshow: struck original price easier to read
36. Slideshow: soft light ring around the round dish photo
37. Slideshow: dots are tappable to jump to a deal
38. Slideshow: "2 / 4" slide counter beside the dots
39. Search: icon in the brand colour
40. Recently viewed: heading matches the app's brand-bar headings
41. Recently viewed: "Clear" as a small outlined pill
42. List heading: brand accent bar
43. Filter chips: active chip filled with the brand colour, white text/icons
44. Restaurant rows: hairline divider between rows
45. Deal cards: names on two lines (no "Fried Chicken Sa…")
46. Food types: gentle press feedback (scale)
47. Food types: selected "All" ring thicker with a soft brand glow
48. Food types: labels bolder and centred
49. Food types: selected underline thicker
50. Deal cards: press feedback
51. Deal cards: soft shadow under the photo
52. Sort sheet: grab handle at the top
53. Sort sheet: brand-bar title
54. Sort sheet: hairline separators between options
55. Sort sheet: selected option row tinted
56. Restaurant rows: faint border around photos (light photos don't melt into the page)
57. Restaurant rows: store name bolder / tighter
58. Restaurant rows: cuisine / area lines better line height
59. Kind tabs: counts as small badges (filled on the selected tab)
60. Kind tabs: labels bolder, selected 900
61. Kind tabs: press feedback
62. Kind tabs: accessible labels "Restaurants, 6 places"
63. Kind tabs: widths balanced so "All" and "Restaurants" never truncate
64. Search: headings with brand bar + live counts ("Places · 4", "Dishes · 6")
65. Search: "Top picks today" banner in plain words (no emoji)
66. Search: empty state with an icon, clear title and a hint (no 😕)
67. Search: connection-error state with its own icon and message
68. Search: no random stock photo when a place/dish has no image (neutral placeholder; real data only)
69. Search: ratings shown as "★ 4.8 · area" (no ⭐ emoji)
70. Search: dish names on two lines
71. Search: dish price in the brand colour, store name muted
72. Search: stall badge with a storefront icon, "Stall · cash" (no 🏪 emoji)
73. Search: buttons "Add" / "Choose" / "Sold out" in sentence case (match the menu)
74. Search: clear (✕) button inside the field
75. Search: close button has an accessible label
76. Search: placeholder "Search dishes or places"; keyboard shows Search key
77. Search: "Try searching" and "Popular searches" use the shared heading style
78. Menu dish tags: star only for bestseller-type tags (no more "★ biryani")
79. Menu dish tags: a tag that repeats the dish's category is skipped
80. Menu dish tags: diet words (Veg / Non-veg / Egg) skipped (the food mark already says it)
81. Menu dish tags: capitalised; plain tags muted, star tags in the brand colour
82. Menu: "Full menu" heading with the brand bar
83. Menu: item count aligned under the heading
84. Store card: the store's own cuisine tags under the name
85. Store card: campus delivery-slot pill in the brand colour
86. Store card: NEW personal line "Rider meets you at <your hostel> gate" (from your saved hostel)
87. Store card: chips wrap cleanly on small phones (no overlap)
88. Deliver-to sheet: campus preselected from your saved hostel (button no longer stuck disabled)
89. Deliver-to sheet: check mark on the selected campus
90. Deliver-to sheet: check mark on the selected hostel block
91. Deliver-to sheet: round chips with room for the check icon
92. Deliver-to sheet: button says exactly where, "Deliver to Vedavathi, Room 101"
93. Deliver-to sheet: button press feedback + disabled state announced to screen readers
94. Food-type page: hero offer as the ZenWe coupon ticket ("UP TO / X% OFF")
95. Food-type page: "Top place for biryani" in sentence case
96. Food-type page: next delivery as a pill with a clock
97. Food-type page: "View menu" press feedback
98. Food-type page: sort chips in one scrollable row (no wrapping onto 2 lines)
99. Food-type page: sort chips with icons (tag / up / down)
100. Food-type page: selected sort chip bolder; unselected text readable
101. Food-type page: heading "| 32 biryani dishes · 3 places" with brand bar
102. Food-type page: rows show a "›" (they open the dish) instead of a "+" that didn't add
103. Food-type page: rows press feedback
104. Food-type page: empty state with icon and "check back at the next slot"
105. Food-type page: load-failed state with an icon
106. Phone fix: Home food-type labels never cut ("Shawarma", not "Shawar…")
107. Phone fix: Home rows' cuisine tags capitalised
108. Phone fix: Local rows hide a closed line that repeats the "Closed · opens …" pill
109. Phone fix: Local footer note clear of the floating basket button
110. Phone fix: Groceries category cards without the empty band under the label
111. Phone fix: Orders "In-Campus bookings" heading with the brand bar
112. Phone fix: Profile gold pill only for Elite members, labelled "★ Elite" (no unexplained dots)
113. Animation: Home "Deliver to" line slides in once on open, the pin gives one soft pulse (no loop)
114. Animation: search hint rolls up as it changes (still with reduced motion)
115. Animation: menu page loads as a ZenWe skeleton shaped like the page (photo, store card, pills, dish grid) with a soft pulse
116. Animation: store card offer line rotates between the store's REAL offers with a "1/2" counter
117. Animation: compact top bar shows the section you are scrolling through ("ZenWe picks", "Biryani"...)
118. NEW ZenWe loader (bowl + rising steam, brand/diet colour) replaces every circular spinner in the app (104 screens/components); still when reduce-motion is on
119. Fix: compact top bar on branded stores uses the brand colour with white text (was a blank white box)
120. Fix: Home header with Campus on: Campus is a round icon, Deliver-to truncates, the bell always shows
121. Fix: next-slot strip stays inside the panel ("Next slot …", wraps to 2 lines if needed)
122. Animation: bottom tab icon bounces when its tab is selected
123. Animation: heart pops when a store is saved / unsaved (Home rows + store page)
124. Animation: Add turns into the stepper with a spring pop
125. Animation: basket bar slides up the first time something is added
126. Animation: Home deal cards rise in one after another
127. Animation: restaurant list fades and lifts in when switching All / Restaurants / Fast food / Tiffins
128. Home hero: next slot shown on two tidy lines ("Next slot …" / "Order by …"), never a lone word
129. Home hero colour: "You save" in warm gold on a darker pill with a gold edge (clear on maroon / green)
130. Home hero depth: soft light halo behind the round dish photo
131. Home hero depth: soft shadow under the round dish photo
132. Home hero legibility: faint shadow on the big % and the dish name
133. Home hero layout: even spacing between %, name, store, Order button and save pill
134. Home hero layout: "OFF TODAY" lines up with the top of the big %
135. Home hero layout: slide a little taller so the dots never touch the save pill
136. Home hero layout: photo re-centred for the new height
137. Recently viewed: small "Store" / "Dish" tag on each photo
138. Recently viewed: bolder, larger names
139. Recently viewed: slightly taller photos
140. Recently viewed: screen-reader label "Store: name. Open again"
141. Restaurants near you banner: shows how many are open right now ("16 places · 9 open now", real status)
142. Menu: every dish sits on its own card (white / dark), so photos and text no longer merge into the page background
143. Home: deal cards sit on their own cards too
144. Menu: "Sections" moved into the "Full menu" heading and the compact top bar; the floating pill that covered dishes is gone
145. Menu: the sections list drops down from the top right, under the bar
146. Menu: section list reads "1 item" (not "1 items") for screen readers
147. Orders: long store names use two lines instead of being cut ("Annapurna Tif…")
148. Orders: order number, items and date stay on one line; payment label shortened to "Cash" / "Wallet" so it no longer squeezes the card
149. Animation: the basket count in the tab bar pops when an item is added
150. Animation: the floating basket button's count pops when it changes
151. Animation: the "N items added" bar slides up when it appears; its count pops on change
152. Animation: on a live order, the step just reached fills in once from the left
153. Home: once the red hero scrolls away, a soft page-coloured fade sits under the clock and the status icons turn dark, so cards never show through them (no hard strip, per owner 10 Nov)
154. Orders: the "In-Campus bookings" heading no longer shows on its own when there is nothing to list
155. Local: counter names use two lines instead of being cut ("Campus Bakery Coun…")
156. Local: the info line drops a tag that repeats the category ("Snacks & Bakery · bakery") and capitalises the rest ("Chai", "Juice")
157. Groceries: header line shortened to "Delivered to your hostel" (was cut off)
158. Co-Ride: tagline stacked on three short lines so it no longer runs under the scooter art
159. Co-Ride: screen readers hear "Share rides, save fuel, make friends" with pauses
160. PG stays: "1 PG" (not "1 PGs") for screen readers
161. Rentals: six headings in sentence case like the rest of the app (Near your campus, Popular this week, Choose rental duration, Pickup location, Owner details, About the property)
162. Campus events: Check-in tile reads "Your entry QR" on one line (no lone "QR")
163. Local: the category line may use two lines when a store's wide logo leaves little room ("Food & Beverages · Coffe…")
164. Menu and Home: the top bar and status-bar fade react to scrolling sooner (no content under the clock during a fast fling)
165. Menu: no white gap between a short dish name and its price (owner, 5 Dec); the two cards in a row share the taller one's height and prices sit at the bottom
166. Veg switch: the vegetables picture is replaced by the standard veg mark (white tile, green square, green dot that pops in) inside a soft ring of light (owner, 5 Dec, with his reference)
