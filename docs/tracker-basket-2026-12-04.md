# Tracker: Basket section (basket tab + checkout), 4 Dec 2026

Files: `customer-mobile/app/(tabs)/basket.tsx`, `customer-mobile/app/checkout.tsx`.
Price maths, fee logic, quote calls, order submission, idempotency and navigation targets are unchanged.
Type-check: `tsc --noEmit -p .` exit 0, no errors in either file.

## Basket tab (`app/(tabs)/basket.tsx`)

### Header
1. Title "Your basket" 20 → 22 px, tighter letter spacing, left-aligned, marked as a header for screen readers.
2. New subtitle under the title with real counts: "3 items in Restaurants · 2 shops" (or "Restaurants basket" when empty).
3. Title block can shrink (`minWidth: 0`), so a long subtitle never pushes the Clear button off screen.
4. "Clear this basket" text button → compact "Clear" pill with a bin icon.
5. Clear pill: full round radius, hairline border in the diet line colour, fixed 32 px height.
6. Clear pill: bigger touch area (hitSlop) and press opacity.
7. Clear pill: accessibility hint says it asks first and the other baskets stay.

### Basket switch (four tabs)
8. Switch track radius 12 → 16, padding 3 → 4, diet hairline border (was transparent).
9. Each tab: min height 40 → 48 (touch target), radius 9 → 12.
10. Selected tab gets an edge border; its shadow is turned off in dark mode (it made a muddy glow).
11. Light selection haptic when switching tabs; tapping the tab you are already on does nothing.
12. Empty baskets' labels are dimmed (62%) so the ones with items stand out.
13. Count badge restyled: accent fill when selected, soft accent when it has items, outlined when 0.
14. Count digits are tabular, so the badges don't shift width.
15. Removed the dead `false ? … : …` count branch and the unused `onColor` variable.

### Group basket ("Order together")
16. Icon well gets a hairline border and is hidden from screen readers (it was read out as an extra element).
17. "Order together" marked as a header; description 11.5 → 12 px with line height 16 (it was cramped).
18. Start / Join buttons → round pills, at least 64 × 32 px, with press feedback.
19. Join becomes "Close" while the code box is open; closing clears the half-typed code.
20. Join accessibility label changes with the state ("Close the join box").
21. Room code box: autofocus when opened, so there's no second tap.
22. Room code is upper-cased as you type, max 16 characters.
23. Room code box: 15 px text, letter spacing 1, 1.5 px border that turns accent once the code is long enough.
24. Room code box background now uses the diet soft tint in light mode (was a grey #F1F4F8).
25. Room code box gets a "Room code" accessibility label.
26. Join submit: text colour now `onAcc` (black text on maroon failed contrast); 44 px tall.
27. Join submit looks disabled (50%) until the code has 3+ characters (tapping still explains, as before).
28. Removed the dead `false ? …` legacy group card markup (about 15 lines).
29. Status dot sits in a soft coloured ring (green live / amber waiting / red error); no animation.
30. "Group basket live" text uses a deeper green on light cards (#047857) for contrast; lighter in dark.
31. Status line is a polite live region, so screen readers hear status changes; one line with no overflow.
32. Room message line height 15 → 16 with min height (it no longer clips 2-line messages).
33. Room code label now reads "Room code · share it with your roommates".
34. Room code 18 → 20 px, letter spacing 1.5, tabular digits, selectable for long-press copy.
35. Copy button → pill with a copy icon; it shows "Copied" with a tick for 2 s instead of a blocking alert.
36. Copy gives a light haptic; accessibility label says the code / "Room code copied".
37. "Leave group" now asks first ("Leave the group basket? The items in your basket stay on this phone.").
38. Leave pill: full round radius, slightly stronger border, accessibility label.
39. Countdown digits are tabular (no jitter each second); the whole line reads as one accessibility label.

### Empty state
40. Empty title names the basket: "Your Groceries basket is empty".
41. Empty title marked as a header; 18 px, weight 900.
42. Basket art circle gets a hairline ring; the decorative art is hidden from screen readers.
43. Removed the dead `false ?` empty-icon branch.
44. Browse button → round pill, 48 px tall, 14 px label, arrow icon.
45. Browse button gets an accessibility role and label.
46. NEW: "Waiting in your other baskets" chips switch with one tap to baskets that have items (real counts).
47. Empty card padding and radius (24 → 22) tuned; description width capped at 320 so lines don't run edge to edge.

### Item cards
48. Item card radius 16 → 18, edge colour from the diet theme, soft card shadow.
49. Photo 60 → 64 px, radius 14, tinted backdrop while loading.
50. No-photo placeholder uses the diet soft tint plus the basket's own icon (shopping-list icon for lists), not grey + a fork.
51. Item name 13 → 14 px, weight 800, line height 19.
52. "from <store>" is clipped to one line.
53. Options summary is no longer italic; 2-line cap with proper line height.
54. "Added by" tag → round pill with a person icon in the diet accent.
55. "Price after shopping" shown as a neutral pill.
56. "est." → "estimate".
57. Prices use tabular digits; the price row wraps cleanly on narrow phones.
58. The 🗑️ emoji → Ionicons bin (consistent icon set, no emoji).
59. Remove button: fixed 30 × 30 px, centred icon, bigger hitSlop.
60. Remove alert "Cancel" → "Keep it" (clearer).
61. Quantity stepper: soft diet track with a hairline border, radius 12.
62. Minus turns into a bin at quantity 1 (it already removed the line; now it says so).
63. Plus button filled with the accent (`onAcc` icon), so the main action is obvious.
64. Stepper buttons 28 → 30 px; quantity 15 px, tabular.
65. Stepper accessibility labels include the current quantity; at 1 the minus reads "Remove <item>".
66. Stagger delay capped (at most 6 × 70 ms), so long baskets don't take seconds to fade in.

### Notices
67. Closed / store-closed banners: icon in a round well in the accent colour (was a bare grey icon).
68. Banner text line height 12 → 17: two-line messages no longer clip descenders.
69. Banner title 12 → 13 px; banner radius 14 → 16.
70. Banners announce as alerts to screen readers.
71. Unavailable banner: "One item is unavailable" when there is only one.
72. Unavailable title in a deeper red for contrast; the item list is capped at 3 lines.
73. Unavailable "Remove" → round pill, 32 px tall, hitSlop, accessibility label with the count.

### Add more
74. "Add more items from X" → "Add more from X" (fits long names).
75. Dashed accent border (an "add here" cue), radius 16, min height 46, hitSlop.
76. The campus stall's live name is used in its "Add more" row.

### Bill (single-shop basket)
77. NEW card title "Bill summary" with the ZenWe 4 px accent bar.
78. Small "Updating…" tag in the title row while a fresh bill loads.
79. Bill card radius 20 → 18, diet edge colour, soft shadow.
80. Bill labels 12 → 13 px; values tabular, rows centred with a 10 px gap.
81. Guest bill: a "Sign in" pill right in the bill card (it was text only).
82. Guest note copy: "Sign in to see the delivery fee, your coupons and the final bill."
83. Shopping-list row label "(est.)" → "(estimate)".
84. Discount rows get a price-tag icon and a deeper green (#047857) for contrast.
85. "Free" delivery uses the same contrast-safe green.
86. Total row: dashed tear line in the diet line colour; "To pay" 14 px.
87. Total amount uses a shared style: 22 px, tabular, tight spacing.
88. NEW: "You save ₹X on this order" pill, from the server's `totalDiscount` (shown only when > 0).
89. NEW: rider-delivered bills note "The rider calls you when they reach your gate." (stall bills keep their own note).
90. Bill notes share one style (12 px, line height 17).
91. Bill skeleton uses the theme's track colour (was a hard-coded grey).
92. Skeleton is one accessible element labelled "Calculating your bill".
93. Bill error: icon + 13 px title, line height 17, announced as an alert.
94. "Try again" → soft accent pill with a refresh icon (red is kept for remove actions only).
95. "Choose again" → accent pill with `onAcc` text.

### Delivery instructions
96. Title → "Delivery instructions" card title with the accent bar.
97. NEW: "2 picked" counter in the title row (only known ids are counted).
98. Copy adds "Saved for your next order." (it was already saved, but nobody was told).
99. Chips → round pills, 36 px tall, soft accent fill when off, full accent when on.
100. Selected chips show a tick.
101. Chips are checkboxes for screen readers, with checked state and label.
102. Light haptic on toggle.
103. Card padding 14 → 16, radius 16 → 18, diet edge colour.

### Floating checkout
104. Label text uses `onAcc` (white on light green failed in dark Veg).
105. NEW: the server bill total shows in a pill on the right of the button (signed in, bill ready, not blocked).
106. Bag icon on the left; a lock icon when checkout is blocked.
107. Label shrinks slightly instead of wrapping; min height 56, radius 16 → 18.
108. Accessibility label includes the amount to pay; disabled state is announced.

### Multi-shop sections
109. NEW shared section head: icon in a soft well, 15 px name, and "2 items · Order 1 of 2" (Booking for stalls).
110. Section head reads as one header to screen readers.
111. "Subtotal" → "Item total" (same word as everywhere else).
112. Taxes row added to section bills when the server bill has taxes (the single bill already showed it).
113. Section discounts get the icon and contrast green; the total row uses the dashed line and tabular 19 px.
114. Guest section bill says "Sign in to see this order's fees and final bill."
115. Section skeleton uses the theme track colour and one accessibility label.
116. Section error copy line height 17; announced as an alert; Try again → soft pill.
117. Fee note gets a receipt icon and the shared note style.
118. Section checkout buttons: `onAcc` text, lock icon when blocked, disabled state announced, min height 50.

### Campus stall sections
119. "No fee" in the contrast-safe green.
120. Closed / gone / sold-out messages merged into one icon row (clock or alert), with sold out in deeper red.
121. Pickup note gets a walking icon and the shared note style.
122. Stylesheet: removed unused styles (tracker card, progress bars, old group buttons, `empty`/`emptyText`).

## Checkout (`app/checkout.tsx`)

### Header and empty screens
123. Header bottom corners rounded (24) to match the Basket tab header.
124. Back button 36 → 40 px with a hairline edge, hitSlop, label "Back to your basket".
125. Title 17 → 19 px, weight 900, marked as a header, one line.
126. Subtitle in the header ink (was grey on the tinted band) and adds the item count: "from Spice Hub · 3 items".
127. Sign-in screen: lock icon in a soft diet circle in the accent colour.
128. Sign-in button → round pill with a sign-in icon and accessibility label.
129. Empty screen: basket icon in a soft circle; copy "Nothing to check out here" / "…a place delivering to campus".
130. Empty screen button → pill with an arrow; centre title 18 → 19 px, weight 900; text width capped.

### Deliver to
131. NEW section title helper with the ZenWe 4 px accent bar, used for every checkout section.
132. "Your college" → "Deliver to", with a college tag (e.g. "SRM AP") once picked.
133. Missing-college warning gets an icon and a contrast-safe red.
134. College cards: school icon, 15 px name (was 12), min height 92, radius 18.
135. Selected tick 16 → 20 px, white on the deepened accent (black on maroon failed contrast).
136. "Ordering paused" uses the contrast-safe red.
137. NEW caption "Saved places · long press to remove" (the long press was hidden).
138. Saved place chips → round pills; label weight 600 → 800.
139. Amrita drop point: icon in a soft well plus "The rider calls you when they arrive."
140. NEW field label "Hostel block and room"; placeholder shortened to "e.g. Ganga, Room 304".
141. Address border turns red only after you've used the field or tried to place (it was red on arrival).
142. The field you're typing in gets an accent border.
143. NEW clear (x) button inside the address field.
144. Address field: word capitals, no autocorrect, accessibility label and hint.
145. NEW helper under the address: "The rider calls you at your hostel gate" (the stall's name for stall orders; room door when door delivery is on), or a red "Add your hostel block and room number."
146. "Save as my hostel & room" box 18 → 20 px, contrast-safe green, smaller spinner, bigger touch area.
147. "Save this place" link and its label picker: weights 500 → 700, hitSlop, Cancel has a role and label.
148. NEW caption "Pick your block"; block chips → pills, 34 px tall, a tick when selected.
149. Landmark: field label "Landmark or note (optional)", shorter placeholder, focus border, accessibility label.
150. Rider note → soft tinted strip with a chat icon and an accent "Rider note:" lead-in.

### Add-ons, stall, coupons
151. "Pairs well" cards show the item's real catalogue photo when there is one (emoji, then icon, as fallbacks).
152. Add-on cards: diet edge colour (was a fixed dark border in light mode), 128 px wide, radius 18.
153. Add-on names get a fixed 2-line height, so the cards line up; price is tabular, weight 900.
154. Add-on "Add" → pill with a plus icon; the whole card has a role and "Add X, ₹Y" label.
155. Stall notice: icon in a well, deeper orange for contrast, text aligned to the top; Remove add-ons has a role.
156. Coupons are drawn as ZenWe coupon tickets: side notches cut in the page colour and a dashed tear line.
157. Coupon card borders and text use theme colours (the fixed `COLORS.borderDark` / `textSecondary` broke in light/dark).
158. Selected coupon gets a tinted fill and an accent border.
159. Coupon icon in a soft round well; code 13 px with letter spacing.
160. Footer shows the expiry, in the accent colour when it's 2 days or less; otherwise "Tap to apply".
161. "Applied" gets a tick, or a small spinner while the coupon is applying.
162. NEW "Remove" link in the coupons title once a coupon is applied; otherwise "N available".
163. Coupon accessibility label includes its type and expiry; busy while applying; light haptic on tap.
164. No-coupons card: theme colours, gift icon in a soft well, accent "Spin the wheel" link, role and label.

### Payment
165. NEW line under the title: "Cash on delivery or your ZenWe Wallet. No card details needed." (stall: cash only).
166. Cash copy names the handover point: "…at your hostel gate" / "…at your door" with door delivery.
167. Payment icons sit in 38 px wells, tinted when selected.
168. Payment titles 13 → 14 px; description line height 16; the fixed grey `COLORS.textSecondary` removed.
169. Radio 16 → 22 px with a 10 px dot, easier to see.
170. "Shopping list is paid in cash" note gets an info icon.
171. Door delivery: tinted when on, icon in a well, price moved into a "+₹10" pill (filled when on).
172. Door delivery accessibility label explains what it does.

### Bill
173. NEW "Bill summary" title with the accent bar; an "Updating…" tag while the bill refreshes.
174. Bill loading: skeleton rows in the bill's shape instead of a spinner (nothing jumps when it lands).
175. Bill error: announced as an alert, 13 px title; error buttons get press feedback and roles.
176. Bill labels in the secondary ink so the total stands out; 12 → 13 px.
177. Values 12 → 13 px, weight 800, tabular.
178. Free delivery and discounts in the contrast-safe green; discounts get a price-tag icon.
179. Total row: dashed tear line; "To pay" 15 px, weight 900; amount 24 px, tabular; accessibility label.
180. "You save ₹X" → a green pill with a tag icon.
181. NEW note when the basket has other shops: "This order is only from X, with its own fees. The other shops stay in your basket for their own order."
182. Shopping list row says "After shopping" when there's no price estimate (it showed ₹0), and "(estimate)".
183. Card has a soft shadow and the diet edge colour.

### Place order
184. NEW summary strip above the button: drop point, the chosen slot, and payment, all from this screen.
185. Button: bag icon (moon when closed), 16 px weight-900 label that shrinks instead of wrapping, min height 56, radius 18.
186. "Placing order…" → "Placing your order…"; the button stays full strength while placing.
187. NEW one-line reason under the button when it can't be placed yet ("Pick your college to continue.", "Add your hostel block and room to continue.", "Updating your bill…"), as a polite live region.

Total: 187 changes (122 basket tab, 65 checkout).

## Proposed shared changes (not made; outside my files)
- `CartContext.DELIVERY_INSTRUCTIONS` labels still carry emoji (🌱📞🛡️). The Basket tab maps them to clean text; better to fix the source.
- `SAVE_GREEN` / `WARN_RED` (contrast-safe green/red per theme) are now defined in both files; they belong in `constants/theme` or `dietLightTheme`.
- `DeliverySlotPicker` could take the same accent-bar section title for consistency on checkout.
- `useReduceMotion`: `StaggeredSection` / `BounceIn` / `FloatingPulse` should honour reduce motion centrally.

## Not done / risks (the lead should check visually)
- Coupon ticket notches: they're painted in the page colour (`diet.pageDeep`). Check they look like cut-outs in light and dark, and on the first card at the scroll edge.
- Floating checkout: the amount pill plus a long label like "Go to checkout · 12 items" on a 360 px phone (the label shrinks to 85%).
- Dark Veg: `onAcc` is dark green on #4ADE80. Check the qty plus, the chips, and the checkout and section buttons.
- The address field's red border now waits for a blur or a place attempt (by design); confirm the owner is fine with that.
- "Leave group" now asks before leaving (new confirm dialog).
- The room code "Copied" pill replaces the old "Room code copied" alert.
- Not run on a device or emulator (brief rule); type-check only.
