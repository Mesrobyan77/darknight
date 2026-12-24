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

## Shape and depth
Actions are pills, fields 10px, cards and photos 16px. One elevation per element. No side stripes, gradients or glass.

## Motion
One authored moment: the shirt settles onto the paper on load, and the paper changes colour with the drawing. Everything else is a short hover or press. `prefers-reduced-motion` turns it off.

## Assets
- `web/public/cutouts/`: garments cut out of the studio photographs (`tools/cutouts.mts`).
- `web/public/masks/`: garment outlines that clip prints in the studio (`tools/masks.mts`).
- Garment photographs show clothing only, never people.

## Checks
Look at 1440, 768 and 390, in both themes. Controls are at least 44px on touch screens.
