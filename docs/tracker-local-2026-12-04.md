# Tracker: Local section polish (4 Dec 2026)

Files owned: `customer-mobile/app/(tabs)/local.tsx`, `customer-mobile/components/CampusBitesSection.tsx`,
`customer-mobile/modules/campusBooking/*`.

## Changes

### app/(tabs)/local.tsx (Local tab: header, In-Campus counters)
1. Counter rows: new `PressCard` gives a gentle 98% press scale + opacity, skipped when the OS asks for reduced motion.
2. Counter rows: chevron on the right so the row clearly reads as tappable.
3. Counter rows: soft shadow (`surfaceShadow`) on light mode, keeping the hairline border; dark keeps flat surfaces.
4. Counter rows: radius 18 -> 20 and padding 10 -> 12 (matches the other Local cards), vertically centred content.
5. Counter rows: full accessibility label (name, type, place, status, real rating, menu-coming-soon) plus a hint "Opens the counter's menu".
6. Counter rows: closed counters' photos dim to 72% so open ones stand out at a glance.
7. Counter rows: real rating chip (star + value in the diet accent) beside the name, shown only when `rating > 0` and `ratingCount > 0`.
8. Counter rows: real item count ("12 items") joined to the type line when the menu has items.
9. Counter rows: place line gets a location pin icon and shrinks instead of clipping.
10. Counter rows: status pill gets a coloured dot (accent open / grey closed) so the state never relies on text colour alone.
11. Counter rows: open counters show a "Ready in about N min" pill from the server's real `prepMinutes`.
12. Counter rows: a closed counter shows its own `closedReason` (italic, 2 lines max) when the server has one.
13. Counter rows: neutral pills use the theme's `mute` token instead of a hard-coded grey; closed text uses `muteInk` in dark for contrast.
14. Counter rows: name 15 -> 15.5, letter-spacing -0.1; meta line-height 16 so descenders never clip.
15. Counter rows: logo badge gets a small shadow so it lifts off the photo.
16. Loading: "Loading counters…" text replaced with three still skeleton rows in the row's exact shape (no shine loop).
17. Error (no list yet): proper card with an icon well, plain message and a filled "Try again" pill that shows a spinner while retrying.
18. Error (stale list): if a refresh fails while a list is on screen, a quiet soft-accent strip says "Couldn't refresh. Showing the last list." with Retry, instead of silently keeping old data.
19. Empty / no-match: icon well, the searched word echoed in the title, and a "Show all counters" outline pill that clears search + filter.
20. Empty / no-match card: solid card surface + hairline instead of a dashed accent border (calmer, matches the Local cards).
21. New "Open now" toggle chip beside the section title (only when at least one counter is really open); turns itself off if nothing is open.
22. Counters sort open-first, keeping the server's order inside each group (same rule as the Local stalls).
23. Section title: ZenWe 4 px accent bar beside "All counters"; title 16 -> 17 / weight 800.
24. Section title switches to "Matching counters" while searching.
25. Section count line now reads "8 counters · 5 open" (real counts) or "3 of 8" while filtering; neutral colour, tabular numbers, announced politely to screen readers.
26. Search matches the counter's location too.
27. Search placeholder "Search counters or categories" (says what it searches).
28. Search field: border and icon turn to the diet accent while focused; caret uses the accent (`selectionColor`).
29. Search field: round pill shape (radius 999), height 46, 1.2 border, matching ZenWe's round chips.
30. Search clear button: bigger hit area, `accessibilityRole="button"`, icon 17 -> 18.
31. Search: web focus ring removed inside the rounded field (accent border shows focus).
32. Search: `autoCapitalize="none"` so typing a category isn't capitalised.
33. Scroll: keyboard dismisses on drag (`keyboardDismissMode="on-drag"`).
34. Scroll: bottom padding 120 -> 136 so the last row/footer clears the floating basket bar.
35. Pull-to-refresh spinner background follows the theme card colour (no white disc in dark mode).
36. Header title 22 -> 24, letter-spacing -0.4, fixed line-height.
37. Header subtitle: filled accent location pin; weight 600; announced as "Campus: …".
38. Header subtitle fallback "Campus counters and stalls nearby" when no counter has a location (no empty gap under the title).
39. Bookings button: pill shape with hairline border (clear edge on the light band), height 38, bigger hit area.
40. Bookings button: pressed opacity feedback and an accessibility hint.
41. Folder tabs: accessibility label includes the counter count ("In-Campus, 8 counters").
42. Folder tabs: unselected label opacity 0.6 -> 0.72 (contrast on the tinted tab).
43. Folder tabs: icon and count text on the accent use `onAcc` (dark veg accent is light green, white text was unreadable).
44. Folder tabs: unselected icon/count wells use a translucent white in dark mode instead of a bright 60% white blob.
45. Folder tabs: tab switch spring friction 4 -> 5 (less wobble) and skipped under reduced motion.
46. Folder tabs: label `numberOfLines={1}` + shrink so a large font never wraps the tab.
47. Panel info line: dots replaced with small meaningful icons (time, bag, bicycle, cash) in the accent.
48. Panel info line: gentle fade-in when switching tabs (skipped under reduced motion).
49. Panel info line: wraps with side padding on narrow phones instead of overflowing; opacity 0.8 -> 0.86.
50. Footer under the counter list: "You pay the counter directly by UPI. ZenWe never holds the money." with a shield icon (the module's real payment rule).
51. Local tab content top spacing 14 -> 16 to match the 16 px rhythm.

### components/CampusBitesSection.tsx (Local tab "Local" stalls page + Home stall section)
52. Bug fix: the "Added" tick timer is cleared on unmount and on a second quick add (no setState after leaving the screen).
53. "Added" tick lasts 900 -> 1100 ms so it can actually be read.
54. Home search: border and icon turn to the accent while focused.
55. Local page big search: accent border (1.2) while focused.
56. Both searches: accent caret, `autoCapitalize="none"`.
57. Local page big search: round pill shape (radius 999) with 18 px side padding.
58. Local page: stall cards fade up one after another on arrival (StaggeredSection, 50 ms steps, max 5, respects reduced motion); Home cards stay still.
59. Loading: three skeleton cards on the Local page (two on Home) and a `progressbar` role.
60. Home campus pills: selected pill gets a soft accent fill, a check icon and a bolder label (not colour-only).
61. Home campus pills: round 34 px pills, max width 220, press opacity, accessibility labels ("X campus" / "All campuses").
62. Home search clear button gets a button role.
63. No-results message gets a helpful second line ("Try a shorter word, or a dish name." / "Turn a filter off to see more stalls.").
64. "Open now" chip shows the real number of stalls open this minute ("Open now · 3").
65. New "Clear" control at the end of the chip row while any search/filter is on (clears search, campus, open, rated in one tap).
66. List heading: ZenWe 4 px accent bar beside "Stalls near campus"; weight 700 -> 800, letter-spacing -0.2.
67. List heading reads "Matching stalls" while a search/filter is on.
68. Count line: weight 600, tabular numbers, aligned under the title text, announced politely to screen readers.
69. Fact row: icons in the accent; delivery fact uses a bicycle icon instead of a clock; aligned under the title.
70. Footers (page and Home): small icon + lighter weight (600 -> 500), wraps centred on narrow phones.
71. Home header icon: soft accent well with the accent storefront icon (was a grey box).
72. Home section title 16 -> 17 / weight 800; subtitle 12 -> 12.5 with line-height 18.
73. Home stall-count pill now "6 stalls · 4 open" with a live dot (accent when any is open), single accessible element.
74. Home header pills: padding 8/3 -> 9/4 and gap 5 so the chips breathe.

### modules/campusBooking/cbKit.tsx (shared booking parts)
75. CbHeader back button: 38 px rounded square on a soft accent well with an accent chevron (light), bigger hit area, press opacity.
76. CbHeader title 15/700 -> 17/800, subtitle moved to a style with 1 px top spacing.
77. AddControl "Sold out": dark-mode aware greys (the light slab glared on dark cards), flat (no lift), accessible label.
78. AddControl "Closed": dark-mode aware, flat, no add-to-cart sound, labelled "Closed. Booking opens when the stall opens".
79. AddControl "Add": small plus icon and an accent border so the action reads at a glance; labelled "Add to cart".
80. Stepper buttons use the card colour in dark mode (were pure white circles).
81. Stepper "-" turns into a small bin icon at quantity 1 (and says "Remove from cart").
82. Stepper "+" at the limit announces "Limit reached" with a disabled state; the count is a polite live region.
83. PlaceButton: disabled state drops the glow shadow; spinner uses `onAccent` (dark veg accent needs dark ink).
84. OutlineButton: danger tone uses the theme red (lighter in dark); reports disabled/busy to screen readers.
85. StatusTag: live statuses get a small accent dot; pill shape (radius 999); labelled "Status: …".
86. VegBox: non-veg now shows the triangle mark (shape, not colour only), matching the stall menu.
87. EmptyCard: icon sits in a 52 px soft-accent circle in the accent colour.
88. EmptyCard: action is a 44 px pill with a soft accent fill and accessible label.
89. EmptyCard: title 15.5/800, sub 500 weight with line-height 19 and max width; loading state is a polite progress region.
90. NoticeBar: the red tone (rejected / cancelled) uses the soft red wash and red icon instead of the generic accent.

### modules/campusBooking/CbHome.tsx (old In-Campus Booking list) - NOT COUNTED
Found after editing: `app/campus-booking/index.tsx` redirects to the Local tab, so CbHome is not shown anywhere today
(kept in code on purpose). The changes below keep it consistent if it is ever brought back, but they are excluded
from the total.
91. Header bookings dot: 9 px with a card-coloured ring so it separates from the icon.
92. Intro pills: accent icons, roomier padding; intro text 12.5 / line-height 18.
93. "In progress": accent bar heading with header role and a count pill.
94. Search: accent border/icon on focus, accent caret, no auto-capitalise.
95. Search: round pill (46 px) and clear button role.
96. Category chips: categories with no real stalls are hidden (the selected one always stays).
97. Category chips: each shows its real stall count.
98. Category chips: selected chip gets a soft accent fill and bolder label.
99. Category chips: round 34 px, edge-to-edge scroll with even gaps, accessibility label with the count.
100. New list heading with accent bar: "All stalls" / category name / "Matching stalls", plus "N · M open".
101. Footer note gets a shield icon and wraps centred.
102. Floating "View cart" bar slides up gently when it appears.
103. Floating cart bar text and badge use `onAccent` / accent (badge was black; text unreadable on the dark veg accent).
104. Floating cart sub-line says "Pickup from {stall}".
105. Stall card: button role, hint, real rating in the label.
106. Stall card: closed stalls' photos dim; the clock icon becomes a coloured status dot.
107. Stall card: rating star in the accent and shown only with a real rating count.
108. Stall card: dishes of a closed stall show a quiet "Closed" label where Add would be (was an empty gap).
109. Stall card: "View menu" is now a soft accent pill (13/800).
110. Stall card name weight 600 -> 700.
111. Active booking row: READY uses a 1.5 px accent border (was gold, off-theme in the light diet looks).
112. Active booking row: shows the real pickup code chip once accepted, and reads it out in the accessibility label.

### modules/campusBooking/CbStall.tsx (stall menu)
113. Loading hero uses the diet soft tint instead of a hard-coded pink (wrong on the veg theme).
114. No-photo hero: soft diet tint with a faint accent storefront.
115. Dark wash only over a real photo, and lighter (0.4 -> 0.3).
116. Hero buttons 36 -> 38 px with bigger hit areas; bookings icon in the accent.
117. Stall name: header role, 21/800, tighter letter-spacing, fixed line-height.
118. Open/closed line is now a pill with a dot (accent open, muted closed).
119. Rating shown as a pill with the real rating count, only when someone rated.
120. Facts: prep time reads "~N min" from the stall's own setting (removed the invented "+15" upper bound); hidden when not set.
121. Facts: small accent icons above each value, one accessible label per fact.
122. "Read more" appears only when the description can be longer than two lines; clear accessibility labels.
123. Closed stall: notice bar shows the stall's own closed reason or "You can book when it opens at …" instead of the pickup line.
124. Menu tab shows the real item count ("Menu · 18"); tabs get press feedback; underline 48 -> 56 px.
125. Menu search: accent border/icon on focus, round pill 44 px, accent caret, clear button role.
126. Category pills: tab role + selected state, text on accent uses `onAccent`, round shape.
127. Menu heading with accent bar; shows the selected category or "Search results".
128. No-match: echoes the search and offers "Clear search".
129. Veg / non-veg marks use the same greens/reds as VegBox, labelled for screen readers.
130. Struck "original price" shown only when it is really higher than today's price.
131. Item text: name 13/900 -> 14.5/800 with line-height, price 800, description line-height 17.
132. No-photo item placeholder uses the soft diet tint and a faint accent icon.
133. Menu cards: radius 24 -> 20, more bottom padding and spacing so the floating Add never touches the next card.
134. About tab: each row's icon in a soft accent well, centred rows, 13.5 text.
135. About tab: "1 items" fixed to "1 item".
136. Floating cart bar: `onAccent` text, white badge with accent count, gentle slide-up on appear.

### Cart / Pay / Order screens
137. Cart: payment method card uses the diet soft tint (was a hard-coded red wash, wrong on veg); "No fee" in the accent instead of green; closed notice icon in red.
138. Cart: note field is multi-line (top-aligned, grows to about 4 lines), accent caret, and shows "x/200" near the limit.
139. Cart and Pay: section titles 13/700 -> 14/800.
140. Pay: "Screenshot added" check uses the accent instead of off-theme green.
141. Order: enlarged-code "Close" button follows the theme (was grey #888 on a light wash in dark mode) and is labelled; cancel button min height 48.

**Total: 119 visible changes** (141 numbered; items 91-112 are in the unused CbHome and not counted).

## Proposed shared changes (not made; outside my files)
- `components/StallCard.tsx`: `StallFilterChip` selected colour is near-black / white, not the diet accent; switching it to the accent soft fill would match the rest of the Local tab.
- `components/StallCard.tsx`: `StallListMessage` could accept a `busy` flag so "Try again" shows a spinner.
- `components/SafeImage`: an `onError` passthrough would let the counter row fall back to the logo when the photo fails.
- A shared `SectionTitle` (4 px accent bar + title + count) would replace the local copies now in local.tsx, CampusBitesSection, CbHome and CbStall.

## Not done / risks (lead please check visually)
- No device run (per brief). Check: Local tab counter rows (chevron, rating chip, prep pill, Open now chip), skeleton rows, and the stale-list strip (turn network off after the first load, then pull to refresh).
- `local.tsx` rows use an `Animated.View` + `Pressable` wrapper for the press scale; confirm the list `gap` still spaces rows evenly.
- `CampusBitesSection` soft accent is built as `${accent}14` / `${accent}24` (8-digit hex); fine for the hex diet accents, falls back to a neutral grey otherwise.
- `CbStall` facts row has 2 cells when a stall has no prep time set.
- AddControl "Add" now has an accent border and a plus icon; this also shows wherever else AddControl is used (stall card dishes, cart lines).
- Cart note is now multi-line; check keyboard avoidance on small phones.
- Unchanged: `campusBookingDemo.ts`, `cbApi.ts`, `cbCart.ts`, `cbTheme.ts` (data/logic), `CbBookings.tsx`, `CbOrdersSection.tsx`, `CbSampleSheet.tsx` (no clear wins without touching behaviour or the Orders tab look).
- Type-check: `npx tsc --noEmit -p .` shows 0 errors in my files; 29 errors remain in `app/checkout.tsx` and `app/tracking/[id].tsx` (not mine).
