# Tracker: Profile section polish (4 Dec 2026)

Files: `app/(tabs)/profile.tsx`, `app/wallet-history.tsx`, `app/notifications.tsx`, `app/help.tsx`, `app/about.tsx`.
Type-check: `npx tsc --noEmit -p .` exits 0 with no errors (2 runs).

## Profile (`app/(tabs)/profile.tsx`)

### Signed-out view
1. Header now uses the same light diet band (rounded bottom) as the signed-in view, title marked as a header.
2. Bare grey lock icon replaced by a person icon in a soft accent circle.
3. The message now sits in a card (same surface and lift as the other cards).
4. Title 19px/800, centred; body copy no longer repeats the title ("orders, wallet, coupons, rewards, hostel room").
5. Sign-in button uses the diet accent with readable on-accent text (was the hard-coded red), full-width round pill, 50px tall.
6. Sign-in button gets a log-in icon, press scale, haptic tick and an accessibility label.

### Header and profile card
7. Header band gets an "Edit" pill on the right that opens the editor (quick way to edit).
8. Avatar press: active opacity, role, label and hint.
9. Camera chip on the avatar shows that it can be edited.
10. Streak badge: icon and number in a row (the icon was nested in Text and sat off-centre), on-accent colours, ring in the card colour.
11. ZenWe badge is a round pill and says "ZenWe Elite" for Elite members (real `isElite` flag).
12. Streak capsule: round pill with a flame icon, accent tint when a streak is running, neutral tint otherwise.
13. Streak capsule: role, label, hitSlop.
14. Name 24px/800 with tighter tracking, up to 2 lines (long names were cut off).
15. Friend code chip: round pill with border, label and code styled separately (code bold and spaced), copy icon.
16. Friend code chip: role plus a label that reads the code out.
17. Address box redesigned: icon in a well, a small "Delivering to" label, 13.5px bold address.
18. Address box empty state: dashed accent border, soft accent fill and "Add your hostel block and room" in the accent.
19. Address "Edit" text is now an outlined pill with a pencil icon ("Add" when empty).
20. Address label reads "Delivery to: …".
21. About-me tile: icon in the label row, can show 4 lines, clearer placeholder ("Add a line about you, like your course or year.").
22. About-me tile: role and label.
23. Mobile and Email tiles now open the editor (before, they did nothing when tapped).
24. Mobile and Email tiles: call and mail icons in the label row.
25. Empty Mobile or Email shows "Add number" / "Add email" in the accent (was "Not set").
26. Long emails cut in the middle, so the domain stays visible.
27. Repeated inline tile styles moved into shared `infoTile`/`infoLabel` styles (one radius, padding and border for all three).
28. Stats panel background and border follow the theme (was a fixed #FAFAFA / #1C1B1F).
29. Stat dividers are a hairline in the theme colour (they were white at 10%, so they did not show in light mode).
30. Stat labels use the theme's secondary text colour (was #888, weak contrast in dark mode).
31. Stat numbers use tabular figures, weight 800.
32. Delivered count uses en-IN grouping.
33. Wallet value same size as the other stats (was 13px), shrinks to fit large balances instead of being cut off.
34. "History ›" link now uses an Ionicons chevron with matching size and weight (was SymbolIcon reusing the label style).
35. Delivered and Points stats get accessibility labels.
36. Badge progress uses the animated `ProgressBar` (fills smoothly, accessible progress role, respects reduce motion).
37. Progress track uses the theme track colour (was #000 / #E0E0E0).
38. Progress title limited to 1 line with flex, so a long badge name cannot push the count off screen.
39. "All earned" shows "Done" instead of a lone ✓ symbol.
40. New line under the bar: "N more delivered orders to go" (worked out from the server's threshold).

### Section titles
41. Every section title follows the ZenWe style: a 4px accent bar, 16px/800 dark ink (was 12px with a 3px gold left border).
42. Section titles are marked as headers.
43. The right-hand section links use one style: accent text, chevron, hitSlop, link role.

### Food preference
44. Diet chips are round pills, at least 36px tall.
45. Active diet chip text uses on-accent colour (it was black on the maroon accent, which was hard to read).
46. Diet chips show a drawn square veg / egg / non-veg mark ("Everything" shows a cutlery icon).
47. Diet chips use radio role and state; the group uses radiogroup.
48. Divider uses a theme hairline (it was invisible white on the light card).
49. Allergen chips are round pills with a check icon when on and an add icon when off.
50. Allergen red is readable: #B91C1C on #FEF2F2 in light mode, a soft red in dark mode (was #EF4444 on a 15% tint).
51. Allergen chips use checkbox role and state with descriptive labels.
52. Custom-allergy remove button: Ionicons close-circle, bigger hitSlop, role, haptic.
53. Long custom allergy names stay inside the chip (maxWidth, shrink, 1 line).
54. Allergy input: round pill, 44px tall, placeholder in the theme colour, accent border while it has text.
55. Typing an allergy and pressing Done on the keyboard adds it; the logic moved into `addCustomAllergy` (also squeezes extra spaces).
56. Add button is dimmed and disabled while the input is empty; it gets a plus icon, on-accent text and accessibility state.
57. Hint line gets an info icon and better line height.

### Notifications block
58. Section title gets an "Inbox" link to `/notifications`, the notification list screen.
59. Push row: icon in a round accent-soft well; filled bell when on.
60. "On" state is a filled accent pill with a check ("Turn on" stays outlined).
61. Push row: role, label and active opacity.
62. Label 14px (was 12px); descriptions have a line height.
63. Removed the -8px overlap between the push row and the categories card; spacing now matches the rest of the page.
64. While push is off, the categories card shows a note: "Turn on order updates above so these reach this phone."
65. Category row dividers use the theme hairline.
66. "Always come through" footer gets a shield icon and a top hairline.

### Badges
67. Section title gets a "Rewards" link.
68. Badges wrap three to a row (they were all on one row, so with many badges each was a sliver with clipped titles).
69. Badge cards are tinted with their tier colour.
70. Badge title and description are centred, up to 2 lines, and the description uses the theme colour (was #888).
71. Badges get accessibility labels.
72. Empty state: ribbon icon in an accent well instead of three emojis at 15% opacity.
73. Empty-state text uses theme colours (was #666, unreadable in dark mode).
74. Footer dividers use the theme hairline (were invisible).
75. Footer no longer says "ZenWe Points … ZenWe Points" twice; it shows "N points" with tabular figures.

### Spin & deals
76. Spin card uses PressScale (press scale that respects reduce motion).
77. Spin card has 16px side margins like the other cards (it was flush to the screen edges).
78. Spin card border turns accent when spins are ready.
79. Spin card accessibility label: no stray double spaces, and no "0 of 5" before progress has loaded.

### Coupons
80. Coupon count added to the title ("Your coupons · 3", from the real list).
81. Coupon cards are now a ZenWe ticket: half-circle notches on both sides and a dashed tear line.
82. Coupon card uses the theme card surface (was a fixed cream #FFFDF5).
83. Coupon type is a pill with an icon (bicycle for delivery, tag for discount).
84. Coupon title 15.5px/800, up to 2 lines.
85. Expiry line gets a clock icon and turns red when the coupon expires today or tomorrow.
86. Code row uses the accent-soft tint (was black at 30%, a muddy grey box in light mode).
87. Copy button: accent fill, on-accent text and an icon (it was white text on white at 8%, invisible in light mode).
88. Copy button: role, label with the code, hitSlop.
89. Coupon scroll gets right padding so the last ticket is not flush to the edge.
90. Empty coupons: icon in an accent well, title in the main text colour.
91. Empty coupons button: round pill, on-accent text, press scale.
92. With Deals switched off, the empty state says "Coupons you win show up here" and the button says "Open rewards" (it used to say "Spin the wheel" but opened Rewards).

### Invite friends
93. Card uses the theme card and lift (was a yellow wash that clashed with the maroon/green themes).
94. Icon well uses the accent-soft colour; people icon instead of a link icon.
95. Subtitle line height fixed (13 on 12px text clipped the second line).
96. Title 15px/800.
97. Code row is a dashed accent "ticket" with the code shrinking to fit; the code can be selected.
98. Copy chip: outlined pill with an icon, role and label.
99. Share button: diet-accent gradient with on-accent text (white on yellow #F9C440 was hard to read).
100. Share button is a round pill with press scale, haptic, role and label.

### Spending
101. Loading state uses skeleton cards instead of a lone spinner.
102. Error state: icon well, a hint line and a round "Try again" pill with a refresh icon.
103. Empty state: icon well, centred title, round "Order now" pill with on-accent text.
104. Chart header shows the 6-month total (sum of the real monthly totals; hidden at 0).
105. Chart area raised to 118px so the bar, amount and month labels are no longer clipped.
106. Amounts sit above the bars, 10.5px, shrink to fit, so six columns no longer overlap.
107. Bars are wider with rounded tops; past months use the theme track colour.
108. Current month's label and amount are in the accent.
109. Each month column gets an accessibility label.
110. Top items: rank number in a round well (first place filled).
111. Top items: hairline row dividers, bigger name, spend in tabular figures.
112. Stat tiles: icon in an accent well, value 16px/800 (was 12px).
113. Stat tiles flex-grow, so a hidden tile does not leave a gap.
114. Avg-order and Favourite tiles are hidden when the data is missing (no "—" placeholder).
115. Stat tile labels use the theme colour (was #888) and get accessibility labels.

### Help & support grid
116. All three tiles use the same title colour (Support tickets was accent, the other two were plain text).
117. Icons in round accent-soft wells.
118. Titles and descriptions are centred and wrap to 2 lines (they could be clipped in the narrow 3-column row).
119. Tiles use PressScale, with roles and labels on all three (two had none).

### Edit-profile form
120. Form title marked as a header.
121. Avatar preview is bigger (92px) with a soft accent fill, and tapping it picks a photo.
122. Camera badge on the avatar preview, which shows a spinner while uploading.
123. "Remove photo" gets a trash icon, readable red, role and hitSlop.
124. Gallery button: images icon, 48px tall, accent border in both themes (dark mode used the old gold #D4AF7A).
125. Gallery button is dimmed while busy and has accessibility state.
126. OTP and email-code inputs get accessibility labels; the Resend links get bigger touch targets.
127. Bio counter turns red when 10 or fewer characters are left, uses tabular figures and reads "N characters left".
128. Hostel block chips are round pills with a check when picked and on-accent text (black/white was hard-coded).
129. Address suggestions box gets a shadow so it floats clearly over the City field.
130. "Use <city>" chip gets an accessibility label.
131. "Fix the fields" summary is a tinted banner with an alert icon.
132. Footer buttons are 50px round pills, 14px text; Save is wider than Cancel.
133. Save shows an icon (check, or shield when it is a verify step) and reads "Save changes"; colours are on-accent (dark-mode veg had white on light green).
134. Save and Cancel get roles, labels and busy/disabled state.
135. Removed 49 unused styles (old QR, gift-link, logout and modal leftovers) and the unused SymbolIcon import.

## Wallet history (`app/wallet-history.tsx`)
136. Header: back icon changed to chevron, back button has a border, "Refunds & payments" kicker, 20px title.
137. Balance hero: "ZenWe Wallet balance" label, 30px tabular value that shrinks to fit, accessibility label.
138. Hero gets two small pills ("Order credit only", "Refunds land here") that restate the non-transferable rule; also a shadow and 22px radius.
139. "Recent activity" title gets the 4px accent bar and a header role.
140. Rows grouped by day headings: "Today", "Yesterday" or the date (India time).
141. Linked order or booking is shown as an accent-soft pill with an Ionicons chevron (was "label ›" text).
142. The amount column shows "Added" or "Paid" under the amount (colour is not the only signal), with tabular figures and a max width.
143. Notes in italics; row cards have a visible theme hairline border and 18px radius.
144. Empty state centred: icon well, title and message.
145. End of the list: "That's all your wallet activity" between hairlines.
146. Error in the footer is a "Tap to try again" pill (loads the next page, or reloads if there are no more pages).
147. Skeleton heights match the new hero and rows; the Android refresh spinner uses the accent; scroll bar hidden.

## Notifications (`app/notifications.tsx`)
148. Header: chevron back button (40px, border, hitSlop) and 20px title marked as a header.
149. Header band has rounded bottom corners, like Profile.
150. "Mark all read" only shows when something is unread; it is now a "Read all" pill with a check icon.
151. "Clear all" is a "Clear" pill with a trash icon in readable red (was COLORS.red text on an invisible white tint).
152. Subtitle says "N new" or "All caught up", and "Checking…" while loading.
153. Error banner: offline icon, refresh icon, border, role and "tap to try again" label.
154. Loading uses skeleton cards instead of a big spinner.
155. List is grouped into "New" and "Earlier" with accent-bar headings and count pills.
156. Unread cards show a coloured dot and a faint tint instead of a 4px left border, so cards no longer jump sideways when read.
157. Icon well is round and tinted in the alert's colour.
158. Colour per alert kind: red for emergency, amber for warning or surge, green for friends, badges and rewards, accent for the rest (most kinds used the accent before).
159. Title 14px (was 12px, letter-spaced), up to 2 lines; "Notification" shown when a title is missing.
160. Body 13/18, up to 3 lines; when a notification has no body, the empty line is gone.
161. Time turns accent on unread cards, and sits clear of the title.
162. Delete button: grey close icon (a red X on every card read as alarming), 30px target, hitSlop, label includes the title.
163. Each card reads as one item to screen readers ("New. title. body. time").
164. Empty state: bell in an accent well, 17px title, readable 13px text.
165. Guests in the empty state get a "Sign in" button and their own copy.
166. "Load older" is a round pill with a clock icon and busy state; "No older notifications" end marker.
167. Card shadow is the shared surfaceLift (was a heavy fixed black shadow), 1px border.

## Help (`app/help.tsx`)
168. Header: "Quick answers" kicker, 20px title, 40px back button with hitSlop.
169. Short intro line at the top.
170. Section titles get the 4px accent bar, an icon per section and dark ink (were small grey text).
171. Answers open and close with a smooth layout animation (skipped when reduced motion is on).
172. An open question turns accent, and its block gets an accent-soft background.
173. +/− in a round well replaces the up/down chevron (filled when open).
174. Answers are larger (13.5/21), in the main text colour, and selectable.
175. Rows are at least 52px tall; cards have an 18px radius and theme hairlines.
176. The bottom outline button is now a "Still need help?" card with an icon, one line of copy and a filled Support-centre pill with press scale.
177. Questions get an accessibility hint (shows or hides the answer).

## About (`app/about.tsx`)
178. Header: 40px back button with hitSlop, 20px title marked as a header; maxWidth 600 like the other screens.
179. Logo sits in a soft accent halo; wordmark 32px; tagline has a max width.
180. Version pill under the tagline.
181. Section titles get the 4px accent bar and a header role.
182. "Where we deliver" renamed "Campuses we deliver to".
183. Cards get a gentle lift and theme hairlines; icon wells are round.
184. "Email us" is a round pill with press scale.
185. Tapping the email address copies it (copy icon, haptic, confirmation).
186. "Help & support" link is an outlined pill with the help-buoy icon.
187. Version row shows "Version x" plus "Check Google Play for updates", with a Play icon.
188. Each policy gets its own icon and an "Open …" accessibility label.
189. Offer and place rows read as one item each to screen readers.

Total: 189 changes. That is over the 150 target because the count covers five screens; all are visible or accessibility changes, not padding.

## Proposed shared changes (not done; outside my files)
- `components/ProfileSettingsSection.tsx`: section titles there should use the same 4px accent bar and 16px/800 style, so the bottom of Profile matches the top. Its switches should use `d.acc` / `d.onAcc`.
- `components/TabBackButton.tsx`: it should accept a colour prop so it can use `d.dk` on the diet band, matching the chevron back buttons on Help, About and Notifications.
- `constants/theme`: add a shared `onAccent` and `dangerInk` (#B91C1C light / #F87171 dark). Several screens hard-code #EF4444, which is weak on white.
- `modules/others/motion` `SkeletonList`: an optional `radius` prop would let skeletons match the 18–20px cards.

## Not done / risks (for the lead to check visually)
- Coupon notches: positioned at `top: 74`, which assumes a 1-line coupon title. A 2-line title moves the tear line down, so the notches can sit slightly above it. Check with real coupons.
- Notifications "New"/"Earlier": every unread notification goes under "New" for this visit. They are already marked seen on the server, so the next visit shows them under "Earlier"/"Recent" (intended).
- Help `SECTION_ICON` is keyed by the current FAQ titles; a renamed section falls back to a plain help icon.
- `LayoutAnimation` on Android: enabled with `setLayoutAnimationEnabledExperimental` (a no-op on the new architecture).
- The gift section stays hidden behind `WALLET_GIFTS_ENABLED = false` (wallet is non-transferable); I did not touch it.
- Sign-in, phone/email OTP, account deletion and sign-out logic are unchanged (only the visuals around them). The dark-mode toggle is still in `ProfileSettingsSection`, unchanged.
- Nothing run on a device or emulator, per the brief.
