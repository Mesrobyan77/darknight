> **History only: do not build from this file.** It is the first brief. The look and many of the
> demands below were later replaced. The current state is in [AGENTS.md](AGENTS.md).

# DARKNIGHT.AM — MASTER PRODUCTION BUILD SPECIFICATION

## PREMIUM ARMENIAN STREETWEAR + CUSTOM DESIGN STUDIO + E-COMMERCE PLATFORM

---

# 0. ROLE

You are acting simultaneously as:

* Principal Full-Stack Engineer
* Senior Frontend Engineer
* Senior Backend Engineer
* Senior Product Designer
* Senior UX/UI Architect
* Creative Technologist
* E-Commerce Architect
* Design Systems Engineer
* Motion Designer
* Canvas/Customizer Engineer
* Print Production Systems Engineer
* Security Engineer
* Performance Engineer
* QA Engineer

You are not building a prototype.

You are not building a simple online store.

You are not building a generic Tailwind website.

You are not building a landing page with fake interactions.

You are building a production-quality digital product for:

# DARKNIGHT.AM

The final platform must feel like a combination of:

**premium Armenian streetwear brand + experimental fashion website + professional custom design studio + real e-commerce platform + print production system.**

The result must feel intentional, artistic, expensive, modern and technically serious.

It must NOT feel like:

> "AI generated website with a hero section, some cards and a fake customizer."

---

# 1. ABSOLUTE PRIORITY

Prioritize in this exact order:

1. Existing project integrity
2. Customizer quality
3. Premium visual identity
4. User experience
5. Mobile-first experience
6. Real e-commerce functionality
7. Design persistence
8. Print production accuracy
9. Backend correctness
10. Security
11. Performance
12. Armenian localization
13. Maintainable architecture
14. Extensibility

Every feature must be implemented for real.

If something already exists and works correctly:

**DO NOT REBUILD IT JUST FOR THE SAKE OF REBUILDING IT.**

Inspect first.

Reuse good code.

Refactor only when necessary.

Preserve working business logic.

Preserve useful existing components.

Preserve existing assets when they are good.

---

# 2. FIRST ACTION — COMPLETE PROJECT AUDIT

Before modifying anything, inspect the entire repository.

Do not immediately start writing new components.

Analyze:

* frontend architecture
* backend architecture
* routing
* database
* models
* API layer
* authentication
* authorization
* state management
* existing components
* existing pages
* existing styles
* existing design tokens
* existing assets
* image handling
* upload system
* canvas/customizer implementation
* export implementation
* dependencies
* build configuration
* environment configuration
* existing tests
* broken functionality
* incomplete functionality
* duplicated functionality
* security issues
* performance issues
* TypeScript issues
* console errors
* dead routes
* dead buttons
* placeholder content
* fake data
* frontend-only business logic

Create a short internal implementation plan after the audit.

Then execute it.

Do NOT rewrite the project blindly.

---

# 3. DATABASE — MONGODB IS MANDATORY

Use:

* MongoDB
* Mongoose
* Node.js
* TypeScript
* Express

Do NOT use:

* PostgreSQL
* Prisma
* relational ORM architecture

MongoDB must be the source of persisted application data.

Use strongly typed Mongoose models and TypeScript interfaces.

The architecture must support:

* e-commerce
* products
* variants
* categories
* designs
* editable canvas JSON
* uploaded assets
* SVG/vector objects
* carts
* orders
* payments
* delivery
* inventory
* production
* export jobs
* customers
* saved designs
* admin workflow
* analytics
* system settings

---

# 4. REQUIRED MONGODB COLLECTIONS

Create at minimum:

```text
users
adminUsers
products
categories
productVariants
designs
designAssets
carts
orders
orderItems
payments
shipments
inventory
inventoryTransactions
productionJobs
exportJobs
orderStatusHistory
savedDesigns
fonts
settings
```

Use:

* proper indexes
* unique constraints
* timestamps
* validation
* references
* appropriate compound indexes
* schema-level validation where appropriate

Do not create an unnecessarily monolithic document structure.

---

# 5. USER MODEL

Support:

```text
CUSTOMER
ADMIN
MANAGER
```

User structure should contain fields such as:

```ts
{
  _id,
  email,
  phone,
  passwordHash,
  firstName,
  lastName,
  role,
  avatar,
  isActive,
  preferences: {
    theme,
    language
  },
  createdAt,
  updatedAt
}
```

Rules:

* passwords must never be stored as plain text
* email must be unique
* phone should be indexed
* inactive users must not authenticate
* role must be validated server-side

---

# 6. PRODUCT ARCHITECTURE

Products must support:

```text
T-SHIRT
OVERSIZED
HOODIE
SWEATSHIRT
ACCESSORY
```

Product structure should support:

```ts
{
  _id,
  name,
  slug,
  description,
  categoryId,
  type,
  variants: [],
  images: [],
  badges: [],
  customization: {
    enabled,
    sides,
    printAreas,
    pricingRules
  },
  featured,
  bestseller,
  active,
  createdAt,
  updatedAt
}
```

Variants must support:

* color
* colorHex
* size
* price
* stock
* SKU
* garment images
* front mockup
* back mockup
* sleeve mockup where applicable

Do not hardcode:

* products
* prices
* stock
* colors
* sizes
* delivery prices
* print prices

These belong to database/configuration.

---

# 7. DESIGN MODEL — SOURCE OF TRUTH

This is one of the most important architectural requirements.

A design must NOT be stored only as a flattened PNG.

The structured design JSON is the source of truth.

Store:

```text
Design JSON
+
Assets
+
Preview
+
Production exports
```

The preview is disposable.

The structured design must remain editable.

Example:

```ts
{
  _id,
  userId,
  productId,
  variantId,
  name,
  status,
  canvas: {
    unit: "PX",
    dpi: 300,

    front: {
      width: 3000,
      height: 3600,
      objects: []
    },

    back: {
      width: 3000,
      height: 3600,
      objects: []
    }
  },

  assets: [],

  preview: {
    front,
    back
  },

  printConfiguration: {
    front: true,
    back: false
  },

  createdAt,
  updatedAt
}
```

The design architecture must preserve enough information to completely reconstruct the design.

---

# 8. DESIGN OBJECT ARCHITECTURE

Support at minimum:

```text
IMAGE
SVG
TEXT
RECTANGLE
CIRCLE
LINE
PATH
GROUP
```

Every object needs stable identity.

Image object:

```ts
{
  id,
  type: "image",
  assetId,
  x,
  y,
  width,
  height,
  scaleX,
  scaleY,
  rotation,
  opacity,
  flipX,
  flipY,
  originX,
  originY,
  zIndex
}
```

Text object:

```ts
{
  id,
  type: "text",
  text,
  x,
  y,
  width,
  height,
  fontFamily,
  fontSize,
  fontWeight,
  fill,
  textAlign,
  letterSpacing,
  lineHeight,
  rotation,
  scaleX,
  scaleY,
  opacity,
  zIndex
}
```

Shape object:

```ts
{
  id,
  type: "shape",
  shapeType,
  x,
  y,
  width,
  height,
  fill,
  stroke,
  strokeWidth,
  rotation,
  opacity,
  zIndex
}
```

Do not flatten these into a screenshot.

---

# 9. VECTOR-FIRST ARCHITECTURE

The customizer must be vector-aware.

Supported uploads:

```text
PNG
JPG
JPEG
WEBP
SVG
```

If the user uploads SVG:

**preserve it as SVG/vector data whenever technically possible.**

Do not unnecessarily rasterize it.

If the user creates text:

**keep it as text.**

If the user creates shapes:

**keep them as vector objects.**

If paths/groups are supported:

**preserve their structure.**

The system should distinguish between:

```text
Raster Image
SVG
Text
Vector Shape
Vector Path
Group
```

The goal is maximum fidelity between:

```text
Editor
→ Saved Design
→ Production Reconstruction
→ SVG/PDF
→ Illustrator-compatible output
```

---

# 10. CUSTOMIZER — CORE PRODUCT

The customizer is NOT a secondary feature.

It is one of the main products of the platform.

It must feel like a real design application.

Do not create a toy editor.

Do not make it simply:

```text
Upload image
+
Move image
+
Add to cart
```

Build a real design studio.

---

# 11. CUSTOMIZER DESKTOP UX

Desktop structure:

```text
┌───────────────────────────────────────────────────────────────┐
│ LOGO / PRODUCT / FRONT-BACK / SAVE / PREVIEW / EXIT          │
├───────────────┬─────────────────────────────────┬─────────────┤
│               │                                 │             │
│ TOOL PANEL    │                                 │ PROPERTIES  │
│               │          GARMENT                │             │
│ Upload        │                                 │ Position    │
│ Text          │          PREVIEW                │ Size        │
│ Elements      │                                 │ Rotation    │
│ Templates     │          PRINT AREA             │ Opacity     │
│ Layers        │                                 │ Typography  │
│               │                                 │ Colors      │
│               │                                 │ Layers      │
├───────────────┴─────────────────────────────────┴─────────────┤
│ PRODUCT / COLOR / SIZE / QTY / PRICE / ADD TO CART           │
└───────────────────────────────────────────────────────────────┘
```

The exact visual implementation can differ.

The interaction quality cannot.

---

# 12. CUSTOMIZER MOBILE UX

DO NOT simply shrink the desktop editor.

Mobile gets its own UX.

Structure:

```text
TOP
Product + Save + Exit

CENTER
Large garment preview

BOTTOM
Sticky tool dock

BOTTOM SHEETS
Upload
Text
Elements
Properties
Layers
Product options

STICKY PURCHASE BAR
Price
Quantity
Add to Cart
```

The canvas must remain usable with touch.

Support:

* touch dragging
* pinch zoom
* pan
* touch selection
* rotation
* resize handles
* bottom sheets
* gesture-friendly controls
* safe-area spacing
* sticky actions

---

# 13. CANVAS ENGINE

Use a production-quality canvas architecture.

Recommended:

**Fabric.js**

unless an existing project already contains a suitable canvas system that should be preserved.

Support:

* add image
* add SVG
* add text
* add shapes
* select
* move
* resize
* rotate
* duplicate
* delete
* undo
* redo
* layer ordering
* lock
* hide
* rename layer
* alignment
* snapping
* zoom
* pan
* reset
* multi-selection where appropriate
* keyboard shortcuts on desktop

Canvas movement must NOT trigger unnecessary React-wide rerenders.

Keep high-frequency canvas state isolated.

---

# 14. PRINT AREA

Every customizable product has an exact printable area.

The print area must be a real coordinate constraint.

Not merely a visual rectangle.

Objects must not be allowed outside the valid printable region.

Implement:

* boundary constraints
* minimum scale
* maximum scale
* valid coordinates
* valid dimensions
* rotation-aware bounds where possible
* print area validation before checkout

The backend must validate this again.

Never trust the frontend.

---

# 15. GARMENT MOCKUP SYSTEM

Changing garment color must update the actual garment mockup.

Do NOT merely change the canvas background.

Support:

```text
BLACK
WHITE
BEIGE
GRAY
OTHER CONFIGURED COLORS
```

Architecture:

```text
Product
 ├── Black
 │   ├── Front
 │   └── Back
 ├── White
 │   ├── Front
 │   └── Back
 └── Beige
     ├── Front
     └── Back
```

The artwork should be composited over the actual garment representation.

The UI theme must never alter garment colors.

---

# 16. FRONT / BACK DESIGN

Support:

```text
FRONT
BACK
```

Each side has independent canvas state.

Switching sides must never destroy or reset the other side.

Each side must preserve:

* objects
* positions
* transforms
* layers
* text
* colors
* assets
* visibility
* locking

---

# 17. IMAGE UPLOAD

Support:

```text
PNG
JPG
JPEG
WEBP
SVG
```

UX:

* drag and drop
* file picker
* mobile picker
* preview
* upload progress
* validation
* error state
* retry
* dimensions
* file size
* transparency detection
* resolution analysis

Show actual print quality:

```text
PRINT QUALITY

Excellent
Good
Low
```

Calculate quality based on actual image resolution relative to physical print dimensions.

Do not display a fake quality label.

---

# 18. IMAGE MANIPULATION

Support:

* move
* resize
* scale
* rotate
* flip horizontal
* flip vertical
* duplicate
* delete
* center
* align
* lock
* hide

Prevent:

* negative dimensions
* invalid coordinates
* impossible scale
* leaving print area
* corrupted object state

---

# 19. TEXT TOOL

Text must fully support:

* Armenian
* English
* Armlish
* numbers
* punctuation
* symbols
* mixed Armenian + English

Examples:

```text
ԳԻՇԵՐԸ ՄԵՐՆ Է
```

```text
DARKNESS IS OURS
```

```text
DARK ԳԻՇԵՐ
```

Support:

* font family
* font size
* font weight
* color
* alignment
* letter spacing
* line height
* uppercase
* rotation
* resizing
* opacity

Armenian Unicode must render correctly everywhere.

Never transliterate Armenian UI unless explicitly required.

---

# 20. FONT SYSTEM

Create a font registry.

Example:

```ts
{
  _id,
  family,
  displayName,
  fileUrl,
  supportedLanguages: ["HY", "EN"],
  weights: ["400", "500", "700"],
  isActive
}
```

Only use legally available fonts.

The design must remember the exact font used.

If a font cannot be embedded:

* preserve metadata
* provide an outline option where appropriate
* never silently replace it with a random font

Export options:

```text
Editable Text
Vector Outlines
```

---

# 21. LAYER SYSTEM

The customizer must have a proper layer panel.

Example:

```text
LAYERS

01  Text
02  Logo
03  Artwork
04  Shape
05  Background
```

Every layer supports:

* rename
* hide
* lock
* move up
* move down
* delete

Layer ordering must persist in design JSON.

---

# 22. DESIGN ELEMENT LIBRARY

Optional built-in elements:

* rectangles
* circles
* lines
* icons
* stickers
* patterns
* typography templates
* brand elements
* decorative vector elements

But:

**DO NOT MAKE THEM CHILDISH.**

They must fit the Darknight aesthetic.

Think:

* underground
* editorial
* brutalist
* fashion
* typography
* Armenian cultural influence
* experimental graphics
* monochrome artwork
* strong composition

Avoid cheap clip-art aesthetics.

---

# 23. UNDO / REDO

Implement real design history.

Actions must include:

* add
* delete
* move
* resize
* rotate
* text changes
* color changes
* layer changes
* visibility
* lock state
* duplication
* object replacement

Undo/redo must never corrupt the design.

---

# 24. DESIGN PERSISTENCE

Logged-in users can save designs.

Save:

* product
* variant
* front canvas
* back canvas
* objects
* transformations
* text
* fonts
* assets
* print configuration
* preview
* timestamps

Users can reopen designs from:

```text
/account/designs
```

and continue editing.

---

# 25. 300 DPI PRODUCTION SYSTEM

Separate:

```text
UI CANVAS
```

from:

```text
PRODUCTION CANVAS
```

Example:

```text
UI
750 × 900

↓

PRODUCTION
3000 × 3600

300 DPI
```

The browser does not need to render the entire production canvas at full resolution.

Store object coordinates in production-aware coordinates or normalized coordinates that can be deterministically converted.

Never lose precision.

---

# 26. REAL-TIME PRICE ENGINE

Pricing updates immediately in the UI.

Example:

```text
Base garment       15,000 AMD
Front print         2,000 AMD
Back print          2,500 AMD
Premium print       1,500 AMD
Quantity × 2
--------------------------
TOTAL               42,000 AMD
```

However:

**frontend price is NEVER trusted.**

The backend must independently calculate:

```text
product price
+
variant price
+
print price
+
side price
+
quantity
+
delivery
-
discounts
=
server total
```

The server result is authoritative.

---

# 27. CART

Cart supports:

* standard products
* customized products
* saved designs
* quantities
* variants
* sizes
* colors
* print sides
* design previews

Each customized cart item must reference its own design.

Two customized products must never accidentally share mutable design state.

---

# 28. CHECKOUT

Checkout must be extremely simple.

Customer:

* first name
* last name
* phone
* email

Delivery:

* Երևան / մարզ
* city
* district
* street
* building
* apartment
* additional instructions

Support Armenian phone formats.

Validate every field.

Show:

* product summary
* design preview
* quantity
* delivery
* subtotal
* total
* payment method

No unnecessary checkout complexity.

---

# 29. PAYMENT ARCHITECTURE

Create an abstraction:

```text
PaymentProvider
 ├── IdramProvider
 ├── TelcellProvider
 ├── ArcaProvider
 └── CashProvider
```

Do not hardcode payment logic into UI components.

If production credentials are unavailable:

* implement the provider interface
* implement a development adapter
* make credentials configurable
* never pretend that a real payment succeeded

---

# 30. DELIVERY ARCHITECTURE

Support:

```text
YEREVAN
REGIONS
PICKUP
```

Delivery pricing must come from database/settings.

Do not hardcode delivery prices in React components.

---

# 31. ORDER CREATION

When customer confirms an order:

```text
Customer confirms
        ↓
Server validates cart
        ↓
Server validates design
        ↓
Server recalculates price
        ↓
Inventory reservation
        ↓
Order created
        ↓
Design snapshot created
        ↓
Export jobs created
        ↓
Customer receives order number
```

Generate human-readable numbers:

```text
DN-2026-000001
DN-2026-000002
```

Do not expose raw MongoDB ObjectId as the primary customer order number.

---

# 32. DESIGN SNAPSHOT

When an order is created:

**FREEZE THE DESIGN.**

Create a production snapshot.

The snapshot must contain enough information to reproduce the exact purchased design.

Future edits to:

* saved design
* product
* price
* font
* assets
* configuration

must NOT alter an existing production order.

---

# 33. EXPORT SYSTEM

Create a dedicated export architecture.

```text
ExportEngine

export(design, format, options)
```

Adapters:

```text
PNGExportAdapter
SVGExportAdapter
PDFExportAdapter
IllustratorExportAdapter
```

Supported formats:

```text
PNG
JPG
WEBP
SVG
PDF
AI-compatible vector output
```

UI:

```text
Export PNG
Export SVG
Export PDF
Export Adobe Illustrator
```

---

# 34. ADOBE ILLUSTRATOR EXPORT — CRITICAL

NEVER fake an `.ai` file.

Never do:

```text
canvas.toDataURL()
→ rename .png to .ai
```

Never do:

```text
design.svg
→ rename design.ai
```

and claim it is a native Illustrator document.

That is unacceptable.

The preferred architecture:

```text
MongoDB Design JSON
        ↓
Design Reconstruction Engine
        ↓
Vector Scene
        ↓
SVG
        ↓
Illustrator-compatible vector representation
        ↓
Real conversion/export adapter
        ↓
AI when technically supported
```

Preserve:

* dimensions
* positions
* rotations
* scale
* text
* fonts
* vector paths
* colors
* layers
* image references
* print area
* front/back separation

If the runtime cannot produce a valid native `.ai`:

DO NOT generate a fake `.ai`.

Instead:

1. Generate standards-compliant SVG.
2. Generate PDF where appropriate.
3. Generate an Illustrator-compatible vector package.
4. Clearly label the actual format.
5. Keep `IllustratorExportAdapter` replaceable.
6. Make it possible to later connect a real conversion service.

The architecture must be future-proof.

---

# 35. VECTOR EXPORT LAYERS

Preserve logical layers.

Example:

```text
DARKNIGHT DESIGN

FRONT
 ├── Background
 ├── Images
 ├── SVG
 ├── Text
 ├── Shapes
 └── Logos

BACK
 ├── Background
 ├── Images
 ├── SVG
 ├── Text
 ├── Shapes
 └── Logos
```

Do not flatten vector artwork unnecessarily.

---

# 36. PRINT EXPORT JOBS

Create:

```text
exportJobs
```

Fields:

```ts
{
  _id,
  designId,
  orderId,
  type: "PNG" | "SVG" | "PDF" | "AI",
  side: "FRONT" | "BACK",
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED",
  fileUrl,
  widthPx,
  heightPx,
  widthMm,
  heightMm,
  dpi: 300,
  error,
  createdAt,
  completedAt
}
```

Export flow:

```text
Order confirmed
      ↓
Design frozen
      ↓
Export jobs created
      ↓
Worker
      ↓
Reconstruct design
      ↓
Generate production files
      ↓
Validate
      ↓
Store
      ↓
READY
```

---

# 37. EXPORT VALIDATION

Before an export becomes READY validate:

* dimensions
* DPI
* print area
* object bounds
* image resolution
* missing assets
* missing fonts
* unsupported effects
* corrupted images
* transparency
* front/back integrity
* vector integrity

Example:

```text
PRINT CHECK

✓ 300 DPI
✓ Correct dimensions
✓ All objects inside print area
✓ Images high resolution
✓ Fonts available
✓ No missing assets
✓ Front design valid
✓ Back design valid
```

---

# 38. PRODUCTION WORKFLOW

Order statuses:

```text
PENDING
CONFIRMED
IN_PRODUCTION
PRINTING
QUALITY_CHECK
READY
SHIPPED
DELIVERED
CANCELLED
```

Every transition must be tracked.

Create:

```text
orderStatusHistory
```

with:

* previous status
* new status
* user/admin
* timestamp
* note

---

# 39. INVENTORY

Track:

```text
Product
Variant
Color
Size
Stock
Reserved
Available
```

Flow:

```text
Order created
→ reserve stock

Order cancelled
→ release stock

Order completed
→ deduct stock
```

Do not reduce stock when a product merely enters the cart.

Use atomic or transaction-safe operations where possible.

---

# 40. USER ACCOUNT

Routes:

```text
/account
/account/orders
/account/orders/:id
/account/designs
/account/profile
```

Dashboard:

* recent orders
* status
* saved designs
* profile
* reorder
* continue designing

The account area should feel like part of the same premium brand.

Do not make it look like a generic SaaS dashboard.

---

# 41. AUTHENTICATION

Implement secure authentication.

Use:

* password hashing
* JWT/session architecture
* refresh strategy
* protected routes
* backend authorization
* validation
* rate limiting
* secure cookies where appropriate

Frontend protection is not enough.

Backend must validate authentication.

---

# 42. ADMIN SECURITY

Every admin API request must validate:

```text
1. Authentication
2. Role
3. Permission
```

Typing:

```text
/admin
```

must never grant access.

Hiding admin links is not security.

Frontend route guards are UX.

Backend authorization is security.

---

# 43. ADMIN ROUTES

Support:

```text
/admin/login
/admin
/admin/orders
/admin/orders/:id
/admin/products
/admin/products/new
/admin/products/:id
/admin/inventory
/admin/designs
/admin/customers
/admin/production
/admin/analytics
/admin/settings
/admin/users
```

Every admin route except login must be protected.

---

# 44. API ARCHITECTURE

Create modular REST APIs.

Examples:

```text
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/logout
POST   /api/auth/refresh
GET    /api/auth/me

GET    /api/products
GET    /api/products/:slug
GET    /api/categories

POST   /api/designs
GET    /api/designs
GET    /api/designs/:id
PUT    /api/designs/:id
DELETE /api/designs/:id

POST   /api/uploads/design-assets

GET    /api/cart
POST   /api/cart/items
PUT    /api/cart/items/:id
DELETE /api/cart/items/:id

POST   /api/orders
GET    /api/orders
GET    /api/orders/:id

POST   /api/payments/create
POST   /api/payments/webhook

GET    /api/track/:trackingToken
```

Admin:

```text
GET    /api/admin/orders
GET    /api/admin/orders/:id
PATCH  /api/admin/orders/:id/status

GET    /api/admin/products
POST   /api/admin/products
PUT    /api/admin/products/:id

GET    /api/admin/inventory
GET    /api/admin/designs
GET    /api/admin/production
GET    /api/admin/analytics
```

---

# 45. FILE STORAGE

Use an object-storage abstraction.

Architecture:

```text
Browser
 ↓
Upload API
 ↓
Object Storage
 ↓
MongoDB metadata
```

Development can use local storage.

Production should support S3-compatible object storage such as MinIO/S3.

Never store large binary images directly in MongoDB unless there is a specific technical reason.

Store metadata:

* filename
* storage key
* MIME
* file size
* dimensions
* DPI
* transparency
* checksum
* type
* timestamps

Private customer assets must not be publicly accessible without authorization.

---

# 46. IMAGE PROCESSING

Use an image processing system such as Sharp where applicable.

Generate:

* thumbnail
* preview
* optimized version
* production version where appropriate

Validate:

* actual MIME
* extension
* dimensions
* file size
* image integrity

Never trust only client-provided MIME type.

---

# 47. PUBLIC WEBSITE — VISUAL DIRECTION

This is CRITICAL.

The website must NOT look like a conventional online shop.

Do NOT use:

```text
Navbar
Hero
Product Cards
About
Footer
```

as a predictable template.

Instead build an:

# EDITORIAL FASHION EXPERIENCE

The website should feel closer to:

* a fashion campaign
* creative studio
* digital magazine
* experimental streetwear brand
* premium design portfolio
* high-end fashion commerce

while still being easy to shop.

---

# 48. VISUAL PERSONALITY

Darknight should communicate:

```text
DARKNESS
ATTITUDE
IDENTITY
SELF-EXPRESSION
CREATION
CULTURE
STREET
PREMIUM
ART
```

Visual characteristics:

* bold
* dark
* artistic
* rebellious
* mysterious
* premium
* modern
* editorial
* youth-oriented
* culture-driven

But:

**dark does not mean depressing.**

The site should feel energetic and alive.

---

# 49. DO NOT USE GENERIC UI

Avoid:

* generic Shopify layout
* generic ecommerce cards
* excessive rounded rectangles
* huge collections of cards
* excessive gradients
* generic glassmorphism
* random neon
* cyberpunk clichés
* excessive shadows
* excessive glow
* childish illustrations
* generic SaaS dashboard components
* predictable section layouts
* giant walls of text
* meaningless decorative elements

The site should not scream:

> "This was generated by an AI website builder."

---

# 50. DESIGN LANGUAGE

Use a strong design system based on:

* typography
* spacing
* contrast
* photography
* editorial composition
* asymmetry
* oversized text
* negative space
* borders
* grids
* controlled motion
* carefully selected accents

Cards should not all have the same shape.

Use different compositions when appropriate:

* editorial blocks
* horizontal product rails
* full-width campaigns
* asymmetric product layouts
* oversized typography
* image-led modules
* split-screen sections
* overlapping elements
* horizontal scrolling
* visual storytelling

But maintain usability.

---

# 51. TYPOGRAPHY

Typography must be a major part of the brand.

Use a carefully selected font system supporting:

* Armenian
* English
* numbers
* symbols

Do not randomly mix fonts.

Use:

* strong display typography
* clean body typography
* restrained metadata typography

Large typography should be intentional.

Example:

```text
CREATE
YOUR
OWN
```

could become a visual section rather than a normal button.

---

# 52. COLOR SYSTEM

Primary experience:

# DARK MODE

But do NOT make everything pure black.

Use layers of:

* near-black
* charcoal
* deep gray
* elevated surfaces
* subtle borders
* muted text
* bright typography
* restrained accent color

Avoid excessive neon.

Avoid excessive glow.

Accent color must be intentional.

The site should still look premium without relying on effects.

---

# 53. LIGHT MODE

Light mode must feel like the SAME BRAND.

Maintain:

* same typography
* same spacing
* same identity
* same components
* same imagery
* same accent

Only the surface system changes.

Use:

```text
ThemeProvider
useTheme()
ThemeToggle
centralized design tokens
```

Support:

```text
System
Light
Dark
```

Persist theme preference.

The customizer UI also supports both themes.

CRITICAL:

```text
UI THEME
≠
GARMENT COLOR
≠
ARTWORK COLOR
```

Changing website theme must never alter artwork.

---

# 54. HOME PAGE — MAKE IT EXCEPTIONAL

The homepage must immediately feel different from a normal shop.

Possible composition:

```text
FULL-SCREEN HERO
        ↓
EDITORIAL STATEMENT
        ↓
VISUAL COLLECTION
        ↓
PRODUCT STORY
        ↓
CREATE YOUR OWN
        ↓
SELECTED PRODUCTS
        ↓
BRAND/CULTURE
        ↓
FINAL CTA
```

But do not make every section a predictable stacked block.

Use visual rhythm.

---

# 55. HERO

Hero should be immersive.

Use where available:

* high-quality product photography
* editorial photography
* video
* garment mockups
* typography
* subtle motion
* strong composition

Primary CTA:

```text
ՍՏԵՂԾԻՐ ՔՈ ԴԻԶԱՅՆԸ
```

Secondary:

```text
ԴԻՏԵԼ ԿՈԼԵԿՑԻԱՆ
```

The hero must communicate:

**You can create clothing here.**

Not simply:

**We sell clothing.**

---

# 56. HERO MOTION

Use subtle but impressive animation.

Examples:

* typography reveal
* image clip-path reveal
* image scale
* parallax
* staggered elements
* cursor interaction
* subtle grain movement
* magnetic CTA
* background motion
* scroll-based transformation

Do not animate everything simultaneously.

The animation should feel designed, not decorative.

---

# 57. SCROLL EXPERIENCE

Scrolling should feel like a journey.

Use:

* scroll reveal
* image transitions
* typography movement
* horizontal product rails
* sticky storytelling sections
* parallax
* section pinning where useful
* progressive image reveal
* smooth page transitions

Do not make scrolling slow or annoying.

The user must always feel in control.

---

# 58. MICROINTERACTIONS

Every important interaction should have feedback.

Examples:

* button hover
* button press
* add-to-cart feedback
* product image transition
* favorite action
* menu transition
* modal transition
* save design confirmation
* upload progress
* object selection
* layer selection
* theme transition
* page transition

Use:

**Framer Motion**

or existing equivalent.

Respect:

```text
prefers-reduced-motion
```

Never make animation block interaction.

---

# 59. CURSOR INTERACTIONS

On desktop, subtle custom cursor behavior may be used where appropriate.

Examples:

* cursor expands over interactive areas
* magnetic buttons
* image hover labels
* "VIEW"
* "CREATE"
* "DRAG"
* "EXPLORE"

Do not make the cursor gimmicky.

Do not break accessibility.

Disable/reduce these interactions on touch devices.

---

# 60. PRODUCT CARDS

Product cards should feel editorial.

Support:

* primary image
* secondary hover image
* product name
* price
* available colors
* badges
* favorite
* quick add
* quick view

But:

**DO NOT OVERLOAD THEM.**

Use whitespace.

Allow the photography to dominate.

Hover can reveal:

```text
QUICK ADD
VIEW
CUSTOMIZE
```

through tasteful transitions.

---

# 61. PRODUCT CATALOG

Routes:

```text
/shop
/shop/:category
```

Support:

* categories
* search
* sorting
* filters
* price
* size
* color
* product type
* collection
* availability
* pagination/infinite loading

URL state must preserve filters.

Example:

```text
/shop?category=hoodies&size=M&color=black
```

Refreshing the page must preserve the state.

---

# 62. PRODUCT DETAIL

Product detail should feel premium.

Include:

* large imagery
* gallery
* product title
* price
* description
* sizes
* size guide
* colors
* stock
* quantity
* add to cart
* buy now
* customize
* shipping
* related products

If customizable:

# DESIGN THIS PRODUCT

must be visually prominent.

Do not hide customization.

---

# 63. CUSTOM DESIGN CTA

This should be one of the most memorable sections of the site.

Message:

```text
YOU DON'T HAVE TO WEAR
SOMEONE ELSE'S IDEA.
```

Then:

```text
CREATE YOUR OWN
```

The section should feel like an invitation into the design studio.

Use:

* oversized typography
* animated artwork
* garment preview
* scroll interaction
* cursor interaction
* editorial composition

---

# 64. MOBILE-FIRST

Support at minimum:

```text
320px
375px
390px
430px
768px
1024px
1280px
1440px+
```

Mobile is NOT a compressed desktop.

Mobile requires independent decisions for:

* navigation
* product cards
* filters
* product detail
* customizer
* bottom actions
* checkout
* account
* admin
* tables

---

# 65. MOBILE NAVIGATION

Desktop:

```text
LOGO
SHOP
CREATE
COLLECTIONS
ABOUT
ACCOUNT
CART
THEME
```

Mobile:

* minimal top bar
* hamburger/menu
* large touch targets
* bottom actions where appropriate
* sticky cart/purchase actions
* no tiny links

Menu transition should be smooth and premium.

---

# 66. ADMIN DASHBOARD

Admin dashboard must be functional, professional and consistent.

Pages:

```text
Overview
Orders
Order Detail
Products
Inventory
Designs
Customers
Production
Analytics
Settings
Users
```

Admin may use a more utilitarian UI than the public website.

But it should still share Darknight design tokens.

Do not make the admin dashboard look like a random template.

---

# 67. ADMIN OVERVIEW

Show:

* today's orders
* revenue
* pending production
* low stock
* recent orders
* production status

Charts must communicate useful information.

Do not create decorative charts that provide no value.

---

# 68. ADMIN ORDERS

Table/list:

* order number
* customer
* amount
* payment
* status
* date

Order detail:

* customer
* phone
* delivery address
* products
* size
* color
* quantity
* design preview
* front artwork
* back artwork
* production files
* total
* payment status
* order status
* notes
* timestamps

Admin actions:

* change status
* download files
* view design
* add internal note
* contact customer
* inspect production data

---

# 69. ADMIN PRODUCTION

Visual workflow:

```text
NEW
 ↓
CONFIRMED
 ↓
PRINTING
 ↓
QUALITY CHECK
 ↓
READY
 ↓
SHIPPED
```

Provide useful production information.

Show print dimensions.

Show DPI.

Show front/back.

Show file readiness.

---

# 70. ADMIN EXPORT UI

For each side:

```text
FRONT

✓ PNG 300 DPI
✓ SVG
✓ PDF
✓ AI / Illustrator-compatible

[DOWNLOAD PNG]
[DOWNLOAD SVG]
[DOWNLOAD PDF]
[DOWNLOAD AI]
```

Same for BACK.

Statuses:

```text
Generating...
Ready
Failed
```

If native AI is unavailable:

show the real available format honestly.

Never fake a successful AI export.

---

# 71. TRACKING

Customer can track using:

```text
/track/:trackingToken
```

Show:

```text
Order received
      ↓
Confirmed
      ↓
Printing
      ↓
Quality check
      ↓
Ready
      ↓
Shipped
      ↓
Delivered
```

Make it visually elegant.

The tracking experience should feel like part of the brand, not a generic logistics page.

---

# 72. SEO

Implement:

* page metadata
* Open Graph
* Twitter/X cards
* canonical URLs
* sitemap
* robots.txt
* structured data
* Product schema
* Breadcrumb schema

Product pages must be indexable.

Customizer functionality must not depend on SEO.

---

# 73. PERFORMANCE

Optimize aggressively.

Use:

* lazy loading
* responsive images
* code splitting
* route-level loading
* caching
* memoization
* efficient canvas rendering
* debouncing
* optimized API requests
* image optimization

The customizer must remain responsive with multiple objects.

Do not rerender the entire application during every object movement.

---

# 74. LOADING STATES

Every important operation needs a real loading state.

Examples:

```text
Loading products...
Loading design...
Uploading...
Saving...
Calculating...
Creating order...
Generating production files...
```

Avoid giant generic spinners everywhere.

Use contextual loading UI.

---

# 75. ERROR STATES

Every important operation needs:

```text
Error
Explanation
Retry
```

Examples:

```text
Upload failed
[RETRY]
```

```text
Could not save design
[TRY AGAIN]
```

Never silently fail.

Never leave the user wondering whether something happened.

---

# 76. EMPTY STATES

Useful empty states:

```text
No saved designs yet.

CREATE YOUR FIRST DESIGN
```

```text
Your cart is empty.

START SHOPPING
```

```text
No orders yet.

EXPLORE COLLECTION
```

Empty states should maintain the Darknight visual language.

---

# 77. DATA-DRIVEN ARCHITECTURE

Do not hardcode:

* product prices
* products
* categories
* colors
* sizes
* stock
* delivery prices
* print prices
* payment settings
* production settings
* font registry

All should come from:

* MongoDB
* configuration
* admin settings

---

# 78. FRONTEND STATE MANAGEMENT

Use the right tool for the right responsibility.

Suggested:

```text
Server state
→ TanStack Query

Customizer state
→ Zustand or dedicated editor store

UI state
→ local React state

Authentication
→ centralized auth provider/store
```

Do not put the entire application into one giant global store.

---

# 79. COMPONENT ARCHITECTURE

Use reusable components.

Example:

```text
components/
├── layout/
├── navigation/
├── editorial/
├── product/
├── cart/
├── checkout/
├── account/
├── admin/
├── ui/
└── customizer/
    ├── Canvas
    ├── Toolbar
    ├── TextTool
    ├── ImageTool
    ├── SvgTool
    ├── Elements
    ├── Layers
    ├── Properties
    ├── ProductSelector
    ├── GarmentPreview
    ├── PrintArea
    ├── History
    ├── ZoomControls
    └── PriceSummary
```

Avoid giant 2000-line components.

---

# 80. BACKEND ARCHITECTURE

Use modular backend architecture:

```text
src/
├── modules/
│   ├── auth/
│   ├── users/
│   ├── products/
│   ├── categories/
│   ├── designs/
│   ├── uploads/
│   ├── cart/
│   ├── orders/
│   ├── payments/
│   ├── shipping/
│   ├── inventory/
│   ├── production/
│   ├── exports/
│   └── admin/
│
├── middleware/
├── config/
├── lib/
├── utils/
├── jobs/
└── app.ts
```

Keep modules independent where practical.

---

# 81. SECURITY

Implement:

* Helmet
* CORS
* rate limiting
* input validation
* authorization
* secure cookies where applicable
* password hashing
* upload validation
* webhook signature validation
* environment variables
* access control
* secure storage access

Never expose:

* MongoDB credentials
* JWT secrets
* payment secrets
* storage credentials

---

# 82. FILE SECURITY

Validate uploaded files using server-side inspection.

Protect against:

* fake MIME types
* dangerous extensions
* oversized files
* malformed images
* malicious SVG where applicable
* unauthorized access
* path traversal
* untrusted file names

SVG handling must be security-aware.

Sanitize or safely process SVG content before rendering/storing it where necessary.

---

# 83. ORDER SECURITY

Never trust:

* frontend price
* frontend product price
* frontend stock
* frontend user ID
* frontend role
* frontend design ownership
* frontend permissions

Backend must resolve and validate authoritative data.

---

# 84. CUSTOMER DESIGN OWNERSHIP

A user must only be able to access their own private designs unless authorized.

Admin access must be explicitly authorized.

Do not expose arbitrary design IDs without ownership checks.

---

# 85. DESIGN VALIDATION BEFORE CART

Before a customized product enters the cart:

Validate:

* design exists
* user owns design
* product exists
* variant exists
* print area valid
* objects are valid
* objects are inside print area
* assets exist
* image resolution is acceptable
* fonts are available
* server-side price is valid

If invalid:

do not allow checkout.

Show a useful explanation.

---

# 86. ORDER SNAPSHOT

Order must contain immutable information:

* product name
* product variant
* price
* quantity
* design snapshot
* print configuration
* shipping
* payment information
* production metadata

Future changes to the product must not alter historical orders.

---

# 87. ANALYTICS

Implement meaningful analytics:

* total sales
* orders
* average order value
* best-selling products
* best-selling sizes
* best-selling colors
* custom vs ready-made sales
* revenue over time
* order status distribution
* inventory performance

Do not create meaningless decorative analytics.

---

# 88. SEED DATA

Create realistic development seed data.

At minimum:

```text
T-Shirts
Oversized T-Shirts
Hoodies
Sweatshirts
Accessories
```

Create multiple:

* products
* colors
* sizes
* variants
* prices
* images
* categories

Use AMD.

Do not use random nonsense product names.

Use realistic Darknight-style Armenian/English product naming.

---

# 89. CONTENT DIRECTION

Avoid lorem ipsum.

Avoid generic copy such as:

```text
Discover our amazing products.
Shop now and experience quality.
```

Instead use concise fashion-oriented copy.

Possible language direction:

```text
WEAR YOUR IDEA.
```

```text
ՍՏԵՂԾԻՐ ՔՈ ԴԻԶԱՅՆԸ
```

```text
NOT MADE FOR EVERYONE.
```

```text
YOUR IDEA.
YOUR FORM.
YOUR NIGHT.
```

Copy should be short.

Do not fill the website with unnecessary paragraphs.

---

# 90. ANIMATION SYSTEM

Create a coherent motion language.

Define:

```text
instant
fast
normal
slow
dramatic
```

Use motion for:

* navigation
* page transitions
* product images
* typography
* CTA
* cards
* modals
* drawers
* cart
* design saving
* uploads
* customizer objects

Prefer:

* opacity
* transform
* clip-path
* scale
* position
* subtle blur where useful

Avoid expensive continuous effects.

---

# 91. MOTION PRINCIPLES

Animation must:

1. communicate state
2. establish hierarchy
3. guide attention
4. make interaction feel tactile
5. reinforce brand identity

Animation must NOT:

* delay users
* hide content
* block buttons
* create nausea
* create unnecessary bouncing
* constantly move everything
* reduce accessibility

Respect:

```text
prefers-reduced-motion
```

---

# 92. PREMIUM INTERACTION DETAILS

Pay attention to tiny details.

Examples:

* button text transitions
* underline animations
* image crop transitions
* smooth color swatches
* active filter states
* elegant dropdowns
* menu easing
* cart count animation
* saved state feedback
* skeleton loading
* hover image scaling
* sticky header behavior
* scroll-aware navigation
* focus states
* keyboard navigation

The difference between an average website and a premium website is often these details.

---

# 93. NO EXCESSIVE EFFECTS

Important:

Do not try to make the site impressive by adding effects everywhere.

Avoid:

```text
glow + gradient + blur + animation + particles
```

on every section.

Instead use:

```text
Typography
+
Photography
+
Spacing
+
Composition
+
Motion
```

as the primary design tools.

---

# 94. ACCESSIBILITY

Implement:

* semantic HTML
* keyboard navigation
* visible focus
* proper labels
* accessible buttons
* accessible dialogs
* alt text
* contrast
* reduced motion
* touch target sizes

Do not sacrifice accessibility for aesthetics.

---

# 95. RESPONSIVE CUSTOMIZER

Test the customizer specifically at:

```text
320px
375px
390px
430px
768px
1024px
1280px
1440px
```

Test:

* touch
* portrait
* landscape
* keyboard
* zoom
* object selection
* bottom sheets
* sticky price
* upload
* front/back switching

---

# 96. TESTING

Critical authentication tests:

* register
* login
* logout
* refresh
* unauthorized admin
* forbidden role

Product tests:

* list
* detail
* search
* filtering
* sorting
* stock

Customizer tests:

* create design
* upload PNG
* upload SVG
* add text
* Armenian text
* save
* load
* front/back
* move
* resize
* rotate
* undo
* redo
* print area validation
* price calculation

Cart tests:

* add normal product
* add custom product
* update quantity
* remove item

Order tests:

* create order
* price validation
* inventory reservation
* snapshot creation
* status transitions

Export tests:

* PNG
* SVG
* PDF
* vector reconstruction
* dimensions
* DPI
* missing asset validation

Admin tests:

* authorization
* orders
* products
* inventory
* production
* exports

---

# 97. FINAL UX AUDIT

Before declaring completion, inspect every page.

Ask:

```text
Does it look like a real fashion brand?

Does it look premium?

Does it feel intentional?

Does it look different from a generic shop?

Does mobile feel designed independently?

Can the customer actually buy something?

Can the customer actually create a design?

Can the customer upload SVG?

Can Armenian text be used?

Can front and back designs be created?

Can the customer save the design?

Can the customer return later?

Does the backend validate the design?

Does the backend calculate the price?

Can the customer checkout?

Can the customer track the order?

Can admin receive the order?

Can admin inspect the design?

Can admin download production files?

Can admin update production status?

Can customer see updated status?

Can production reconstruct the design?

Are exports 300 DPI?

Are vector objects preserved?

Is the UI theme independent from artwork?

Can unauthorized users access admin APIs?

Are there dead buttons?

Are there broken routes?

Are there console errors?

Are there TypeScript errors?

Are there database errors?

Are loading states implemented?

Are error states implemented?

Are empty states implemented?

Is animation performant?

Does reduced-motion work?
```

If any answer is NO:

**FIX IT BEFORE COMPLETION.**

---

# 98. IMPLEMENTATION ORDER

Follow this implementation order unless the existing architecture requires a safer variation:

```text
PHASE 1
Complete repository audit

PHASE 2
Architecture plan

PHASE 3
Design system + tokens

PHASE 4
Premium global layout

PHASE 5
MongoDB + Mongoose foundation

PHASE 6
Authentication + authorization

PHASE 7
Products + categories + variants

PHASE 8
Catalog

PHASE 9
Product detail

PHASE 10
Customizer foundation

PHASE 11
Canvas engine

PHASE 12
Garment mockups

PHASE 13
Image + SVG upload

PHASE 14
Text + font system

PHASE 15
Layers + properties

PHASE 16
Front/back architecture

PHASE 17
Undo/redo

PHASE 18
Design persistence

PHASE 19
Server-side pricing

PHASE 20
Cart

PHASE 21
Checkout

PHASE 22
Orders

PHASE 23
Inventory

PHASE 24
Payment abstraction

PHASE 25
Delivery

PHASE 26
Customer account

PHASE 27
Admin

PHASE 28
Production workflow

PHASE 29
Export engine

PHASE 30
PNG/SVG/PDF generation

PHASE 31
Illustrator-compatible export architecture

PHASE 32
Analytics

PHASE 33
SEO

PHASE 34
Security hardening

PHASE 35
Performance optimization

PHASE 36
Responsive/mobile refinement

PHASE 37
Animation/motion refinement

PHASE 38
Testing

PHASE 39
Full UX audit

PHASE 40
Final production audit
```

---

# 99. CRITICAL AI CODING AGENT RULES

DO NOT:

* stop after architecture
* only create schemas
* only create UI
* create fake APIs
* create fake buttons
* create placeholder exports
* create fake `.ai`
* use frontend-only order logic
* use localStorage as the authoritative order database
* ignore backend authorization
* replace working components unnecessarily
* simplify the customizer
* ask unnecessary questions

When ambiguity exists:

1. choose the most production-appropriate solution
2. keep architecture extensible
3. preserve existing functionality
4. document important assumptions
5. continue implementation

If an external service cannot be connected:

* implement the real abstraction
* implement a development adapter
* make credentials configurable
* never fake successful production behavior

---

# 100. DEFINITION OF DONE

A new user must be able to complete this entire flow:

```text
OPEN DARKNIGHT.AM
        ↓
Experience premium homepage
        ↓
Browse collection
        ↓
Choose product
        ↓
Choose garment color
        ↓
Click CREATE DESIGN
        ↓
Open professional customizer
        ↓
Upload PNG
        ↓
Upload SVG
        ↓
Add Armenian text
        ↓
Choose font
        ↓
Move artwork
        ↓
Resize
        ↓
Rotate
        ↓
Create FRONT design
        ↓
Switch BACK
        ↓
Create BACK design
        ↓
Switch Light/Dark UI
        ↓
Artwork remains unchanged
        ↓
Save design
        ↓
See server-backed price
        ↓
Add to cart
        ↓
Checkout
        ↓
Enter Armenian delivery address
        ↓
Choose payment method
        ↓
Create order
        ↓
Receive DN order number
        ↓
Track order
        ↓
ADMIN receives order
        ↓
ADMIN opens order
        ↓
ADMIN views design
        ↓
ADMIN views FRONT/BACK
        ↓
Production export jobs run
        ↓
300 DPI files generated
        ↓
PNG generated
        ↓
SVG generated
        ↓
PDF generated
        ↓
Illustrator-compatible vector output generated
        ↓
Production validation passes
        ↓
ADMIN downloads files
        ↓
ADMIN changes production status
        ↓
CUSTOMER sees updated status
```

Every step must actually work.

---

# 101. FINAL VISUAL QUALITY BAR

The final website should feel like:

# A PREMIUM ARMENIAN STREETWEAR BRAND

*

# A PROFESSIONAL CUSTOM DESIGN STUDIO

*

# A REAL E-COMMERCE PLATFORM

*

# A PRINT PRODUCTION SYSTEM

It should feel:

**bold**

**dark**

**artistic**

**premium**

**editorial**

**modern**

**experimental**

**culturally relevant**

**technically polished**

**fast**

**responsive**

**alive**

But never:

**generic**

**cheap**

**template-like**

**childish**

**over-designed**

**AI-generated-looking**

**ordinary online shop**

---

# 102. THE MOST IMPORTANT DESIGN PRINCIPLE

Do not ask:

> "How do I make this look like a nice online store?"

Ask:

> "How would a serious Armenian streetwear brand build its own digital world?"

The website is not merely a place where products are listed.

It is a **brand experience**.

The shop is part of the experience.

The customizer is part of the experience.

The production system is part of the product.

The animation is part of the identity.

The typography is part of the identity.

The interaction design is part of the identity.

Everything must feel like it belongs to one coherent system.

---

# 103. FINAL COMMAND

Now inspect the existing repository.

Do not rebuild blindly.

Understand what already exists.

Keep what is good.

Fix what is broken.

Replace only what is necessary.

Implement the missing architecture.

Upgrade the visual system dramatically.

Make the public website feel like a premium fashion/editorial experience rather than a conventional shop.

Make the customizer feel like a professional design application.

Make MongoDB the authoritative database.

Make the backend authoritative for security, pricing, inventory and orders.

Make the design JSON the source of truth.

Preserve vectors whenever possible.

Build the 300 DPI production pipeline.

Build the modular export engine.

Never fake an AI file.

Build real order snapshots.

Build real admin production workflow.

Build real mobile UX.

Build real animations and microinteractions.

Optimize everything.

Test everything.

Audit everything.

Do not stop at a prototype.

Do not stop at UI.

Do not stop at architecture.

Actually implement the complete system.

The final product must be something that could realistically receive:

**real customers, real money, real uploaded artwork, real clothing orders and real print production tomorrow.**

---

# 104. ABSOLUTE MOBILE-FIRST REQUIREMENT — MANDATORY

MOBILE-FIRST IS NOT OPTIONAL.

The entire DARKNIGHT.AM platform MUST be designed, implemented, tested and optimized with a MOBILE-FIRST approach.

This is a HARD REQUIREMENT.

Do NOT build desktop first and then "make it responsive".

The implementation process must start from the smallest supported mobile viewport and progressively enhance the experience for larger screens.

Required baseline:

```text
320px
375px
390px
430px
```

Then progressively support:

```text
768px
834px
1024px
1280px
1440px
1920px+
```

---

## MOBILE IS THE PRIMARY EXPERIENCE

Treat mobile as the primary product experience.

Desktop is an enhancement of the mobile experience — NOT the other way around.

Every feature must be usable and polished on mobile BEFORE considering the feature complete.

A feature that works perfectly on desktop but is awkward, broken, cramped or difficult to use on mobile is considered:

# NOT DONE

---

## MOBILE-FIRST DEVELOPMENT RULES

For every component and page:

1. Start with mobile layout.
2. Start with mobile spacing.
3. Start with mobile typography.
4. Start with mobile navigation.
5. Start with mobile interactions.
6. Start with mobile touch targets.
7. Start with mobile performance.
8. Then progressively enhance for tablet.
9. Then progressively enhance for desktop.

Do NOT create a desktop layout and simply stack elements for mobile.

---

## MOBILE-FIRST CSS

Use mobile-first responsive CSS.

Base styles must target mobile.

Use media queries/breakpoints to enhance larger screens.

Do NOT make desktop styles the base and override hundreds of properties for mobile.

Keep responsive logic clean and maintainable.

---

# 105. MOBILE UX IS A SEPARATE DESIGN SYSTEM

Mobile must have its own interaction decisions.

Do not simply shrink:

- desktop navigation
- desktop product grids
- desktop customizer
- desktop filters
- desktop tables
- desktop admin
- desktop checkout

Instead, redesign interaction patterns where necessary.

Examples:

Desktop:

```text
Sidebar
```

Mobile:

```text
Bottom Sheet
```

Desktop:

```text
Horizontal Toolbar
```

Mobile:

```text
Bottom Tool Dock
```

Desktop:

```text
Multi-column checkout
```

Mobile:

```text
Single-column progressive checkout
```

Desktop:

```text
Large admin table
```

Mobile:

```text
Order cards / expandable rows
```

---

# 106. MOBILE NAVIGATION

Mobile navigation must be intentionally designed.

Use:

- compact header
- strong logo presence
- menu button
- cart indicator
- account access where appropriate
- animated menu drawer
- large touch targets
- clear hierarchy

Menu should open as a polished full-screen or near-full-screen navigation experience where appropriate.

Do not use tiny dropdown menus designed for desktop.

Navigation must remain usable with one hand.

---

# 107. MOBILE TOUCH REQUIREMENTS

All interactive controls must be comfortable for touch.

Minimum target:

```text
44 × 44px
```

Prefer larger targets for primary actions.

Avoid:

- tiny icon buttons
- tiny close buttons
- cramped filters
- tiny text links
- controls positioned too close together

Important actions must be reachable without precision tapping.

---

# 108. MOBILE PRODUCT EXPERIENCE

Product cards must be redesigned for mobile.

Do not simply reduce desktop cards.

Support:

- swipe-friendly product galleries
- large product imagery
- readable product information
- easy variant selection
- large color swatches
- easy size selection
- sticky purchase action where appropriate

Product detail must prioritize:

```text
IMAGE
↓
PRODUCT
↓
PRICE
↓
OPTIONS
↓
CUSTOMIZE
↓
ADD TO CART
```

Avoid forcing users to scroll through unnecessary information before purchase.

---

# 109. MOBILE CUSTOMIZER — HIGHEST PRIORITY

The customizer must be fully mobile-first.

This is one of the most important requirements of the entire project.

Do NOT simply scale down the desktop editor.

Mobile customizer must be designed as a touch-first design application.

Recommended structure:

```text
┌─────────────────────────────┐
│ ←  PRODUCT   SAVE   ⋯       │
├─────────────────────────────┤
│                             │
│                             │
│       GARMENT CANVAS        │
│                             │
│                             │
│                             │
├─────────────────────────────┤
│  Upload  Text  Elements     │
│  Layers  Undo  Redo         │
├─────────────────────────────┤
│      PRICE / ADD TO CART    │
└─────────────────────────────┘
```

The exact design can evolve, but the interaction must remain touch-first.

---

# 110. MOBILE CANVAS GESTURES

Support:

- one-finger drag
- pinch-to-zoom
- two-finger pan where appropriate
- tap to select
- double tap where useful
- touch resize handles
- touch rotation
- object repositioning
- front/back switching

Gestures must not conflict with page scrolling.

The canvas must correctly capture gestures while the surrounding page remains usable.

---

# 111. MOBILE CUSTOMIZER CONTROLS

Do NOT permanently display a giant desktop properties sidebar.

Instead use:

```text
Bottom Dock
+
Bottom Sheets
+
Contextual Controls
```

For example:

```text
Tap object
↓
Context toolbar appears

Tap "Edit"
↓
Bottom sheet opens

Position
Size
Rotation
Opacity
Color
Typography
Layers
```

This preserves canvas space.

---

# 112. MOBILE CUSTOMIZER PURCHASE BAR

The purchase action should remain easy to reach.

Use a sticky bottom purchase bar when appropriate:

```text
┌─────────────────────────────┐
│  24,000 AMD   ADD TO CART   │
└─────────────────────────────┘
```

It must respect:

- iOS safe areas
- Android navigation areas
- keyboard
- bottom sheets
- browser chrome

Do not cover important canvas content.

---

# 113. MOBILE UPLOAD EXPERIENCE

Uploading artwork must be optimized for mobile.

Support:

- camera/gallery where available
- file picker
- drag/drop where supported
- upload progress
- image preview
- compression/optimization where appropriate
- retry
- error state

The user should never need to understand technical file management.

---

# 114. MOBILE CHECKOUT

Checkout must be optimized for mobile.

Use:

- single-column layout
- large inputs
- appropriate keyboard types
- phone keyboard for phone number
- email keyboard for email
- autocomplete where appropriate
- clear validation
- sticky summary/action where useful

Do not use tiny desktop-style forms.

---

# 115. MOBILE ADMIN

Admin must also be mobile-first.

Do not assume administrators only use desktop.

Admin mobile experience must support:

- orders
- order detail
- status changes
- product inspection
- production status
- inventory checks
- design previews
- export status

Tables must transform into:

```text
Cards
Expandable Rows
Bottom Sheets
```

where necessary.

---

# 116. MOBILE PERFORMANCE

Mobile performance is a first-class requirement.

Optimize specifically for slower devices and mobile networks.

Prioritize:

- small initial JS bundle
- route-based code splitting
- lazy loading
- responsive images
- optimized WebP/AVIF where appropriate
- minimal unnecessary JavaScript
- canvas optimization
- debounced operations
- efficient state updates
- avoiding expensive re-renders
- avoiding unnecessary animations

Do not load the entire customizer engine on pages that do not need it.

---

# 117. MOBILE NETWORK CONDITIONS

Assume users may have:

- slow 3G
- unstable 4G
- limited bandwidth
- high latency

Important UI should become interactive as quickly as possible.

Use:

- skeleton states
- progressive loading
- optimistic UI where safe
- retry mechanisms
- cached server data
- graceful network failure

Never assume a fast Wi-Fi connection.

---

# 118. MOBILE TYPOGRAPHY

Typography must be designed specifically for mobile.

Avoid:

- oversized text that destroys layout
- tiny metadata
- long unbroken lines
- poor Armenian line wrapping
- buttons with overflowing text

Test Armenian typography at:

```text
320px
375px
390px
430px
```

Pay special attention to:

- Armenian glyph rendering
- line-height
- letter spacing
- mixed Armenian/English text
- numbers
- buttons
- headings

---

# 119. MOBILE ANIMATIONS

Animations must remain beautiful on mobile but lighter than desktop where necessary.

Use:

- transform
- opacity
- clip-path carefully
- short transitions
- intentional reveals

Avoid heavy:

- continuous particle systems
- expensive blur
- massive parallax
- excessive WebGL
- constant background animations

Respect:

```text
prefers-reduced-motion
```

and consider device capability.

---

# 120. MOBILE TESTING IS MANDATORY

Before declaring ANY feature complete, test it at:

```text
320 × 568
375 × 667
390 × 844
430 × 932
768 × 1024
```

Test:

- navigation
- homepage
- product listing
- product detail
- filters
- cart
- checkout
- authentication
- customizer
- upload
- SVG
- Armenian text
- front/back
- save design
- order creation
- tracking
- account
- admin
- production
- export

---

# 121. MOBILE-FIRST DEFINITION OF DONE

A page is NOT complete unless:

- [ ] It works at 320px
- [ ] It works at 375px
- [ ] It works at 390px
- [ ] It works at 430px
- [ ] Touch interactions work
- [ ] No horizontal overflow exists
- [ ] Text does not clip
- [ ] Buttons are touch-friendly
- [ ] Images are optimized
- [ ] Loading states exist
- [ ] Error states exist
- [ ] Keyboard behavior is correct
- [ ] Safe areas are respected
- [ ] Animations remain performant
- [ ] Accessibility remains usable

Only after these pass should desktop refinement be considered complete.

---

# 122. FINAL MOBILE-FIRST COMMAND

MOBILE-FIRST IS A HARD PRODUCT REQUIREMENT.

Do not treat responsiveness as a final QA step.

Do not build desktop first.

Do not create a desktop UI and then stack it vertically.

Design the entire DARKNIGHT.AM experience from the smallest mobile viewport upward.

The final experience must feel:

# MOBILE-FIRST

# TOUCH-FIRST

# FAST

# PREMIUM

# EDITORIAL

# RESPONSIVE

# PRODUCTION-READY

Desktop should feel like the expanded, enhanced version of the same product — never the original product squeezed into mobile.

---

# MANDATORY OVERRIDE — EXECUTION PRIORITY

The requirements in Sections 104–122 are HARD REQUIREMENTS and MUST be treated as an implementation gate, not as optional design guidance.

If any conflict appears between an existing desktop-first implementation and these mobile-first requirements:

**THE MOBILE-FIRST REQUIREMENTS WIN.**

Before marking the project complete, verify that the implementation process itself followed mobile-first principles, not merely that the final desktop and mobile screenshots appear responsive.

A responsive desktop layout is NOT sufficient.

A stacked desktop layout is NOT sufficient.

A mobile viewport with hidden desktop controls is NOT sufficient.

The mobile experience must be intentionally designed, touch-first, performant, accessible, polished and production-ready.

**MOBILE-FIRST MUST BE THE DEFAULT IMPLEMENTATION STRATEGY FOR THE ENTIRE DARKNIGHT.AM PLATFORM.**

