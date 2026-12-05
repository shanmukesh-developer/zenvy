# Tracker: Orders section (4 Dec 2026)

Files: `customer-mobile/app/(tabs)/orders.tsx` (O) and `customer-mobile/app/tracking/[id].tsx` (T).
Type-check: `npx tsc --noEmit -p .` exit 0, no errors (whole project).
Business rules unchanged: per-restaurant orders, cancel rules (server `canCancel` + local fallback untouched), 1-hour auto-cancel, COD + Wallet only, ₹19 + ₹4 fees (shown only from the order's own bill).

## Changes

### Orders tab: motion, helpers, accessibility base (O)
1. Card press scale is calmer (0.97 bouncy → 0.985, no bounce).
2. Card press scale is skipped when Reduce motion is on (`isReduceMotionOn`).
3. Order and booking cards now have `accessibilityRole="button"`, a label, a hint and an expanded state.
4. Expand/collapse LayoutAnimation is skipped with Reduce motion on (orders and bookings).
5. The unknown-status `console.warn` only runs in `__DEV__`.
6. Removed the looping `FloatingPulse` on the empty state (no looping motion); dropped unused BounceIn/PulseGlow imports.
7. New `STATUS_NOTE`: one plain line under the live progress bar per real status (e.g. "Packed and waiting for the rider.").
8. The Pending note says it is free to cancel from tracking until the store accepts (matches the cancel rule).
9. Shared `STAGE_LABELS` / `stageOf` helpers replace the duplicated inline stage maths.
10. One theme-aware danger red (`#DC2626` light / `#F87171` dark) replaces scattered `#EF4444`.
11. Unlit stars use a theme colour (light grey glowed on dark cards).
12. New `divider` colour for lines inside cards: the old near-white card border made dividers invisible in light mode.
13. Detail-section top border is now a hairline in the divider colour.

### Signed-out screen (O)
14. Lock icon replaced by a receipt icon in a soft accent circle.
15. Title bigger and bolder (20/800), marked as a header.
16. Subtitle rewritten (live tracking, Delivery PIN, one-tap reorder) and made easier to read (13.5, line height 20, max width).
17. Sign-in button is a full pill, 50 tall, with a bigger label and an a11y label.
18. New secondary link: "See places delivering to campus".

### Header and filters (O)
19. Page title 26/800 with tighter letter spacing, marked as a header.
20. New "N orders on the way" line under the title (real count, hidden at 0).
21. Filter bar is a round pill track (radius 999).
22. Filter tabs get `tablist` / `tab` roles and a selected state.
23. Active and Services tabs show real count badges (open orders, open bookings; hidden at 0, "9+" cap).
24. Inactive tab text is softened (opacity 0.78, weight 600); the active tab is bold 800.
25. Filter tabs are at least 38 tall.
26. Switching filters glides (LayoutAnimation, respects Reduce motion); tapping the current tab does nothing.
27. The active tab's shadow is turned off in dark mode (it showed as a smudge).

### Search (O)
28. Placeholder says what works: "Search by store, dish or order ID".
29. The border and icon turn to the accent colour while the search box is focused.
30. Selection and cursor use the accent colour.
31. Search box is a pill, 46 tall, with a 14pt font.
32. `autoCapitalize="none"` and `maxLength={60}`.
33. The search spinner uses the accent colour and has an a11y label.
34. Clear button has a button role and a slightly bigger icon.
35. New live "N orders match" line under the search box (real count of the filtered list).
36. ScrollView keeps taps while the keyboard is up (`keyboardShouldPersistTaps`) and closes the keyboard when you scroll.
37. Removed the -8 top margin so the search box no longer crowds the header band.

### Loading / error / empty states (O)
38. Pull-to-refresh spinner background follows the theme (dark card in dark mode).
39. The refresh-error strip has an icon, a border, a "Try again" action and a 44 minimum height.
40. Order and booking shimmers get "Loading…" a11y labels.
41. All empty and error states use one soft accent icon circle (`EmptyIcon`).
42. Empty and error titles are 17/800 and marked as headers.
43. Empty-state body copy has better line height and a max width.
44. Empty-state buttons are 48-tall pills with icons (refresh / arrow).
45. The empty-state button glow uses the diet accent (it was always red, even on the green veg theme).
46. "No orders yet" copy mentions live tracking and one-tap reorder.
47. "Browse restaurants" → "See places delivering to campus" (ZenWe wording), in 2 places.
48. Empty Active filter: "Nothing on the way", with a clearer line.
49. No search match: a search icon and a hint (try a store, a dish or an order ID).
50. "See all orders" from the Past empty state now glides.
51. The filtered list is computed once (`visibleOrders`) instead of three copied filter blocks.

### Section headings (O)
52. "On the way" / "Earlier" headings get ZenWe's 4px accent bar.
53. Heading counts are a round accent pill.
54. Bug fix: "1 orders" → "1 order" (uses `plural`).
55. Counts come from the whole filtered list, not just the cards rendered so far.
56. Service bookings get a "Service bookings" heading with an "N open" pill.

### Order card, collapsed (O)
57. Live order cards get a diet-line border so they stand out from past ones.
58. The image placeholder colour follows the theme (a beige `#F3EDE4` square showed in dark mode).
59. The store image has a hairline border and `resizeMode="cover"`.
60. Cancelled orders' store images are dimmed.
61. Shopping-list orders show a basket icon instead of a store icon.
62. Meta line: "#ZEN-123 · 3 items · date", with line height 16.
63. Delivery slot shown as a campus slot pill with a clock icon (was a bold text line).
64. The status pill and slot pill sit on one wrapping row.
65. Price uses tabular figures at weight 800.
66. A cancelled order's price is struck through and muted.
67. The payment line under the price has a cash or wallet icon.
68. A cancelled Wallet order says "Refunded" under the price.
69. The live progress bar has one a11y label ("Step 2 of 5: Order confirmed"); the step labels are hidden from screen readers.
70. Future steps are lighter (opacity 0.7), and the labels' font scaling is capped so they don't clip.
71. New status note line under the progress bar (see 7).
72. Card PIN strip: key icon, bold label, border.
73. Tap the PIN on the card to copy it (new); it shows "Copied" in place, with no alert.
74. The PIN has an a11y label read digit by digit.
75. Track order button: navigate icon, 48 tall, 14/800 label, a11y label with the store name.
76. "Order details" is now a real button (role, 36 tall) instead of plain text inside the card.
77. Collapsed cancelled card shows the store/system cancel reason (one line, info icon).
78. Rate row: "How was it?" title with a subtitle, a bordered pill, outline stars and an a11y label.
79. Rated row: "You rated" label, star gold constant, theme-aware unlit stars, a11y "rated N out of 5".
80. Reorder button: refresh icon, 44 tall, a11y label with the store, busy state.
81. Reorder on other cards is dimmed and disabled while one reorder is running.
82. Details button: chevron icon; outlined next to Reorder, filled when it stands alone.
83. Bug/UX: a gone store's collapsed card now says "This store is no longer on ZenWe." (before it only lost the Reorder button, with no reason).

### Order card, expanded (O)
84. Expanded PIN box is tap-to-copy with a "Copied" state; its hint text wraps properly.
85. Cancel reason sits in a soft red box with an icon.
86. New: "Placed <date, time>" line.
87. New: order ID chip that copies the ID with one tap (support asks for it).
88. New: a clear line when an order has no item details.
89. Item rows: quantity in accent bold ("2×"), name on its own line, stable keys.
90. Item line totals are hidden when the line has no amount (no ₹0 lines).
91. All bill amounts use tabular figures (`billValue`).
92. The total row is 14/800 with its own hairline above.
93. Payment line has a cash or wallet icon.
94. New: delivery address line (only when the order has one).
95. Help link: help-buoy icon, 40 tall, role and label; copy shortened to "Need help?".
96. Rate link: star icon, 40 tall, role and label; sits beside Help.
97. Expanded Track button: navigate icon, a11y label.
98. Contrast fix: Reorder text and spinner were white on the accent; they now use `onAcc` (unreadable on the dark veg green before).
99. Reorder icon, plus dimmed while another reorder runs.
100. New "Hide details" button at the bottom of the expanded card.
101. "Load older orders" → "Show older orders": clock icon, pill, 44 tall, busy state.
102. New quiet "That's all your orders" end marker (more than 5 orders, all loaded).
103. Bottom spacer 100 → 110 so the last card clears the floating basket button.

### Service bookings (O)
104. Booking card leads with a service icon tile (matches the order cards).
105. Status is now a pill (live dot / check / cross) instead of coloured text.
106. Title 16/800; meta line joins "Booking #ref · slot · date".
107. "Quote pending" is a quieter label; "estimate" → "Estimate".
108. The quote-ready pill gets a soft accent background.
109. The caller line has a phone icon.
110. Track booking is 40 tall with a hitSlop, and there is a chevron showing expand state.
111. Description and location lines are easier to read; the location line has an icon.
112. Timeline: the "●" text dots are now drawn dots joined by a line; the latest stage is bold accent.
113. Payment line has a wallet/cash icon.
114. Accept-quote button: a11y label/state, dims while busy.
115. Cancel booking: tinted danger button, 46 tall, role and state.
116. Booking help link: icon, 40 tall, role.
117. Booking empty copy rewritten; icon is shirt (laundry) in the shared circle.

### Tracking screen (T)
118. Confetti removed (owner rule 4) and the library import dropped; replaced by a calm one-time note ("Order placed. <store> has it now." / "Delivered from <store>. Enjoy!") that fades in and hides after 8 s.
119. Copying the PIN shows "Copied" in place instead of a blocking alert.
120. New: "Copy ID" tile replaces Share once delivered; an order ID chip in the summary copies it too.
121. The shared status text now includes the order ID, the slot, and "being picked up" when the rider is at the store (still never the PIN).
122. Loading screen: spinner in a soft circle, bigger title, live-region announcement.
123. Loading, error and cancelled screens get a floating Back button (before, there was no way back on screen).
124. Error screen icon matches the cause (lock / offline / not found).
125. Error and cancelled buttons are 50-tall accent pills; "Try again" has an icon; links are accent, 40 tall.
126. Cancelled screen: the white button with black text (wrong in dark mode) is now accent with `onAcc`.
127. Cancelled screen shows "store · order ID" under the title.
128. Cancelled reason sits in a soft red box with an icon.
129. Refund / "no payment taken" line moved into its own card with a wallet/cash icon.
130. Header: title 18/800, one line, store · ID line truncates; the back button is visible on light (it was a white 5% circle) and 40 tall.
131. The Live chip is a pill with an a11y label, and is hidden once the order is delivered.
132. Gate banner: alert role and live region, icon in a circle, Call pill with icon and label, bigger dismiss area.
133. Status card: soft lift shadow; "Current status" eyebrow in caps.
134. Headline is more exact during Preparing: "Rider at the store" / "Packed and ready" from the real status.
135. New sub-line under the headline from real data (store / rider name / slot / stall), replacing the old vendor-only line.
136. Headline is a polite live region so screen readers announce changes; up to 2 lines.
137. ETA chip: location icon at the gate, shrinks instead of overflowing, a11y label.
138. Bug fix: Delivered now highlights the "Delivered" step (before, no label was highlighted at the end).
139. Progress bars 5px; done steps in text colour, future steps faded; one a11y step label.
140. Live rider distance: own row with a navigate icon and divider, and the "updated Xs ago" part is muted.
141. Receipt card: receipt icon circle, lift, pill button 40 tall, busy state, one-line number.
142. Shared-route banner uses the diet theme (was fixed emerald with `#888` text).
143. Shopping-list card: themed icon tile, header role, steps as small-caps labels, hairline divider.
144. Shopping-list waiting rows use static camera/document icons instead of endless spinners.
145. Proof photos: themed placeholder (was `#222`), rounded 14, hairline border, a11y labels.
146. Approve buttons are accent pills (46 tall) with `onAcc` text, roles and busy state; the bill amount uses tabular figures in the text colour.
147. PIN card: key icon, border turns accent once out for delivery, an "Enlarge" chip with icon, "Tap to copy" hint, tabular 30pt PIN, digit-by-digit a11y label.
148. Action tiles: icon in a soft circle, 78 tall, 18 radius, roles, disabled state, rider name in the call label.
149. Waiting-for-store box: alignment bug fixed (it had a 16px side margin inside an already padded list, so it sat narrower than every other card); hourglass icon circle in place of a spinner; store name in the title.
150. Cancel button: icon, 50 tall, theme danger colours, dims while cancelling, a11y hint.
151. Rate prompt: lift, role/label, "10 ZenWe Points" (the server's real value, orderController B24), outline stars.
152. Rated row: "4 out of 5" instead of "4★"; theme-aware unlit stars; one a11y label.
153. Order summary: 4px accent-bar section title, store line, items with accent quantity and line totals (only when present).
154. New: delivery and platform fee rows from the order's own `priceBreakdown` (hidden when absent).
155. Summary total 17/800 tabular; the label wraps beside it.
156. Slot shown as a campus slot pill; address with a location icon; new "Placed <date time>" line.
157. Enlarged PIN modal: tap to copy, auto-fit 52pt tabular PIN, accent Close on a soft background (was a grey that couldn't be seen), modal a11y.
158. Cancel modal: fade instead of slide, icon circle, store · ID line, "store has not accepted yet, so cancelling is free" while Pending, pill buttons 50 tall, outlined "Keep my order", busy state.
159. Rating modal: Ionicons stars in the shared gold (was a ★ glyph in `COLORS.gold`), radio roles, bigger touch area.
160. New word under the stars (Poor … Loved it).
161. Review box: taller with top-aligned text, border, accent selection, a different placeholder for 3 stars or fewer, a character counter.
162. Submit / Maybe later: pill 50 tall, roles, busy state; Maybe later 40 tall.
163. Modal overlay 0.85 → 0.6 black (less heavy); modals get max widths for tablets.

Total: 163 numbered changes (some lines group closely related edits in one spot).

## Proposed shared changes
- `components/AnimatedSection` StaggeredSection: confirm it respects Reduce motion (Orders and Tracking rely on it for the fade-ins).
- A shared `EmptyState` (icon circle + title + body + pill button) in `components/` would let other tabs match the Orders empty states.
- `utils/format`: a `formatPin` / `spacedDigits` helper for a11y, used here and in checkout success.
- `react-native-confetti-cannon` may now be unused app-wide; the lead can check and remove the dependency.

## Not done / risks (lead please check visually)
- Confetti removal on Tracking follows owner rule 4, but it removes a visible celebration; check that the owner is fine with the calm note.
- Filter tab badges plus long labels on very narrow phones (320dp) at large font scale: check that "Services" plus a badge does not clip.
- Collapsed order card: the status pill and slot pill wrap onto two lines when the slot label is long; check the spacing.
- Strike-through price on cancelled cards: check that the owner likes it.
- The tracking `reduceMotion` variable is now unused (kept; harmless).
- Not run on a device or emulator (brief forbids it); dark veg/non-veg and light themes all need a visual pass.
