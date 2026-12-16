---
name: sampler-design
description: Visual design system for the shop's UI ("Sampler", cross-stitch on lavender linen with purple thread). Use before writing or changing any UI in apps/web, including components, CSS, tokens, layout, icons, images, animation and interface copy.
---

# Sampler design system

The shop looks like a cross-stitch sampler: purple thread on lavender linen, with products shown in embroidery hoops. Whimsy lives in the details; the layout stays calm. Reference mockup: `docs/design/mockups-round-2.html`, direction D.

Working shop name: **Hexcraft** (placeholder until the user names the shop).

## Principles

1. **One bold thing per screen.** On the product page it's the hoop. Everything around it stays quiet.
2. **Craft, not costume.** The magic comes from the craft: stitches, hoops, linen, thread. No decorative stars, sparkles, wands or crystal balls.
3. **Decoration carries information.** The stitch tally is the stock level, and a running stitch separates sections. Don't add ornaments that mean nothing.
4. **Mobile is the design.** Design at 375 × 667 (iPhone SE); nothing may overflow down to 320px wide. On the product page, the Pay button is visible without scrolling.
5. **Not covered here? Ask.** New screens (card and delivery modal, summary backdrop, final status) get 3 mockups in this style for the user to choose from before they're built. Record each choice in this file.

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

**Hoop** (product photo). A circle with an 11px `--hoop` ring and 3px `--hoop-dark` edges inside and out (`box-shadow: 0 0 0 3px var(--hoop-dark), inset 0 0 0 3px var(--hoop-dark)`). At the top sit a clasp (30 × 20, `--hoop-dark`, radius 5) and a screw (10 × 12, `--hoop-screw`, radius 3). Featured product: 236px. List rows: 76px with a 6px ring and no clasp. The photo is square with `object-fit: cover` on `--photo-bg`.

**Stock tally.** Ten 16px cells. Each unit in stock is an X stitch: two strokes, 2.6px wide, round caps, in `--thread`. Empty cells are `--tally-hole` dots, and 10 or more units fill every cell. The tally is `aria-hidden`; the exact count always follows as text ("7 left"). With no stock, all cells are empty, the text reads "Sold out", and the Pay button is replaced by that text (no disabled buttons).

**Primary button.** Full width, `--thread` background, `--linen` text, `--radius-button`, 17px padding, with a running stitch inside (`outline: 2px dashed var(--floss); outline-offset: -7px`). One per screen. When pressed it moves down 1px.

**Secondary button.** Transparent, `2px dashed var(--stitch)` border, `--thread` text, same radius.

**Quantity stepper.** A pill with a `2px dashed var(--stitch)` border, round 44px − and + buttons, and the value centered. Minimum 1, maximum the stock.

**Text field.** Label above it (14px, 600, `--ink`). Field on `--linen`, `2px solid var(--stitch)` border, `--radius-field`, 16px text, so iOS doesn't zoom. Focused: `--thread` border plus the focus ring. Invalid: `--error` border, with a message below in 14px `--error` that says what to fix.

**Focus ring** (every interactive element): `box-shadow: 0 0 0 3px var(--linen), 0 0 0 6px var(--thread)`. Never remove focus styles.

**Icons.** No icon library. The few icons are inline SVG strokes 2–2.6px wide with round caps, like thread: a stitched check for success, a stitched X for failure, − and +. VISA and Mastercard logos are the only exception, shown inside the card number field.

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
