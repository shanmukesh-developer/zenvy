# Groceries tab polish: tracker (4 Dec 2026)

Section: Groceries bottom tab (route `/others`, `FoodV2Screen`). Files: `app/(tabs)/others.tsx`, `modules/foodV2/*`.
Kept as the owner set them: the big cut-out basket hero art (unchanged, still floats gently), the fixed section
pill order (no pills are drawn on Groceries; nothing reordered), weights / flavours from `specs.options`
(options sheet and OptionsPicker untouched). No APIs, prices, cart rules or navigation targets changed.
Type-check: `tsc --noEmit` clean for every file above (other errors are in app/checkout.tsx, app/tracking/[id].tsx).

## Changes (140)

### ZenWe signatures and motion rules
1. Section titles: 4 px brand bar before every Groceries section title (FoodV2Ui `head`, FoodV2Styles `headBar`); green in dark mode too.
2. Product page section titles (Product details, More information, You may also like, Ratings and reviews) get the same 4 px bar (`SecTitle` in FoodV2ProductView).
3. Removed the looping light sweep (`ShineSweep`) from the hero "Shop now" button (no looping shine). Hero art untouched.
4. Removed the `sparkles` icon mapping from the shared icon set (FoodV2Icons): no AI-looking symbol can be drawn.
5. Basket bar entrance spring bounciness 8 -> 3 (settles instead of bouncing).
6. "Added" toast: check pop bounciness 14 -> 6 and a gentle 10 px rise-in instead of a wobble (FoodV2Motion).
7. Sliding chip indicator bounciness 4 -> 2 (FoodV2Motion SlideChips).
8. Header search hints now fade and rise in (260 ms) instead of a hard text swap; still with reduce motion (FoodV2SectionHeader).
9. Header subtitle "Campus store" -> "Groceries delivered to campus" (ZenWe "delivering to campus" wording).
10. Shop lists say "N shops delivering to campus" when all are open (FoodV2Shops, FoodV2SectionShops).

### Typography (FoodV2Styles and screens)
11. Section title weight 500 -> 700, tighter tracking.
12. Section subline (e.g. "Up to 30% off") weight 600, one line only (no wrap under the link).
13. Hero title weight 500 -> 700 with tighter tracking.
14. Hero subline weight 500, letter-spacing 0.2, a touch brighter green for contrast.
15. "Shop now" text weight 700.
16. Price weight 500 -> 700 everywhere in rows and cards.
17. Big price weight 700.
18. "% off" weight 700.
19. Stepper count 14 px / 700 with tabular figures (numbers no longer shift width).
20. Inner page titles (listing, saved, categories) weight 700.
21. Listing banner title weight 700; banner subline weight 500 with more space above.
22. Category tile labels weight 600, darker ink (#1F3340) and 13 px on Home.
23. Mini tile labels and sublines weight 600.
24. Brand names under the brand circles: weight 500, centred, name ink (was faint slate).
25. Saved grid product names weight 500.
26. Empty / error / stocking-up titles weight 700; their buttons weight 700.
27. Saved sheet title weight 700.
28. Notice title weight 600.
29. Product page name 700, section titles 700, detail values 500, related names 500, related prices 700.
30. Basket bar count 700 with tabular figures; "View basket" 700.

### Product rows and controls (FoodV2Ui)
31. Sold out is now a soft red-tinted pill instead of bare grey text.
32. Sold-out product names drop to slate, so the row reads as unavailable at a glance.
33. Closed shop pill carries a small clock icon.
34. The grey "+" on a closed item is announced as disabled with a hint ("Tells you when the shop opens").
35. Stepper is one mint capsule (minus, count, plus) instead of three loose circles.
36. Stepper "+" is solid brand green, the minus stays mint: clear primary action.
37. At quantity 1 the minus becomes a bin icon (the next tap removes the item); label says so.
38. "+" button 30 -> 32 px with a firmer press (0.9) and a bolder plus.
39. Stepper buttons 30 px (were 28), better tap targets.
40. Stepper count announced politely to screen readers when it changes.
41. Rows already in the basket get a soft green edge, so a long list shows what is added.
42. Unsaved heart uses slate (was the very faint MRP grey), readable on white.
43. Heart gives a small bounce when saved, and reports selected state to screen readers.
44. Row open button has an accessibility hint ("Opens the product page").
45. Struck MRP is read as "MRP ₹x" by screen readers.
46. Header basket badge bounces when the count goes up (FoodV2Ui headerBtn).
47. Chips on white: hairline edge when not selected (light mode), selected text 600, one line only.
48. Chips on the green header: selected text 600, one line only.
49. "View all" / "All deals" links sit in a soft mint pill (clear tap target, 30 px tall).
50. Mini tiles: firmer press (0.96); tile photos hidden from screen readers (label carries the meaning).

### Saved items (FoodV2Ui productCard, FoodV2Saved)
51. Saved grid cards show the same one-line price as rows: price, struck MRP and % off.
52. Saved grid cards get the add control ("+", stepper, closed or sold-out pill) with the normal basket rules.
53. Saved grid heart sits on a small white (dark: translucent) disc, readable over any photo.
54. Saved grid card label includes % off and sold-out state.
55. Saved page shows the floating basket bar when the basket has items (adding from Saved now possible).
56. Saved page title shows "N saved · M in the store now" when some saved items are gone.
57. A saved item that is no longer in the store is greyed, says "Not in the store right now" and "Last seen at ₹x" (it used to look buyable).
58. Empty saved copy: "Tap the heart on any product to keep it here for your next grocery run."
59. Empty saved button "Browse the campus store" -> "Browse Groceries", with the green glow.
60. Saved sheet: grab handle at the top.
61. Saved sheet title shows the count, "Saved items (4)".
62. Saved sheet close button is a 36 px round chip (was a bare X).
63. Saved page leaves room under the grid for the basket bar.

### Home landing (FoodV2Home, FoodV2HomeTop)
64. Pull to refresh on the Groceries landing (same catalogue fetch as on open; green spinner, dark-aware).
65. "Top deal" shows "Save ₹x on this one" from the product's own MRP difference (hidden when there is no MRP).
66. Closing note at the end of the landing: delivered to your hostel, cash or ZenWe Wallet, fee in the basket.
67. Brand circles: hairline ring, dark-mode ring, firmer press (0.94), photos hidden from screen readers.
68. Load-error card gets proper top space under the header.
69. Shop-hours notice: icon sits in a soft round badge.
70. Notice gets a hairline green edge and 16 px radius (matches cards).
71. Notice title copy: no trailing full stops; "Some shops open at a later time" -> "Some shops are closed right now".
72. Notice body for partly closed: "The rest are taking orders. You can browse every shop now."
73. Notice announced as one block to screen readers.
74. Hero card label and hint describe what it opens ("Shows every product in ZenWe Grocery").
75. "Shop now" gets its own press (0.95) and a bolder arrow.
76. Search label "Search groceries, snacks and essentials".
77. Category tiles: hairline edge in light mode, 14 px radius, plate radius 11.
78. Category tiles: firmer press (0.96) and hints ("Lists the shops delivering to campus").
79. Removed a dead `Platform.OS === 'web' ? null : null` style branch on the tile art.

### Listing and search (FoodV2Listing)
80. Category header shows "N items" under the title, and "· M shown" while a search / chip / aisle filters.
81. Empty state icon sits in a white disc on the mint card.
82. Empty search copy: "Check the spelling or try a shorter word."
83. Empty search has a "Clear search" button.
84. Empty filtered aisle / chip has a "Show everything" button (resets chip and aisle).
85. Empty card is announced politely and its title is a header.
86. End-of-list line ("That's everything in snacks" / "That's every match for 'x'") after 6+ items.
87. Dragging the list closes the keyboard.
88. Search placeholder no longer promises milk / rice / chips: "Search groceries, snacks and more".
89. Search count says "items in ZenWe Grocery" (it searches ZenWe Grocery).
90. Search count announced politely and kept to one line.
91. Search inputs: no autocorrect / auto-capitals (product names), brand-green caret.
92. Category search input: same, plus a lighter dark-mode placeholder for contrast.
93. Sidebar: selected icon gets a thin green ring (light) and green icon in dark mode.
94. Sidebar labels 500 / selected 700, unselected ink a little darker for contrast.
95. Sidebar items press (0.95).

### Shops lists (FoodV2SectionShops: Snacks / Fruits & pickles / Bakeries; FoodV2Shops)
96. Loading shows two shop-card skeletons (cover + lines) instead of a lone spinner.
97. Pull to refresh on the section shops (open state changes through the day).
98. Header line shows "5 bakeries · 3 open now" when some are closed.
99. While searching, header line shows "2 of 5 shops".
100. Search icon turns into a close icon while the search row is open.
101. Search icon hidden when the section has one shop or is paused.
102. Search row: round 46 px field with a hairline edge.
103. Search placeholder uses the section's own hint ("Find a bakery").
104. Search input: no autocorrect, search key, brand caret, 40-char limit.
105. Separate clear (x) button inside the search field.
106. No-match card names the search and offers "Show all bakeries".
107. Load error: filled "Try again" button with a refresh icon (was an outline box).
108. Paused title grammar: "Bakeries are paused" (was "Bakeries is paused").
109. Shop cards enter with a short stagger (first 8 only).
110. Shop cards get a soft shadow in light mode.
111. "Open now" has a green dot before it.
112. Closed pill on the cover has a clock icon and 12 px radius.
113. Rating badge uses the brand green.
114. Chevron sits in a soft mint circle.
115. Meta fallback "Tap to see the menu" -> "See the menu".
116. Card labels include rating and delivery time for screen readers.
117. Cover, logo and band images hidden from screen readers.
118. Header title and subline type tightened (700 / 500).
119. FoodV2Shops bottom padding uses the shared scale (the last card sat under the basket bar on gesture-nav phones).
120. FoodV2Shops: `shop.imageUrl &&` became `!!shop.imageUrl &&` (an empty string could render as stray text).
121. FoodV2Shops: "See all products" button on a soft mint fill, dark-mode colours, clear label.
122. FoodV2Shops and section shops: empty state icons in discs, titles as headers.

### ZenWe Grocery categories (FoodV2Categories)
123. Header subline: "N products · delivered to campus".
124. "Shop by aisle" section title with the brand bar above the tiles.
125. Each tile shows its real item count under the label.
126. Tiles enter with a short stagger; hairline edge; 14 px radius; firmer press.
127. "More aisles" uses the shared section head (brand bar).
128. Aisle counts in mint pills with tabular figures; row names 500; hairline separators.

### States (FoodV2States)
129. Error / offline / waking icons sit in a tinted disc; error red from the shared STATUS palette.
130. Copy matches the app-wide state cards ("You are offline", "Waking the store up", "Could not load the store").
131. Offline copy adds "Your basket is safe."
132. "Retry" -> "Try again" with a refresh icon and the green glow; card gets the soft shadow.
133. Loading line "Loading products…" -> "Getting the shelves ready…" (announced politely).
134. Stocking-up copy: "ZenWe Grocery is stocking up" with a clearer line.

### Product page (FoodV2ProductView, FoodV2Gallery)
135. Stock status has a coloured dot before "In stock" / "Opens 7 am" / "Sold out".
136. "% off" is a soft mint tag next to the price; price 700 with tighter tracking.
137. "Add to basket" shows the line total for the chosen quantity in a small pill (unit price x quantity).
138. Quantity stepper: bin icon at 1 in the basket, labels with the quantity, disabled states announced.
139. "View basket" carries a check icon; detail and info tables get hairline row separators.
140. Gallery: round buttons with hairline edge and hit slop, saved heart turns into a white disc with a green heart, thumbnails dim when not selected (dark-mode edges), full-screen viewer shows "2 / 4" and closes edge-to-edge.

### Also done (small, not counted above)
- Basket bar: "You save ₹x on MRP" in gold, "Pay by cash or Wallet", thumbnail rings in the bar green, hint "Opens your basket to check out".
- Toast reads "Added · <name>" with the word Added in bold, brand-green check, screen-reader label.
- Toast now sits above the basket bar using the real bottom inset (FoodV2Screen; it overlapped on gesture-nav phones).
- Closed-shop alert: "<shop> is closed right now. It opens at 7 am."; sold-out alert names the item and suggests saving it.
- Related items on the product page show their size line; their labels include price and % off.
- Product thumbnails: hairline edge in dark mode; placeholder edge in green.
- Groceries paused card (others.tsx): clearer copy, a little more top space, polite live region.
- Header search pill has an accessibility hint.

## Proposed shared changes (not made)
- `components/ProductOptions` (options sheet): give the sheet's selected weight the same mint capsule look as the new stepper.
- `modules/others/motion` StateCard: same icon-in-disc + "Try again" with refresh icon as the Groceries state card, so every section matches.
- Basket tab: show the same "You save ₹x on MRP" line as the Groceries basket bar.
- `FoodV2SectionHeader` is shared with the Services hub: the hint fade and search hint now show there too (harmless, but the Services lead should know).

## Not done / risks
- No pills on Groceries today (owner removed them 26 Nov); pill order untouched.
- Hero art, its float and size unchanged. Only the "Shop now" shine loop was removed (owner rule: no looping shine).
- `FoodV2Saved` grid cards now have an add control and the Saved page shows the basket bar: check the grid card height on a 360 px phone.
- Section shops skeleton uses `ShimmerLoader` with `borderRadius={0}` inside a rounded card: check the corners.
- In-basket row edge (1 px green) on Android elevation cards: check it does not look doubled.
- `FoodV2ProductView` "Add to basket" pill shows unit price x quantity; delivery and platform fees still come from the basket (no fee guessed).
- `others.tsx` beyond the Groceries paused card was not touched (it renders other sections owned by other agents).
- Lead should check visually: Home landing (section bars, notice, Shop now), a listing with the sidebar, the stepper capsule and bin icon, Saved grid, a section shops page (loading skeleton, closed pill), product page price row and CTA, dark mode for all of these.
