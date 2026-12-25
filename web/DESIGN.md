# DARKNIGHT.AM: design system

Custom-print clothing store for Armenia. Mode: **Persuade** on the storefront, **Operate** in the studio and admin.
Source of truth: `web/src/styles/tokens.css`. Components never hard-code colour, radius, motion or z-index.

## Idea
A photo studio with rolls of coloured backdrop paper. Pages are white; colour arrives as a full sheet with a cut-out garment standing on it. On the home page the visitor types a word, picks a drawing and sees both on the shirt before anything else happens.

## Colour
| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` / `--bg-deep` | #ffffff / #eef4f1 | #0c1f1b / #081714 | page / alternate band |
| `--text`, `--text-secondary`, `--text-muted` | #10302a, #42605a, #5c746d | #eef6f2, #b4cbc2, #8faba0 | text |
| `--action-bg` / `--action-fg` | #0d4a3c / #fff | #ffb877 / #10302a | main action |
| `--paper-*` | apricot, sky, pistachio, rose, butter | same | sheets, set with `data-paper` |

- Text on a sheet is always `--brand-ink`, in both themes. `data-paper` rebinds the tokens inside it.
- `--ok`, `--warn`, `--danger` are for feedback only.
- Garment colour comes from product data and artwork colour from the design, so switching theme cannot change a print.

## Type
Google Sans (Armenian and Latin subsets, self-hosted, OFL), falling back to Noto Sans Armenian. Weights 400 to 700. Sentence case everywhere; stored capitals are softened by `calm()` in `lib/i18n.ts`. No small label above headings. It is an interface face only: it is not offered in the studio.

| Role | Token | Weight | Line height |
|---|---|---|---|
| Hero | `--step-6` | 700 | 1.08 |
| Page title | `--step-5` | 700 | 1.18 |
| Section title | `--step-4` | 700 | 1.15 |
| Lead, card title | `--step-1` | 400 / 600 | 1.45 / 1.3 |
| Body, buttons | `--step-0` | 400 / 600 | 1.5 |
| Notes | `--step--1` | 400 | 1.4 |

One hero size per page. A section title is never as loud as the hero.

## Space and grid
Sections breathe by `--section-y` (48 to 80px); a heading sits closer to its own content than to the section above. Content is 1360px at most. Product grid: 2 columns on a phone, 3 on a laptop, 4 from 1280px, always even.

## States
| | Rest | Hover | Press | Selected | Disabled |
|---|---|---|---|---|---|
| Main button | `--action-bg` | `--action-bg-hover` | scale 0.98 | | 45% opacity |
| Quiet button, tab | `--surface-inset` | `--line` | scale 0.98 | `--action-bg` | 45% opacity |
| Field | `--line-strong` edge | | | `--action-bg` edge | |

## Do and don't
- Do let the photograph be the card: no box, border or shadow around a product.
- Do keep one main action per screen.
- Don't use apricot for text on white, or a paper colour for a control.
- Don't borrow another brand's colours, type or pictures.

## Shape and depth
Actions are pills, fields 10px, cards and photos 16px. One elevation per element. No side stripes, gradients or glass.

## Motion
The garment is what moves, never the interface around it. On the home page the shirt is cloth (WebGL): it gives under the finger, a new design is pressed onto it from the collar down, and the next sheet of paper opens from the drawing that was chosen. Ready designs swing on a rail, garment cards turn to show the back, a shop photograph travels into its product page, a bought garment flies into the bag, the garment in the studio turns over between front and back, and an order throws scraps of paper once. Everything else is a short hover or press. `prefers-reduced-motion` turns all of it off, and slow devices get the plain picture.

## Assets
- `web/public/cutouts/`: garments cut out of the studio photographs (`tools/cutouts.mts`).
- `web/public/masks/`: garment outlines that clip prints in the studio (`tools/masks.mts`).
- Garment photographs show clothing only, never people.

## Checks
Look at 1440, 768 and 390, in both themes. Controls are at least 44px on touch screens.
