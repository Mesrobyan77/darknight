# HAGNEM: design system

Custom-print clothing store for Armenia. Mode: **Persuade** on the storefront, **Operate** in the studio and admin.
Source of truth: `web/src/styles/tokens.css`. Components never hard-code colour, radius, motion or z-index.
The direction comes from three pictures the owner chose on 27 December 2026: a black streetwear shop with a lime marker (the site), a phone shop with a bottom bar and picture categories (the phone), a white dashboard with a grey rail (the admin). Layout ideas were taken from them, not names, slogans or pictures.

## Idea
Posters pasted on a night wall. The hero is a photographed shutter at night, a torn poster and a grey shirt in front of it that wears what the visitor types. Light and dark sections meet on a torn paper edge. One colour, lime, does the shouting.

## Colour
| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` / `--bg-deep` | #f3f3ef / #e7e7e1 | #121310 / #0a0b09 | page / studio ground |
| `--text`, `--text-secondary`, `--text-muted` | #0e0f0c, #45473f, #62645a | #f6f6f1, #c3c5bb, #9a9d91 | text |
| `--action-bg` / `--action-fg` | #0e0f0c / #fff | #d6f531 / #0e0f0c | main action |
| `--brand-lime` | #d6f531 | same | labels, tape, marker, action on black |
| `--poster-*` | lime, concrete, violet, orange, paper | same | hero posters and stickers only |
| `--chart` | #0e0f0c | #d6f531 | charts |

- Lime is a fill that carries near-black text. It is never text, a thin line or a chart on a light ground.
- `data-ground="ink"` makes any block a piece of the black wall and rebinds text, line and action inside it; the header, footer, phone menu and phone bar are always black, in both themes. Light or dark and the language are chosen in the header from two dropdowns (dark until the visitor chooses), and in the phone menu.
- `data-poster` makes a block a poster: ink text whatever the theme.
- `--ok`, `--warn`, `--danger` are for feedback only.
- Garment colour comes from product data and artwork colour from the design, so switching theme cannot change a print.

## Type
Titles: Noto Sans Armenian Black, for Armenian and Latin alike, because Anton and most display faces have no Armenian letters. Everything else: Google Sans, 400 to 700.

- Capitals belong to the hero, section titles and the shop's title only: `.loud` or `.sf-h2`, with the text passed through `loud()` from `lib/i18n.ts`. A browser turns «և» into «ԵՒ»; Armenian writes «ԵՎ».
- Buttons, prices, labels and cards are in sentence case. Stored capitals are softened by `calm()`.

| Role | Size | Face |
|---|---|---|
| Hero | clamp to 4.5rem, turned 2.5 degrees | Black, capitals |
| Shop title, closing | `--step-5` | Black, capitals |
| Section title | `--step-4`, one marker stroke under it | Black, capitals |
| Page title | `--step-4` to `--step-5` | Black |
| Lead, card title | `--step-1` | 400 / 700 |
| Body, buttons | `--step-0` | 400 / 700 |

## Space and grid
Sections breathe by `--section-y`; two light sections in a row share it. Content is 1360px at most. Shop: 2 columns on a phone, 3 on a laptop, 4 from 1280px.

## Shape and depth
Buttons, fields and photographs 6px, cards 10px (admin 8 and 14). Torn shapes are `--torn`, `--torn-label` and `/torn.svg`. One elevation per element. No glass; the only gradients are the light behind a garment and the shade that keeps the Story title readable on its photograph.

## Phone
`BottomNav` has Home, Shop, Create, Bag, Account. It is not in the studio, checkout or admin, and hides while a field is being typed in. Anything that sticks to the bottom adds `--bottom-nav`. Kinds of clothes are pictures to tap, garments slide sideways.

## Admin
White desk, grey rail in four groups, the number of waiting orders on the rail. The first page: four figures that lead to the page where they are dealt with, this month's money beside its line, latest orders, what sells. Last month stands beside this one as a sum, not a percentage: a month that has just begun would always look like a fall. Never a figure that is not in the data.

## States
| | Rest | Hover | Press | Selected | Disabled |
|---|---|---|---|---|---|
| Main button | `--action-bg` | `--action-bg-hover` | scale 0.98 | | 42% opacity |
| Bar under a garment | `--action-bg` | lime | | | |
| Tab, chip | `--surface` | `--line` | scale 0.98 | `--action-bg` | |
| Field | `--line-strong` edge | | | `--action-bg` edge | |

## Do and don't
- Do keep one main action per screen.
- Do let labels say only what the product or the content says; there are no ratings, hearts, countdowns or promises.
- Don't turn body text, prices or controls: only titles, labels and posters lean.
- Don't borrow another brand's name, slogan, marks or pictures.

## Motion
The garment is what moves. On the home page the shirt is cloth (WebGL): it gives under the finger and a new design is pressed onto it from the collar down, while a new poster is pasted over the last. Ready designs swing on a rail, garments turn to show the back, a shop photograph travels into its product page, a bought garment flies into the bag, and an order throws scraps of poster once. Everything else is a short hover or press. `prefers-reduced-motion` turns all of it off, and slow devices get the plain picture.

## Assets
- `web/public/photos/`: the owner's generated pictures for the site itself (grounds, kinds of clothes, occasions, story), webp, the largest about 250 KB. They set a mood; never caption one as a real order.
- `web/src/lib/drawings.ts`: four drawings traced from the owner's pictures.
- `web/public/cutouts/`: garments cut out of the studio photographs (`tools/cutouts.mts`, `tools/garments.mts`).
- `web/public/masks/`: garment outlines that clip prints in the studio (`tools/masks.mts`).
- Garment photographs show clothing only, never people.

## Checks
Look at 1440, 768 and 390, in both themes and both languages. Controls are at least 44px on touch screens.
