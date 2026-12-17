---
name: sampler-design
description: Visual design system for the shop's UI ("Sampler", cross-stitch on lavender linen with purple thread). Use before writing or changing any UI in apps/web, including components, CSS, tokens, layout, icons, images, animation and interface copy.
---

# Sampler design system

The shop looks like a cross-stitch sampler: purple thread on lavender linen, with products shown in embroidery hoops. Whimsy lives in the details; the layout stays calm. Reference mockups: `docs/design/mockups-round-2.html`, direction D (product page), `docs/design/mockups-round-3.html`, modal C and summary B (checkout), and `docs/design/mockups-round-4.html`, option B (payment status).

Shop name: **Yuno**.

## Principles

1. **One bold thing per screen.** On the product page it's the hoop. Everything around it stays quiet.
2. **Craft, not costume.** The magic comes from the craft: stitches, hoops, linen, thread. No decorative stars, sparkles, wands or crystal balls.
3. **Decoration carries information.** The stitch tally is the stock level, and a running stitch separates sections. Don't add ornaments that mean nothing.
4. **Mobile is the design.** Design at 375 × 667 (iPhone SE); nothing may overflow down to 320px wide. On the product page, the Pay button is visible without scrolling.
5. **Not covered here? Ask.** New screens get 3 mockups in this style for the user to choose from before they're built, and each choice is recorded in this file. Chosen so far: the product page, the checkout modal, the summary and the payment status screen.

## Tokens

```css
:root {
  /* color */
  --linen: #F0EBF5;       /* page background */
  --linen-hole: #D6CAE5;  /* aida-cloth dots */
  --thread: #5E2A84;      /* primary: headings, buttons, stitches */
  --stitch: #8E66B8;      /* control borders */
  --floss: #B48FD6;       /* decoration only: dividers, inner button stitch */
  --ink: #2E1A3F;         /* body text */
  --ink-muted: #5F5178;   /* supporting text */
  --hoop: #CFA273;
  --hoop-dark: #9E744A;
  --hoop-screw: #8A8F99;
  --photo-bg: #E3D5F1;    /* behind photos while they load */
  --tally-hole: #BFAFD6;
  --error: #A8323A;
  --success: #2F6B3A;

  /* type */
  --font-display: "Pixelify Sans Variable", system-ui, sans-serif;
  --font-body: "Hanken Grotesk Variable", system-ui, sans-serif;

  /* space (4px base) */
  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-7: 32px; --space-8: 48px;

  /* shape and motion */
  --radius-field: 10px;
  --radius-button: 14px;
  --radius-pill: 999px;
  --dur-fast: 150ms;
  --dur-base: 300ms;
  --ease-out: cubic-bezier(.2, .7, .2, 1);
}
```

WCAG contrast on `--linen`, checked: ink 13.4, ink-muted 6.1, thread 8.4, linen on thread 8.4, error 5.6, success 5.5, stitch 3.8, hoop-dark 3.6. `--floss` is 2.3, so it is never used for text or as a control's border.

Page background, the linen weave:

```css
background-color: var(--linen);
background-image: radial-gradient(circle at 3.5px 3.5px, var(--linen-hole) 1.1px, transparent 1.6px);
background-size: 7px 7px;
```

Surfaces raised above the page (modal, backdrop) use plain `--linen`, without the weave.

## Type

| Role | Font | Size / line height | Weight |
| --- | --- | --- | --- |
| Shop name | display | 28 / 1 | 700 |
| Screen or product title | display | 30 / 1.1 | 700 |
| Section heading | display | 18 / 1.2 | 700 |
| Body | body | 16 / 1.55 | 400 |
| Supporting text, field labels | body | 14 / 1.4 | 400 (labels 600) |
| Price | body | 24 / 1.2 | 600 |
| Button | body | 17 / 1 | 600 |

- Pixelify Sans only for headings at 18px or larger: its pixel letters read as cross-stitch but fall apart when small. Never use it for body text, prices, form values or numbers.
- Sentence case everywhere. No all caps, no letter-spaced labels.
- Lines at most 60 characters.
- Self-host with `@fontsource-variable/pixelify-sans` and `@fontsource-variable/hanken-grotesk`. Never load fonts from Google, so the CSP can stay `font-src 'self'`.

## Layout

- One column, side padding `--space-5`. From 720px up, the column centers at a max width of 480px, and the "More from the workshop" list becomes a grid of hoop cards (`repeat(auto-fill, minmax(220px, 1fr))`, page max 1040px).
- The selected product is center-aligned. Lists, forms and summaries are left-aligned.
- Sections are separated by a running stitch: `border-top: 2px dashed var(--floss)`. No shadows and no boxed cards.
- Use flexbox and grid only. Every touch target is at least 44 × 44px.

## Components

**Hoop** (product photo). A circle with an 11px `--hoop` ring and 3px `--hoop-dark` edges inside and out (`box-shadow: 0 0 0 3px var(--hoop-dark), inset 0 0 0 3px var(--hoop-dark)`). At the top sit a clasp (30 × 20, `--hoop-dark`, radius 5) and a screw (10 × 12, `--hoop-screw`, radius 3). Featured product: 236px. Summary back layer: 132px with an 8px ring, a 26 × 17 clasp and a 9 × 10 screw. List rows: 76px with a 6px ring and no clasp. The photo is square with `object-fit: cover` on `--photo-bg`.

**Stock tally.** Ten 16px cells. Each unit in stock is an X stitch: two strokes, 2.6px wide, round caps, in `--thread`. Empty cells are `--tally-hole` dots, and 10 or more units fill every cell. The tally is `aria-hidden`; the exact count always follows as text ("7 left"). With no stock, all cells are empty, the text reads "Sold out", and the Pay button is replaced by that text (no disabled buttons).

**Primary button.** Full width, `--thread` background, `--linen` text, `--radius-button`, 17px padding, with a running stitch inside (`outline: 2px dashed var(--floss); outline-offset: -7px`). One per screen. When pressed it moves down 1px.

**Secondary button.** Transparent, `2px dashed var(--stitch)` border, `--thread` text, same radius.

**Quantity stepper.** A pill with a `2px dashed var(--stitch)` border, round 44px − and + buttons, and the value centered. Minimum 1, maximum the stock.

**Text field.** Label above it (14px, 600, `--ink`). Field on `--linen`, `2px solid var(--stitch)` border, `--radius-field`, 16px text, so iOS doesn't zoom. Focused: `--thread` border plus the focus ring. Invalid: `--error` border, with a message below in 14px `--error` that says what to fix.

**Focus ring** (every interactive element): `box-shadow: 0 0 0 3px var(--linen), 0 0 0 6px var(--thread)`. Never remove focus styles.

**Icons.** No icon library. The few icons are inline SVG strokes 2–2.6px wide with round caps, like thread: a stitched check for success, a stitched X for failure, − and +. VISA and Mastercard logos are the only exception, shown inside the card number field.

## Checkout

Modal C ("Woven labels") and summary B ("Hanging tag") from round 3.

**Scrim.** Behind the modal and the summary, the page is covered by `--ink` at 55% (`rgb(46 26 63 / .55)`). No blur.

**Sheet.** The modal is a native `<dialog>`: plain `--linen`, square corners (it's a piece of cloth), full width and height from 62px below the top on phones. From 720px it centers at 480px wide. It slides up on open. Inside, the form scrolls; the footer stays pinned, with a running stitch above it and the one primary button.

**Step labels.** Two woven labels sewn on the sheet's top edge, in a `<nav aria-label="Checkout steps">`: "1 Card" and "2 Delivery". 40px tall, body 14/600, square bottom, 6px top corners, and a 10px X stitch at each end, as if sewn on.

| State | Background | Text and X stitches | Element |
| --- | --- | --- | --- |
| Current | `--thread` | `--linen` text, `--floss` X | text with `aria-current="step"` |
| Done | `--linen` with a 2px `--stitch` edge (no bottom) | `--thread` text, `--stitch` X | `<button>`: it is the way back to that step. Its name starts with its text: "1 Card: back to card details" |
| Not reached | `--linen` with a 2px `--tally-hole` edge | `--ink-muted` text, `--tally-hole` X | text |

The close button is a 44px `--linen` circle with a stitched X, on the scrim above the sheet's top-right corner, named "Close checkout".

**Hem.** The first row inside the sheet, between two running stitches, 8px below the top edge: product name (16/600), quantity ("1 unit", 14 `--ink-muted`) and amount (14/600), on one line.

**Step heading.** Section heading style (display 18) under the hem: "Card details" or "Delivery details", with ", step 1 of 2" visually hidden.

**Fields.** Text fields as above, 16px apart. Short pairs (expiry and CVC, city and department) share a row: two equal columns, 12px gap. The department select is a text field with `appearance: none` and a stitched chevron (2.4px, `--thread`) on the right. Messages sit under their own field, even in a pair.

**Brand logos.** VISA and Mastercard, inline SVG, 44 × 16 inside the right end of the card number field; nothing else ever uses brand colors.

**Saved card.** A 4px solid `--thread` line on the left (a stitch, not a box), with the logo and "VISA ending in 4242" (600), then "Checked by the payments provider. Only the last four digits are kept." (14, `--ink-muted`). "Use a different card" is a secondary button under it.

**Summary backdrop.** Two layers.
- Back layer, on the linen weave: "Back to delivery" (text button with a stitched chevron) and "Close checkout" on one row, then the product in a 132px hoop.
- Front layer: plain `--linen`, 22px top corners, slides up over the back layer. Its content scrolls; "Pay $ 175.000" stays pinned at the bottom with a running stitch above it.

**Price tag.** The front layer's bold thing: a 262px tag, centered, rising 22px above the layer's edge. `--linen`, 2px solid `--thread` border, 14px corners, a 12px punched hole (2px `--thread` ring) at the top, and a 2px `--thread` thread from the hole up to the bottom of the hoop. Inside, the amounts:
- One row per amount (product with quantity, base fee, delivery fee): label left, amount right, joined by a running-stitch leader (`2px dashed var(--floss)`).
- The total under a 2px dashed `--thread` rule: "Total" (600) and the amount in the price style (24/600).
- Amounts use `font-variant-numeric: tabular-nums`.

**Facts.** Under the tag, a two-column list (96px labels in 14 `--ink-muted`, values 14/600): "Paying with" with the logo and "VISA ending in 4242", and "Delivering to" with name and address.

**Checkboxes.** A 24px box, 2px `--stitch` border, 6px corners, on `--linen`; ticked, it holds a `--thread` X stitch. The whole row is the label (44px tall at least); the document's name inside it is a link (`--thread`, 600, underlined) that opens in a new tab. Invalid: `--error` border and the message under the boxes.

**Pay with a box unticked.** Shows "Accept both documents to pay." and moves focus to the first unticked box, which scrolls it into view: on an iPhone SE the boxes sit below the fold.

## Payment status

Option B ("Receipt tag") from round 4: after Pay, the summary's price tag becomes the receipt.

**Layout.** On the linen weave, no scrim and no Close button. The product in a 104px hoop at the top, centered, with its thread running down to the tag. Under the tag, the state in body text. The buttons are pinned at the bottom with a running stitch above them. Nothing scrolls sideways from 320px.

**Receipt tag.** The price tag at 286px wide, hanging 38px below the hoop on a 2px `--thread` thread, same hole, border and corners as the summary's tag. Inside, from the top:
- The state, display 22/1.15 in `--thread` (the one place the display face sits below 30 on this screen; still above the 18px floor): "Paying…", "Paid", "Not paid" or "Still processing".
- "Order" (14, `--ink-muted`) and the order number.
- Paid or open: the amounts, as on the summary tag, with the two fees on one "Fees" row. Failed: only "No money was taken." (14).

**Open and shut.** While the payment is open (paying, still processing) the tag's border is a running stitch (`2px dashed var(--thread)`). Once it settles the border is solid: the tag is sewn shut.

**Hem progress.** While open, a row of 30 stitches along the bottom of the tag (12px tall, 8.2px apart): one stitch per status check, so a full row is 60 seconds. A done stitch is a 5px `--thread` dash (2.2px, round caps); one still to come is a 1.8px `--tally-hole` dot. "Check again" starts a new row.

**Result mark.** A 30px stitched mark in the tag's top-right corner, 12px in: a check in `--success` when paid, an X in `--error` when not. Strokes 2.6px with round caps, drawn once: each stroke goes from `stroke-dashoffset: 1` to 0 (`pathLength="1"`) over 420ms with `--ease-out`; the X's second stroke starts 180ms later. With reduced motion it's already drawn.

**Order number.** `YUNO-` plus 8 characters, in the body face at 600 with `tabular-nums`, `--ink`. Never in the display face: it's a number to read out.

**State text and focus.** Under the tag, 14px below, in a polite live region (`role="status"`). A visually hidden `<h2>` names the state and takes focus when it appears (`tabindex="-1"`); the visible text starts with the state in bold.

| State | Tag | Text under the tag | Buttons |
| --- | --- | --- | --- |
| Paying | open, hem filling | "Paying with VISA ending in 4242." / "This takes a few seconds. Keep this page open." (14, `--ink-muted`) | none, and Esc does nothing |
| Approved | shut, "Paid", check | "**Payment approved.** We're preparing your order for" name and address | "Back to the shop" |
| Declined or voided | shut, "Not paid", X | "**Card declined.** The card ending in 4242 was declined. Try another card, or come back to the shop." | "Try another card", then "Back to the shop" (secondary) |
| Error | shut, "Not paid", X | "**Payment not processed.** We couldn't process this payment. Try another card, or come back to the shop." | same as declined |
| Still processing | open, hem full | "**Still processing.** The payments provider hasn't confirmed this payment yet. Keep your order number in case you need to ask about it." | "Check again", then "Back to the shop" (secondary) |

**Button pairs.** Stacked, 12px apart, the primary first. A pair is always a way forward and the way out.

## Images

- Photos come from the user. Crop them square with the subject centered and about 12% margin, because the hoop shows a circle.
- Build-time AVIF and WebP via `vite-imagetools`: 236 and 472px for the featured hoop, 76 and 152px for list rows.
- Always set `width` and `height`, plus `decoding="async"`. The first product gets `fetchpriority="high"`; every other image gets `loading="lazy"`.

## Motion

- At most one motion on load per screen. Product page: the tally stitches itself in, 300ms per X, staggered 110ms, starting at 400ms.
- Motion that answers an action is welcome: the modal and backdrop slide up from the bottom (`--dur-base`, `--ease-out`), and the status screen draws its stitched check or X once.
- No hover-only effects, no parallax, no looping animations.
- `prefers-reduced-motion: reduce` turns all animation off. Final states are the default styles, so animations run *from* the hidden state.

## Voice

Plain and warm, with a small wink. The wink goes in product copy and taglines, never in errors or payment text.

- Buttons say what happens: "Pay with credit card", "Pay $ 102.000", "Back to the shop". An action keeps its name through the whole flow.
- Errors say what happened and how to fix it: "This card number is missing a digit." No jokes and no blame.
- Money in COP, no decimals: `new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })`.
- Avoid "successfully", "please", exclamation marks, "simply" and "just".

## Don't

- Gradients, glows, drop shadows, blur or glass effects.
- Colors outside the tokens, pure black or pure white.
- `--floss` for text or for a control's border.
- Pixelify Sans below 18px.
- Color as the only signal: errors and states always have text too.
