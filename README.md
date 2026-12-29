# HAGNEM

**Taking over the project? Start with [AGENTS.md](AGENTS.md)**: current state, rules and open work.

Armenian custom-print clothing shop: design studio, orders, admin panel and print production.

Everything here is real: the design you build in the browser is stored as structured,
vector-aware JSON, priced by the server, frozen when you order it, and rebuilt into
300 DPI production files that a print shop can actually use.

---

## Running it

Three processes: MongoDB, the API, the web app.

```bash
npm install
npm run db        # development MongoDB on :27017, persistent in server/.mongo-data
npm run seed      # products, variants, garment mockups, fonts, settings, users
npm run dev       # db + API (:4000) + web (:5174), all together
```

| Service | Address |
| --- | --- |
| Storefront | http://localhost:5174 |
| API | http://localhost:4000 |
| MongoDB | mongodb://127.0.0.1:27017 |

Seeded accounts, for a local database only:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@darknight.am` | `Darknight2026!` |
| Manager | `manager@darknight.am` | `Darknight2026!` |
| Customer | `customer@darknight.am` | `Darknight2026!` |

### Verifying it works

```bash
npm run e2e
```

Drives the running API exactly as a browser does — register, upload PNG and SVG, save an
Armenian design, price it, order it, then sign in as admin and download the generated
production files. It asserts on the real bytes: that the PNG is a PNG at the right pixel
dimensions, that the SVG keeps its layers and millimetre sizing, that the PDF is a real
PDF. 66 checks.

---

## Architecture

```
server/          Express + TypeScript + Mongoose        (:4000)
  src/models/      database collections
  src/modules/     auth products designs cart orders payments exports admin …
  src/exports/     reconstruction engine and format adapters
  src/services/    pricing, inventory, design validation
  src/jobs/        background export worker

web/             Vite + React 18 + TypeScript           (:5174)
  src/styles/      design tokens, then Tailwind, then brand CSS
  src/components/  layout, product, customizer, admin, ui
  src/pages/       storefront, studio, account, admin

tools/           screenshot and end-to-end verification (TypeScript)
```

Everything is TypeScript under `strict`. `npm run typecheck` covers both workspaces.

### Styling

Two layers that share one set of tokens:

- **Hand-written component CSS** carries the brand — the editorial grids, the hero, the
  studio chrome. This is what keeps it from looking like a default framework build.
- **Tailwind v4** supplies utilities for one-off spacing and layout decisions.

`src/styles/app.css` bridges them: `@theme inline` maps `--surface`, `--text` and the rest
onto Tailwind's scale, so `bg-surface` and the hand-written `.panel` resolve to the same
custom property and both follow the theme switch with no duplicated dark-mode rules.
Component CSS is imported into `@layer components`, so a utility can always override it.

---

## Catalogue imagery

Three kinds of image, and the product record says which it is (`mediaStyle`) so the page can
frame it correctly rather than guessing.

| `mediaStyle` | What it is | How it is shown |
| --- | --- | --- |
| `MOCKUP` | Generated flat garment, one per colourway | Contained on the lit dark stage |
| `LIFESTYLE` | Photograph carrying its own background | Fills the frame |
| `STUDIO` | Garment cut out onto one flat brand ground | Light panel behind it, matching exactly |

**Photography** (`npm run photos`) is not fetched at seed time. A live search returns
different results every run and a fair share of them are wrong — a pink hoodie for "black
hoodie". So `harvest` runs the searches and builds labelled contact sheets, the usable ids
are recorded in `server/src/seed/photos.ts`, and `sync` downloads exactly those into
`server/assets/catalogue/`. Seeding then reads from disk: offline, and identical every time.
Photographer credits travel with the photographs and are shown on the product page.

```bash
npm run photos harvest        # contact sheets -> .pexels-cache/
npm run photos sync           # download the curated ids
```

**Contact sheets of garments** (`npm run sheet`) are cut into one file per garment. It finds
the real gutters rather than assuming an even division, trims each cell to the garment, and
repaints the studio background to one flat colour so the page can put the same colour behind
it. That colour is recorded in `sheet.json` and read by the seed, so the two cannot drift.

```bash
npm run sheet <sheet.jpg> --cols 13 --rows 5
```

The outerwear line comes from such a sheet. Its `customization` is off: the print areas in
this codebase are calibrated against the generated flat mockups, and nothing has been
measured against those photographs. Offering the studio there would place artwork at a
position nobody has verified.

---

## The design model

A design is **never** stored as a flattened image. The structured JSON is the source of
truth, and the preview is disposable.

```
Design JSON  ──►  Reconstruction engine  ──►  Vector scene  ──►  PNG · SVG · PDF
```

- Geometry lives in **production pixels at 300 DPI**. The editor renders a scaled view and
  converts on the way in and out, so nothing on screen is the authoritative number.
- Upload an SVG and it stays vector: sanitized markup is stored and re-nested into the
  export, never rasterized.
- Text stays text. At export it becomes true outlines using the exact font file the browser
  rendered with — the same `.ttf` is served to the page and read by the export engine, so
  the glyphs that print are the glyphs you saw.
- Armenian, English and mixed strings all round-trip unchanged.

### Files for the print shop

An order's design is cut into the **parts of the garment that carry art**: front, back, left and
right sleeve (the wearer's left and right), and the sides when the product says they are printed
apart. Each part is one file of its real size. `Admin → Orders → an order → Տպագրության կենտրոն`
shows them, checks them and makes the ZIP.

| File | Pixels and size |
|---|---|
| PNG, TIFF | `round(mm / 25.4 × 300)` pixels, 300 PPI written in the file, sRGB profile, see-through ground |
| PDF 1.4 | A page of exactly the art's size. Shapes and text stay vector, pictures stay pictures |
| SVG | Only when the part holds vector art |

There is no `.ai` file: only Adobe can write a real one. Illustrator opens the PDF and the SVG.

- **The file's 300 PPI is not the picture's.** The check counts the customer's own pixels per inch
  at the printed size and says so on every page. An enlarged copy (`2×`, `4×`) is resampled, adds no
  detail and never raises that number.
- **Ready** means every check passed *and* the garment's measurements were confirmed by a person, or a
  person approved this item. Otherwise the ZIP is named `REVIEW-REQUIRED`.
- Measurements belong to a product: `Admin → Products → a product → Տպագրության չափեր`, by size, in
  millimetres or centimetres, with CSV and JSON in and out. An order keeps the ones it was made with.
- The ZIP is built in the background and kept for an hour; its record, checksums and version stay.

---

## What the server refuses to trust

- **Price.** Recomputed from the database on every cart read and again at checkout. The
  frontend quote is for display only.
- **Stock.** Reserved with a conditional update, so two simultaneous checkouts cannot both
  claim the last unit. Reserved on order, released on cancel, deducted on delivery.
- **Design validity.** Print-area bounds, image resolution against physical print size,
  asset existence and font availability are all re-checked server-side before an item may
  enter the cart or an order.
- **Uploads.** The declared MIME type is ignored; format comes from decoding the bytes. SVG
  is sanitized before it is stored or returned.
- **Authorization.** Every `/api/admin` route checks authentication, role and the specific
  permission. Route guards in React are UX only.

---

## Configuration

For local work copy `.env.example` to `server/.env`; the live settings are in the Render dashboard. Nothing operational is hardcoded in components:
delivery pricing, print surcharges, quantity tiers and payment toggles all live in the
`settings` collection and are editable from the admin.

Payment providers without credentials report themselves as unavailable and refuse the
charge. They never simulate a successful payment.

---

## Notes

- `npm run db` runs a real `mongod` with a persistent data directory. Point `MONGODB_URI`
  at a managed MongoDB for production; the server refuses to start there without one.
- Storage is an abstraction with a local-disk driver for development and Cloudinary on the live
  site (`STORAGE_DRIVER=cloudinary`). An S3-compatible driver exists too (`s3`, plus `@aws-sdk/client-s3`).
- Customer artwork is private and served through an ownership-checked route.
