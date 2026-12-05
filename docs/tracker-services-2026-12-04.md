# Services section polish tracker (4 Dec 2026)

Scope: Services tab content (modules/servicesV2/*, modules/services/ServiceBookingSheet.tsx, app/service-booking/[id].tsx).
`app/(tabs)/services.tsx`, `app/services/*`, `serviceFlow.ts`, `serviceForms.ts`, `serviceTheme.ts`, `uploadServicePdf.ts`,
`servicesV2Data.ts`, `servicesV2Theme.ts`: read, not changed (routing / data / timing logic stays as is).
Laundry pickup timing, slot logic, prices, APIs and navigation targets: unchanged.
Closely related micro-edits on one element are grouped on one line. Total: 146 lines.

## Shared kit (modules/servicesV2/ServicesV2Kit.tsx)
1. Press: chips/radios now report `selected` through accessibilityState instead of ", selected" baked into the label.
2. Press: accepts `hitSlop` and `haptic`; small icon buttons get a 6px hit slop.
3. TopBar: hairline line under the band so the bar separates from the page.
4. TopBar back: hit slop and "Goes to the previous screen" hint.
5. TopBar title / sub: tightened letter spacing and fixed line heights (no jump between one- and two-line subs).
6. BarIcon: optional count badge (real basket count), read out as "Groceries basket, 2 items".
7. SearchField: hairline border, matching the Home search pill.
8. SearchField: search glyph turns accent while there is text.
9. SearchField: autocorrect and auto-capitalise off (item names were being "corrected").
10. SearchField: caret and selection in the diet accent.
11. SearchField: `search` role on the container.
12. SearchField: Clear shows a small filled round x (Close keeps the plain x), so the two actions look different.
13. ChipRow: optional count bubble per chip (counts from the real items on the shelf).
14. ChipRow: selected chip gets a soft accent shadow; count bubble inverts on the selected chip.
15. ChipRow: 3px vertical padding so chip shadows are no longer clipped by the scroll view.
16. ChipRow: `tablist` role on the rail.
17. HeroCard: hero photo fades in (180 ms) instead of popping.
18. HeroCard: title capped at 3 lines so a long shelf title can no longer push the CTA off the card.
19. HeroCard CTA: full pill radius, 38px tall, soft shadow, light haptic and a "Opens the list of services" hint.
20. HeroCard trust strip: read as one sentence by screen readers instead of six fragments.
21. SectionHead: ZenWe 4px brand accent bar before every section title (Home signature).
22. SectionHead: optional quiet sub line under the title.
23. SectionHead link: label includes the section ("See all, Laundry & dry cleaning"), hit slop, title weight.
24. BookPill: hit slop and "Opens the booking steps" hint; muted (Paused / Sold out) label uses label weight.
25. BookPill text: 0.2 letter spacing for a crisper small label.
26. Stepper: same gradient and accent shadow as the Add pill, so Add -> stepper reads as one control.
27. Stepper: minus at quantity 1 reads "Remove X from the basket"; plus at the max reads "most you can add".
28. Stepper: quantity is a polite live region and uses tabular figures (no width wobble 9 -> 10).
29. BasketBar: fades and rises in when the first item is added.
30. BasketBar: total uses tabular figures and never wraps.
31. StateBlock: offline / error states wear amber (icon and plate) so a failure never looks like an empty shelf.
32. StateBlock: title + body grouped for screen readers; failures are announced (polite live region).
33. StateBlock: action is now a filled accent pill with shadow and haptic (was a pale tinted box).
34. StateBlock: body limited to 300px width for comfortable line length; hairline card border.
35. StateBlock: new `children` slot (used for suggestion chips on "No results").
36. SkeletonRows: same geometry as a real row (84 x 76 thumb, price bar and a Book-pill placeholder).
37. SkeletonRows: rows fade down in strength (calm, no pulse) and are announced as "Loading services".

## Rows (modules/servicesV2/ServicesV2Rows.tsx)
38. Thumb: "Paused" / "Sold out" ribbon across the foot of the photo, so the state is seen, not only read.
39. Thumb: only the photo dims for paused / sold-out items; the ribbon stays crisp.
40. Thumb and rows: hairline borders for definition on the light diet page.
41. Type photo (fallback art) fades in instead of popping.
42. ServiceRow: partner name shown with a small store icon when the shelf has several partners.
43. ServiceRow: paused copy "Not taking bookings now" (was "Paused for now" next to a "Paused" pill: said twice).
44. ServiceRow / ProductRow: action described as a hint ("Opens the service details") instead of inside the label.
45. ProductRow: "% off" in green worked out from the server's own struck-through price (shown only when >= 5%).
46. ProductRow: price line wraps instead of clipping when price, struck price and saving do not fit.
47. Rows: prices use tabular figures; title line height 19.5 for two-line names.

## Service list (modules/servicesV2/ServicesV2List.tsx)
48. Search button turns into an X while search is open.
49. Closing search always clears the query (closing from the field used to leave the list filtered).
50. Search placeholder "Search laundry by name".
51. Keyboard dismisses on scroll.
52. "Not sure what is wrong?" card fades in, has a hint and a light haptic.
53. "Not sure what is wrong?" chevron sits in an accent circle (reads as a tappable step).
54. Filter chips show how many services each holds.
55. Bookable services listed first, paused ones after (catalogue order kept inside each group).
56. Empty shelf: "<Shelf> is coming to your campus" with the shelf's wrench icon (was generic "Coming soon to ZenWe").
57. Empty filter: names the filter ("No dry cleaning services right now").
58. Count line shows the active filter ("6 services · Wash") and is a polite live region.
59. New "Clear" link next to the count resets filter and search together.
60. My bookings card: shelf-specific line ("Track your laundry pickups", "Track your repairs and approve quotes").
61. My bookings card: hint "Opens Orders, Services" and a hairline border.

## Product list (modules/servicesV2/ServicesV2Products.tsx)
62. Search button turns into an X while open; closing clears the query.
63. Search placeholder "Search chargers & gadgets by name".
64. Basket icon in the bar shows the real basket count badge.
65. Keyboard dismisses on scroll.
66. Store-closed notice fades in, is announced (alert role), has an icon well and an amber hairline.
67. Filter chips show item counts.
68. In-stock products first, sold-out ones after.
69. Empty shelf: package icon and "The campus store adds new items often. Pull down to refresh."
70. Empty filter names the filter; count line shows the active filter; new "Clear" link.

## Search (modules/servicesV2/ServicesV2Search.tsx)
71. Result groups list bookable items first, paused / sold out after.
72. Each result group shows its match count under the title ("3 matches").
73. Group link "Open" renamed "See all".
74. Suggestion chips: accent search glyph in front (was a grey chevron that read as navigation).
75. Suggestion chips truncate long names instead of overflowing the row.
76. "Try" label became "Try searching for"; the suggestions fade in.
77. New result summary line: "5 results for “iron”" (polite live region).
78. New: when every shelf fails to load with nothing cached, an offline / error state with "Try again" (was a wrong "Coming soon").
79. New: skeleton rows while shelves load (empty query and typed query); the page used to sit blank.
80. "No results" now offers up to four real item names as chips to tap.
81. Keyboard dismisses on scroll; placeholder starts with "Search".
82. Empty copy "Coming soon to your campus".

## Service details (modules/servicesV2/ServicesV2Detail.tsx)
83. Device / brand chips: radiogroup role, `selected` state, "Tap again to clear" hint.
84. Selected chip shows a check mark and a soft accent shadow; chips are full pills.
85. Block titles ("Select device", "Device model", "More from …") carry the 4px accent bar.
86. Loading: a skeleton shaped like the page (photo, title, price box) instead of list rows.
87. Not-found / loading bar shows the shelf name under "Service details".
88. Photo: soft foot shade so it sits on the page.
89. "Paused for now" tag gets a clock icon.
90. Shelf pill (e.g. "Laundry") above the service title.
91. Price in a white card with an accent edge (coupon-ticket feel), read as one phrase by screen readers.
92. Price uses tabular figures.
93. How-it-works box gets an accent hairline.
94. Description gets an "About this service" heading.
95. Partner line "By <name>" with a store icon well.
96. Trust tiles fade in one after another and have hairline borders.
97. Model input: accent border while focused.
98. Model input: clear button when text is typed.
99. Model input: accent caret, no autocorrect, Done key.
100. "More from" rows fade in, price in accent with the unit muted, "Opens this service" hint.
101. Sticky bar: hairline top border.
102. Sticky bar: the shelf's own payment promise under the price ("Pay on delivery" / "Pay after repair"), hidden when paused.
103. Book now: gradient like the Book pills, arrow icon, haptic, hint.
104. Paused Book button: muted grey pill (was a faded accent button that still looked tappable).
105. Keyboard dismisses on scroll.

## Services home (modules/servicesV2/ServicesV2Home.tsx)
106. Pull-to-refresh spinner uses the diet accent (was a hard-coded indigo #C7CAFF from the old navy look).
107. Header search pill gets a soft shadow and an "Opens search" hint.
108. Category tiles: hairline border, photo fade-in, "Opens <shelf>" hint.
109. Category tiles: "From ₹" price as a small accent pill chip.
110. Wide category tile: chevron in an accent circle.
111. Section title "Quick categories" -> "Browse by service" ("Laundry on campus" in the laundry-only launch).
112. New "How booking works" strip: three numbered steps restating the flow's promises (laundry: Pick a pickup time, Weighed at pickup, Pay cash on delivery). No times, counts or offers.
113. How-it-works strip is read as one sentence by screen readers; first step disc filled with the accent.
114. "Book a service" gets a sub line ("Picked up from your hostel room" / "Picked up from your hostel, price confirmed first").
115. Service cards: shelf name moved to a white pill on the photo; arrow disc next to the price.
116. Product cards: shelf pill on the photo and the server's struck-through price when sent.
117. Cards: hairline borders; prices in tabular figures; label/hint split for screen readers.
118. Card rails snap card by card (snapToInterval + fast deceleration).
119. Rail cards fade in one after another (capped at 8, respects reduce motion via FadeInUp).
120. "From the campus store" shows its real item count under the title.
121. New: two still placeholder cards while services load (the section used to be missing until data came).
122. New: offline / error state with "Try again" when every service shelf failed and nothing is cached.
123. My bookings card: fade-in, hint, hairline border, chevron in an accent circle.

## Booking flow (modules/services/ServiceBookingSheet.tsx)
124. Header: title is a header for screen readers; back reads "Back to the previous step" / "Close booking"; hit slop.
125. Header: step counter is a small accent pill "2/4" (read "Step 2 of 4").
126. Step headings get a short accent bar above them.
127. Section cards: 4px accent bar before every card title (turns red when the card has an error); titles are headers.
128. Invalid section border 1.5px (was 1px, easy to miss).
129. Field errors show an alert icon before the message; the footer error summary too.
130. Every text field (7) uses the accent caret and selection colour.
131. Choice chips are full pills; the selected chip shows a check mark.
132. Option cards and fabric swatches show the check badge when selected (fit cards already did).
133. Selected radio / checkbox rows: label turns accent and bold.
134. Quantity stepper: round buttons, light haptic, disabled state announced, tabular number.
135. Device cards: light haptic, hint, chevron in an accent circle.
136. Repair issue rows: light haptic; "inspection" note in accent so it stands apart from "starting".
137. Service list step: paused services show a grey "Paused" pill; partner group headings get a store icon.
138. Summary card "Edit" / "Change" is a tinted pill button (was bare text).
139. PDF / photo drop zones: light haptic, "Opens your files / photos" hints, slightly larger with rounder corners.
140. How-it-works, trust and notice boxes get matching hairline borders; notice announced as an alert.
141. Handover, day and time choices give a light haptic; selected day chip lifts with a shadow; rounder day chips.
142. Time chips show a check when picked; "Your own time" carries a clock icon (laundry); text kept to one line.
143. Own pickup time: hour / minute chips are pills; the chosen time shows in an accent confirmation box with a check (announced).
144. Estimate card gets an accent hairline; prices use tabular figures; footer price is a live region; main CTA has haptic and shadow.
145. Success: calmer titles without "!" ("Laundry pickup booked"), ring around the check, phone number in bold, selectable Booking ID, Track button shadow + haptic, "View my orders" -> "View my bookings".

## Booking tracking (app/service-booking/[id].tsx)
146. Tracking screen: booking ref pill in the status card (selectable); current step title in accent (amber while a quote waits) with a soft halo on its dot; "Booking details" card heading; Booking ID selectable; long row labels can shrink instead of clipping; star rating shows a word for the chosen stars (Poor … Excellent) with haptic; review counter after 400 characters; missing accessibility labels added to Rate, Cancel and Help; Help link gets an icon; Approve quote button shadow, haptic and busy state; back hit slop.

## Proposed shared changes (not made: outside my files)
- `modules/others/motion.tsx` `SlowLoadHint` could be reused by servicesV2 SkeletonRows after 8 s; it lives in a shared file, so not wired.
- `components/SafeImage.tsx`: a `transition` prop (fade) would let catalogue photos fade in like the local type photos now do.
- `utils/format.ts`: a shared `percentOff(price, original)` helper would keep the "% off" maths in one place (now in ServicesV2Rows).

## Not done / risks (lead please check visually)
- Home "How booking works" strip is a new block on the Services home (between Browse by service and Book a service). Copy restates existing promises only; check it is wanted and fits at 360px width.
- Service and product cards on Home: the shelf name moved from text into a white pill on the photo; check contrast on bright photos in dark mode.
- Chip count bubbles on list screens: check that 3-4 chips still fit nicely with counts on a 360px phone.
- Booking sheet section titles now start with a 4px bar (red when invalid): check the whole flow (repairs device -> issue -> details -> booking, laundry own-time picker) in both diet themes and dark mode.
- iOS: shadows on views with `overflow: hidden` (Stepper, Book now) are clipped on iOS as before; Android elevation shows them.
- Not run on a device or emulator (brief: lead checks visuals). `tsc` clean for my files; remaining errors are in app/checkout.tsx and app/tracking/[id].tsx (not mine).
