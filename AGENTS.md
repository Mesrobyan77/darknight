# Start here: HAGNEM

For any person or AI agent taking over this project. Read this file first; it says what is true now.
Last checked: 2 January 2027. When something here stops being true, change it in the same commit.

## What it is

A live online shop in Armenia that prints the customer's own picture or words on clothes.
The customer picks a garment, designs it in a browser studio, sees the full price and orders with
cash on delivery. The owner runs everything from an admin panel and downloads a ZIP of print files.

The shop was called DARKNIGHT.AM until 26 December 2026; the owner does not want that name shown. It stays only where
changing it would break things: the repository, the Render service and its address, the database name, the sign-in token issuer,
the test accounts, and orders numbered `DN-` (new ones are `HG-`). `hagnem.am` is **not** bought: do not print it as an address.

- Live site: https://darknight-mv7h.onrender.com
- Hosting: Render (one service runs the API and serves the built site), MongoDB Atlas, Cloudinary. All on free plans.
- **A push to `main` deploys to the live shop automatically.** Orders there are real.
- This repository is **public**.

## Which document to trust

| File | Use |
|---|---|
| `AGENTS.md` | Current state, rules, open work |
| `PRODUCT.md` | Who it is for, facts that may be claimed, constraints |
| `web/DESIGN.md` | Colours, type, spacing, motion |
| `README.md` | How the design model, exports, prices and stock work |
| `BUILD.md` | **History only.** The first brief; its look and many demands were replaced. Do not implement from it |
| `personas/`, `outputs/` | Synthetic customer research (AI personas, not real people); `outputs/2026-12-27/nkarneri-prompter.md` is a list of picture prompts for the owner |

## Rules from the owner

1. Speak **Armenian** to the owner. The site is Armenian first, English second; every text needs both.
2. The customers are ordinary people on phones. Words like DPI, vector or export never reach them.
3. Photographs show clothing only, never people.
4. Everything stays free to run: no paid services, no heavy video or 3D files.
5. Never invent facts: phone numbers, sizes, stock, reviews, guarantees, delivery promises.
6. What the owner may want to change (texts, prices, sections, menus, products) belongs in the admin, not in code.
7. No browser `alert`/`confirm`: use `store/toast` and `confirmDialog`.
8. What the customer sees in the studio must be exactly what the print file contains.

## Do not

- Do not run `npm run seed` against the live database: it wipes the collections.
- Do not load or edit a `.env` in the repository root on the owner's computer: it holds settings of an unrelated business. Pass settings explicitly, as below.
- Do not commit secrets, customer data or anything from `.env`. Live settings exist only in the Render dashboard.
- Do not test on the live site by placing orders or uploading files. Test locally.

## Run it locally

```bash
npm install
npm run db      # its own terminal: MongoDB on 127.0.0.1:27017, data in server/.mongo-data
```

```bash
export MONGODB_URI=mongodb://127.0.0.1:27017 STORAGE_DRIVER=local TELEGRAM_BOT_TOKEN= TELEGRAM_CHAT_ID=
npm run seed            # local database only, first time
npm run dev:server      # API on :4000
npm run dev:web         # site on :5174 (another terminal)
```

Local sign-ins are in `README.md`. The server refuses that public password as `ADMIN_PASSWORD` on a live shop.

## Check before every push

```bash
npm run typecheck
npm run build
npm run test:e2e        # browser tests; E2E_URL=http://localhost:4000 tests the built site
npm run e2e             # the whole order pipeline against the API, 67 checks
```

- `e2e/functions.spec.ts` walks one customer and the admin from registration to a delivered order. `e2e/clicks.spec.ts` presses the buttons and follows the links on every page, as a visitor, a signed-in customer and an admin (of identical buttons on cards and rows only some are pressed); it refuses all changes, takes about 8 minutes and is best run alone: `npx playwright test clicks --project=desktop --workers=4`. `CLICKS_LOG=1` prints each press.
- `e2e/testers.spec.ts` guards what the AI testers of January 2027 stumbled over.
- On a busy computer tests fail on time limits. Run a failed one again alone before believing it.
- There are no unit tests; `npm test` finds nothing.
- Sign-in is limited to 20 tries per 15 minutes per server process: restart the API if tests get 429.
- Never run `admin-manage` or `admin.spec` beside other tests: they hide products and switch settings for a moment.
- Orders reserve local stock. If a test says "out of stock", raise `inventory.stock` in the local database.
- Look at the result at 1440 and 390 pixels wide. The tests select by English text and `data-testid`, so keep those.

## Where things are

| Subject | Place |
|---|---|
| The shop's name | `web/src/lib/brand.ts`, `server/src/config/brand.ts`, `web/index.html`, `web/public/share-hagnem.jpg`; saved texts were changed once by `renameShop` in `startup.ts` |
| Home page and its moving shirt | `web/src/pages/Home.tsx`, `web/src/components/home/` (`LivingTee` WebGL cloth, `TryOn`, `Rail`) |
| The phone's bottom bar | `web/src/components/layout/BottomNav.tsx`; whatever sticks to the bottom adds `--bottom-nav` |
| Page transitions, flight into the bag | `web/src/lib/motion.ts` |
| Picture carried from home to the studio | `web/src/lib/handoff.ts` |
| Studio | `web/src/pages/Studio.tsx`, `web/src/components/customizer/`, state in `web/src/store/editor.ts` |
| The studio's 3D view (2D / 3D / side by side): shape grown in the browser from the garment's mask, each face wearing that side's picture; no 3D files, the thickness is an estimate | `web/src/components/customizer/Garment3D.tsx`, `e2e/three.spec.ts` |
| Art that runs off the front and carries on at the back | `web/src/lib/wrap.ts`, `WrapNotice.tsx` |
| Drawings and ready designs | `web/src/lib/art.ts`, `web/src/lib/drawings.ts` (ready designs can also be added in the admin). A ready design may hold a picture from `web/public/photos/designs` (the pomegranate branch); it is uploaded as the customer's own when picked |
| Site texts, sections, menus | Admin → Content; defaults in `server/src/modules/content/content.defaults.ts` |
| Collections page: ready designs on chosen garments, by theme; and the washing advice (`/p/washing`) | `web/src/pages/Collections.tsx`, `DesignedGarment.tsx`; edited in Admin → Content (`CollectionsEditor.tsx`), defaults in `content.defaults.ts`. `addNewPages` in `startup.ts` added both once to a menu and pages saved earlier |
| Prices | `server/src/services/pricing.service.ts` (the server decides, the browser only shows) |
| Armenian words for the admin's codes (statuses, stages, payment, permissions) | `web/src/lib/adminLabels.ts`; order statuses in `web/src/components/account/OrderStatus.tsx` |
| What goes where on an ordered garment (admin order and production pages): photograph, artwork, each piece measured from the collar seam and the middle line | `server/src/exports/printSheet.ts`, `web/src/components/admin/PrintSheet.tsx`; the two points per photograph are in `web/src/lib/printPlace.ts` |
| Studio work kept in the browser until it reaches the cart, and work put aside when a ready design is opened over it | `web/src/lib/draft.ts`, `AsideNotice.tsx` |
| A picture's plain background taken away | `server/src/lib/cutout.ts`, `web/src/components/customizer/CutBackground.tsx` |
| Cash marked as received, the courier's paper | `PATCH /api/admin/orders/:id/cash`, `web/src/pages/admin/OrderDetail.tsx`, `web/src/components/admin/CourierSheet.tsx` |
| Finding an order again: by number and phone, or from this device | `POST /api/track/lookup`, `web/src/pages/Track.tsx`, `web/src/lib/myOrders.ts` |
| Print files | `server/src/exports/`: `reconstruct.ts` rebuilds the design, `regions.ts` cuts it into parts of the garment, `regionFiles.ts` writes PNG/TIFF/PDF/SVG of one part, `preflight.ts` checks, `package.ts` makes the ZIP in the background, `gang.ts` lays prints on a film, `documents.ts` writes the PDFs, `fontLoader.ts` turns text into outlines |
| Print centre in the admin, and a product's measurements | `web/src/components/admin/PrintCenter.tsx`, `PrintMeasures.tsx`; `server/src/modules/admin/admin.print.routes.ts` |
| Where the sleeves and seams are on each photograph | `server/assets/regions.json` and `web/src/lib/regions.json`, both made by `tools/regions.mts` |
| Art put on a sleeve in the studio, and on both alike | `web/src/lib/place.ts`, `placeOn` / `onBothSleeves` in `web/src/store/editor.ts` |
| Accountant's Excel table of orders by dates (Yerevan days, built in the browser) | `web/src/components/admin/OrdersReport.tsx`, `web/src/lib/xlsx.ts`, `GET /api/admin/orders/report` |
| Admin API, staff accounts | `server/src/modules/admin/` |
| What the database is asked once for everybody (lists, filters, a product, categories, fonts) | `server/src/lib/catalogMemory.ts`; the texts and settings keep theirs in `settings.service.ts` |
| A picture on its way to the server: iPhone HEIC opened, too large made smaller | `web/src/lib/picture.ts`; there mended or refused by `soundPicture` (`server/src/lib/image.ts`), `e2e/pictures.spec.ts` |
| Files above the 10 MB of the free Cloudinary plan, kept in pieces | `server/src/lib/storage/inParts.ts`, `cloudinaryDriver.ts` |
| Start-up tasks on the live server | `server/src/startup.ts` (owner access, studio photos, new garments, one-time swap of the old site pictures) |
| Garment photographs, print areas | `server/src/seed/bases.ts`, `web/public/cutouts`, `web/public/masks`, made by `tools/*.mts` |
| Pictures of the site itself (hero, kinds, occasions, story, admin sign-in) | `web/public/photos`; the owner can replace those of the cards, occasions and story in Admin → Content |
| Garments added in December 2026 (grey/black/white tee, black/beige/white wide tee, black/cream hoodie) | `NEW_GARMENTS` in `server/src/seed/bases.ts`, photographs cut by `tools/garments.mts` |

## Easy to break

- A picture's id proves nothing: whatever takes an asset id from the browser goes through `assertCanUseAssets` (`modules/uploads/assetAccess.ts`). Guest uploads carry `guestToken`; ones made before that was added open only for those who already have them in a design.
- Answers of the shop are kept in memory and forgotten by any change under `/api/admin`, `/api/orders`, `/api/track` and `/api/payments` (`forgetsCatalog` in `app.ts`). A new road that changes garments, prices or stock must pass through it, and so must a second server process: it would not hear of the change for five minutes.
- Whatever is given to `remembered` must be safe to keep: a shared answer, never one made for a person.
- Looking at the bag writes nothing (`findCart`); a cart is made with the first thing put into it.
- Every stored picture is opened with `openPicture` (`lib/image.ts`), never bare `sharp()`: by default sharp stops at small faults that phone cameras really write.
- An upload is judged by its bytes after it has arrived. Refusing it half way by its name broke the connection, and the customer read about the internet instead of the picture.
- `accept` of a picture field must not name HEIC on an iPhone (`PICTURES` in `lib/picture.ts`): without it Safari hands over a JPG by itself.
- A public file is linked directly and is not split, so it must stay below 10 MB.
- Pictures are decoded one at a time (`lib/inTurn.ts`) and refused above `MAX_PIXELS` (`lib/image.ts`): the free server has 512 MB. Turning a sideways JPEG with `optimiseCoding` on took three times the memory; keep it off.
- Do not make the site keep itself awake. The free plan gives 750 hours a month to **all** the owner's services together; a ping every ten minutes used them up and Render suspended the shop on 30 December 2026. The owner chose: it sleeps when nobody is there and wakes for the next visitor, who may wait up to a minute.
- Request limits count the visitor from `CF-Connecting-IP` on Render (`middleware/rateLimit.ts`). Checked live on 29 December 2026: a made-up value of that header did not start a new count.
- On a live server `closePublicAccounts` (`startup.ts`) switches off `@darknight.am` accounts that still have the README password; an administrator only when another one has its own password.
- Lists of products load their colours with `groupVariantsOf`, never one `groupVariants` per product.
- Checkout empties the cart first and gives it back on failure; a status change claims the order first. Both are single database updates so that the same request sent twice at once cannot make two orders or move stock twice. Keep that order of steps.
- A new photograph of a garment needs its collar height and middle line in `printPlace.ts`; without them the sheet measures from the top of the print area and says so.
- Order numbers run in sequence: never show an order for its number alone. Guest orders are not attached to an account by email, since an address is not proved.
- Whatever slides over a page and the shade behind it share one layer (`--z-sheet`), the shade first in the page. A shade above its own menu makes it look open and swallow every press. `e2e/phone-fit.spec.ts` presses the whole admin menu on narrow screens.
- `addGarments` puts each new garment into the shop once, hidden and at zero stock, with the price of the cheapest similar product. Do not switch them on in code: only the owner knows what is on the shelf. A colour photographed later joins its garment the same way, once, at zero stock (`addGarmentColours`).
- All colours and both sides of a new garment share one print box; `tools/garments.mts` keeps them in one frame. A photograph framed differently breaks the print size.
- Admin → Products → «Թաքցնել հին ապրանքները» (`/products/retire-first`) hides the first products (slugs in `seed/catalog.ts` and `seed/outerwear.ts`) once a new garment is on sale with stock. A category whose products are all hidden leaves the shop by itself. Products are hidden, never deleted: orders and designs rebuild their print files from those photographs.
- The home page draws on the grey tee and opens the studio with `classic-tee` in grey; until that is on sale it draws and opens the white one (`components/home/tee.ts`, the numbers reach `storefront.css` as variables).
- A card of a collection whose garment, colour or design is not on sale disappears, and an empty collection with it: until the new garments are switched on, the Collections page shows only the kinds of clothes. Its designs are ours; do not copy another brand's drawings into it.
- Only a side with something on it is charged (`printedSides` in `store/editor.ts`): the price on a collection card and in the studio must stay the same.
- The header's links show from 1240 pixels up; below that they are behind the menu button, because Armenian words do not fit.
- The footer lists only payment methods `/payments/methods` calls available: a logo for a payment that is refused would be a false promise. The map is Google's free embed of the address in Admin → Content.
- Every page in `App.tsx` is loaded with `page()` (`lib/page.ts`), never bare `lazy()`: a tab open during a deploy asks for files that are gone, and without the one reload the window went empty. `PageGuard` is what is seen when that does not help.
- A home section added later must be in `DEFAULT_CONTENT.sections`: `getContent` slips it into an arrangement saved earlier.
- Lime is never text or a line on a light ground, and text set in capitals goes through `loud()` (`lib/i18n.ts`), or «և» is written wrongly.
- Art cut by the garment's edge (`wrap.ts`) can be shown on the other side three ways: carried on, whole, or mirrored. A piece that covers the garment from seam to seam is never continued from both sides: that put a join down the middle of the back. Images may be mirrored, words may not.
- The outline a garment cuts art to comes from `outline()` in `lib/garments.ts`: kept, retried, and nothing is drawn until it is there. Loading it anywhere else brings back pictures hanging in the air after one lost request.
- `reconstruct.ts` copies Fabric's text layout (line height, baseline, letter spacing). `fontLoader.ts` and `web/src/styles/fonts.css` must name the same font files. `e2e/print-matches.spec.ts` compares screen with print: run it after any change to text, fonts or exports.
- Print files are one per part of the garment and exactly as large as the art on it. Never go back to one page of the whole photograph: sleeves landed in the front file and whatever passed the edge was cut. `LEFT-SLEEVE` is the wearer's left, which is on the right of the front photograph.
- The 300 PPI of a file says nothing about the customer's picture. `preflight.ts` counts the original's own pixels; an enlarged copy must never raise that number, and no text may promise more.
- A garment is not "ready" until a person has confirmed its measurements (`calibrated`) or approved the item. Never set `calibrated` in code, and keep made-up numbers marked `demonstration`.
- No new `.ai` files: a renamed PDF is not one. `illustrator.adapter.ts` stays only so that old records open.
- `inTurn` does not nest: a function that waits for its turn must not call another that does, or both wait for ever.
- A new photograph of a garment needs `tools/regions.mts` run again; without it the whole side is one file and the check says so.
- A print file must never carry a picture as text or let the PDF library read a PNG: one large cut-out took the server past 512 MB and every download answered 502. `pdf.adapter.ts` hands it raw pixels, `png.adapter.ts` lays pictures beside the drawing as files, and `ExportEngine` makes one file at a time.
- In a PDF the cloth and the seams are cut with plain paths (`drawSide` in `pdf.adapter.ts`), never by the library's own `clip-path`: that one lays a mask inside a mask, and the Mac's Preview showed a scrap of the picture. `e2e/print-center.spec.ts` compares the PDF with the PNG (on a Mac only).
- A garment counts as measured only for the sizes whose width and length are filled in (`isMeasured` in `types/production.ts`); the server refuses to confirm empty measurements.
- The production board shows everything still to be made and the last 20 sent (`admin.production.routes.ts`). One list by date let old sent orders push new ones off it. A change of stage says which stage the person was looking at (`from`), and is refused when it has moved meanwhile.
- Memory is bounded in three places; keep all of them: a new upload above `STORED_PIXELS` is printed from a smaller copy (`lib/image.ts`; the sent file is kept), the pictures of one printed side share `SIDE_PIXELS` (`exports/reconstruct.ts`), and `server/package.json` starts Node with `MALLOC_*` settings without which Linux keeps freed memory (peak 620 MB against 360 MB). Test such changes in a Linux container limited to 512 MB: a Mac does not show it.
- Ready ZIPs wait in a temporary folder named after the server's port, and a server empties its own at the start: with one shared folder a second server on the same computer deleted the package the first was making.
- `place.onPhoto` in a ZIP's `quality-report.json` says where each print lies on the garment's photograph. The shirt can be put together again from the print files alone and compared with what the customer saw; keep it when the format changes.
- In the 3D view nothing is cut by transparency (`Garment3D.tsx`): the outermost points of the mesh are moved onto the garment's outline, and front and back are made from the same outline in the same frame, so along the seam they share every point. Cutting the texture, or an `alphaMap`, left holes along the seam or steps on the edge.
- The studio's undo history keeps pieces whole (`kept` in `store/editor.ts`); only what is sent to the server goes through `serializeObject`, which drops the picture's address. With that in the history, a picture brought back by undo was printed but no longer drawn. `e2e/three.spec.ts` guards it.
- The order sheet says the size of the print **files** (`filesOf` in `preflight.ts`), the same numbers as the print centre and the file names; the size of what is seen of each piece is said beside it and may be smaller.
- Print files are rebuilt from the frozen design at every download, so export fixes also reach old orders.
- Sessions are changed with atomic database updates in `auth.service.ts`; saving the whole user there brings back failed sign-ins.
- Taking a background away only works on a background of one plain colour; anything else is refused in words. It makes a second picture and keeps the first (`uncut` in the design), so it can be put back. Do not promise more: telling a person from a street needs a paid service.
- The studio draws a piece again when its picture's address changes (`dnSrc` in `DesignCanvas.tsx`). Without that the print had no background while the screen still showed it.
- A new product starts hidden and without a price, and the page `returns` starts switched off and empty. A published page without words is not shown. Do not write return terms for the owner.
- Armenian in capitals: «և» becomes «ԵՎ» (`capitals()` in `lib/i18n.ts`), never what `toUpperCase` gives. The studio and `reconstruct.ts` must do it alike, or the print differs from the screen.
- Drawings made of lines only have no fill: `pathInk` in `fabricAdapter.ts` keeps it that way. Without it they came out as black squares.
- A side with nothing on it cannot be switched on for printing; a new piece takes a place that nothing covers, even in part (`freeSpot` in `store/editor.ts`); only where there is no room does it lie on top. One design shared by several lines of the bag asks whether a change is for all of them.
- In 3D art that goes round a sleeve is seen from the other face too (`roundSleeves` in `wrap.ts`). That is for looking only: the print files are not made from it.
- A sent order may be cancelled when the parcel comes back: what was printed leaves the stock, what was plain returns to it (`orderStatus.service.ts`). An order for pickup goes from ready to delivered and is never "sent" (`trackingSteps`).
- The bag shows the photograph of the chosen colour (`frontOf` in `cart.service.ts`), not the product's first one.
- Admin → Content keeps what was typed until it is saved or taken back (`unsaved` in `Content.tsx`). Rows are removed after a question; two pages cannot share an address.
- The header measures its links: when the owner adds more than fit, they wait behind the menu button (`data-crowded`).
- What a form refuses is said by `lib/invalid.ts` in the language of the page and with the name of the field. Without it the browser says it in English. `<html lang>` follows the chosen language from the first load (`lib/i18n.ts`): the server's messages are chosen by it.
- The question about art that runs off the edge (`WrapNotice.tsx`) never offers «Չշարունակել» for a piece that is not in hand: it was pressed for the new picture and took away the back of another.
- The product page shows two prices: with a print, and by the buy buttons the plain garment, which is what those buttons sell.
- Motion must stop for `prefers-reduced-motion`, and `LivingTee` must fall back to the plain picture.

## State of the work

29 December 2026: print centre, a file for each part of the garment, checks, ZIP, measurements, sleeves in the studio. On `main` since 2 January 2027. Not built: enlarging by AI, native `.ai`, pictures of the 3D view inside the ZIP, CMYK. `HAGNEM-PRODUCTION-REPORT/` (only on the owner's computer, not in the repository) holds a whole test order, its ZIP and the checks made on it; its measurements are demonstration ones.

28 December 2026 (security): access to pictures by id, picture size, staff rights, request limits, test accounts, double orders and repeated status changes were fixed, and `jsdom` updated. A review, not a full audit.

30 December 2026: seven AI testers (Haiku; four customers, an order manager, a printer, the owner; on a local copy, not real people) walked the shop. Fixed on the branch: pictures lost after undo, steps on the 3D edge, sheet sizes that differed from the files, regional orders left with «Երևան», English messages and codes shown to customers.

1 January 2027: nine more AI testers (Sonnet; five customers, one of them buying for a company, the owner, a content editor, an order manager, a printer; on a local copy, not real people) pressed nearly everything. Fixed on the branch: print PDFs and film sheets that lost most of a cut picture in some programs, empty measurements that could be confirmed, two kinds of package asked for at once, prints too large for the film (now said on the screen), a stage undone by a page left open, typed content lost between sections of Admin → Content, returned parcels, pickup orders, the chosen colour's photograph in the bag, drawings filled with black, and many words and messages. Not done: search in the shop, a page for one customer, cancelling an order as a guest.

2 January 2027: the database is asked far less (opening the home page again: 1 question instead of 17) and nothing is written by looking; pictures with small faults, HEIC, GIF, AVIF, TIFF and files above 10 MB are taken. The storage in pieces was tested against a pretend Cloudinary, not the real one.

2 January 2027: seven Haiku testers (three customers, an order manager, a printer, the owner, a content editor; on a local copy, not real people) checked the same branch again against lists of what should work. Fixed: new pieces landing over old ones, the back of a picture lost by «Չշարունակել», English messages of the browser in admin forms, a negative stock taken as 0 in the colour form, server messages in Armenian after an English visitor reloads, lists and line breaks in the site's pages, the plain garment's price on the product page, the admin sign-in in Armenian, a warning before closing the window from any admin section while site texts are unsaved.

1 January 2027: what those testers asked for was built on the same branch: cash marked as received (with a list of delivered orders whose cash is not marked, and in the accountant's table), a paper for the courier, a question before «Ուղարկված» and «Առաքված», a plain background taken off a picture, new products hidden and without a price, unfinished studio work kept when a ready design is opened, an empty page for the return terms.

28 December 2026: AI testers (five customers' and three staff roles, on a local copy, not real people) walked the shop; what they found and was confirmed is fixed, and admins got the sheet of what goes where. The sheet's centimetres are estimated from photographs and have **not** been checked against a real printed garment.

Done and live: shop, studio, whole-garment printing on front and back, cart, cash-on-delivery orders,
order tracking, admin for products, categories, content, stock, delivery prices, staff and orders,
print files, animated home page.

Not confirmed yet:
- Downloading a print file from a real order **on the live site** after the December 2026 fix. It works locally. On failure the admin now shows the reason; the first suspects are Cloudinary refusing PDF delivery and an expired sign-in.
- Opening a print file in real Adobe Illustrator (only rendered and compared so far).
- A real print from the new files, and what the print shop's own program says about them. All checks so far are of the files, not of cloth.
- Whether the finger-width of extra art at a seam (5 mm) is what the print shop wants.
- The moving shirt on a real, slow phone (only emulated so far).

Waiting for the owner:
- To confirm the washing advice (general care for printed clothes, not tested on these prints).
- True measurements of every garment and size, in Admin → Products → «Տպագրության չափեր». Until then every order asks to be checked.
- The return terms: Admin → Content → «Վերադարձ և փոխանակում» is waiting, switched off.
- Phone, Instagram, garment measurements in centimetres, true stock and prices.
- Photographs of real printed orders.
- Which of the new garments exist, with stock and prices, to switch them on. Then the old products go with one button (Admin → Products).
- A domain name, if wanted. After adding it in Render, set `PUBLIC_BASE_URL` and `CORS_ORIGINS`.
- Online payment: contracts and keys from Idram, Telcell or ArCa. Without keys they refuse payment on purpose.

Asked for by the synthetic panels of 25 December 2026 (20 customers, 5 staff; `outputs/2026-12-25/`), not built:
- Saving Admin → Content section by section, with a preview; search in Designs; paying by transfer with an invoice for companies.

Known limits:
- There is no “forgotten password”: the shop sends no email. A customer who forgot it can still order as a guest; the owner has `ADMIN_PASSWORD` in Render.
- The pomegranate branch is 1400 pixels wide: at the size it is offered on the chest and sleeves it prints at about 48 PPI, and both the studio and the print centre say it is too small. It needs a larger picture from the owner.
- Cash is marked by hand: a delivered order without the mark may still have been paid. Orders delivered before January 2027 have no mark.
- The memory taken by removing a background was measured on a Mac only, not in a Linux container of 512 MB.
- "Today" and "this month" on the dashboard follow the server's clock (UTC on Render), the accountant's table follows Yerevan.
- Typing a word on the home page replaces a picture chosen there; both together are possible in the studio.
- Products that already have orders can be hidden, not deleted.
- Site colours, fonts, logo and the built-in drawings are in code, not in the admin.
- `ADMIN_PASSWORD` in Render is applied at every start, so it overrides a password changed on the site. Remove it after use.
