# DARKNIGHT.AM — Design system

Armenian streetwear and custom-print store. Mode: **Persuade** on the storefront, **Operate** in the studio and admin.
Format follows the sections used in the awesome-design-md library (tokens, type, layout, depth, components, do/don't, responsive); no brand identity is borrowed.
Source of truth: `web/src/styles/tokens.css`. Components never hard-code colour, radius, motion or z-index.

## Overview
A light, photographic, price-forward storefront with one accent. Garments and clothing photography do the visual work; the interface stays quiet and mostly square-edged. Dark theme is the same system with the surface stack inverted (`[data-theme]`); light is the default.
Garment and artwork colour come from product data and the design document, never from UI tokens, so switching theme cannot change what is printed.

## Colors
| Token | Light | Role |
|---|---|---|
| `--bg` / `--bg-deep` | #f6f3ee / #ece8e0 | page ground / alternate band |
| `--surface` | #ffffff | cards, modal, inputs |
| `--text` / `--text-secondary` / `--text-muted` | #111110 / #55534e / #86837c | primary, body, meta |
| `--line` / `--line-strong` / `--line-faint` | #ddd9d0 / #bdb8ac / #e7e4dc | hairlines |
| `--brand-signal` | #d7263d | the single accent: eyebrows, step numbers, active underline |
| `--action-bg` / `--action-fg` | ink / bone | primary button (inverts in dark) |
Rules: accent is used sparingly; never violet; success/warn/danger use `--ok`, `--warn`, `--danger` only for feedback. Text on photographs sits on a dark scrim (hero, tiles, CTA band).

## Typography
- Display: Anton (+ Noto Sans Armenian Black fallback), uppercase, `--tracking-display`.
- Body/UI: Noto Sans Armenian, so Armenian and Latin share one face and metrics.
- Scale: fluid `--step--2` … `--step-7`. Headings (`.sf-h2`) are `--step-4`, hero `--step-6`, buttons `--step--1` bold uppercase with `--tracking-wide`.
- Armenian copy is longer than English: never size a container to the English string.

## Layout
- Spacing is a 4px-based scale `--space-1…10`; section rhythm `--section-y`; container `.shell` with `--gutter`, max `--max-width`.
- Photographic cards are 4:5 (`aspect-ratio: 4 / 5`), the same ratio as studio bases (1000:1150).
- One idea per band: hero, category tiles, printable products, how to order, bestsellers, why us, closing CTA.

## Elevation & shapes
Structure comes from hairlines, not shadows. Radius scale: `--radius-1` 2px (buttons), `--radius-2` 4px (cards, tiles, modal), `--radius-pill` only for tabs/chips. Shadows (`--shadow-1…3`) are reserved for overlays.
Z-order via `--z-header/-drawer/-sheet/-modal/-toast`.

## Components
- **Button** `.btn`: `--primary` (ink on bone), `--ghost` (hairline), `--danger`; min height `--touch` 44px; one primary per band.
- **Product tile** `.sf-product`: photo, name, price (`.numeric`), a "Design" button for printable garments. Hover lifts 2px and zooms the photo 1.03.
- **Category tile** `.sf-tile`: full-bleed photo, name on a bottom scrim.
- **Audience tabs** `.sf-tabs`: pills, `aria-current` marks the active one; state lives in the URL.
- **Announcement bar** `.sf-announce`: ink on bone, content-managed.
- **Confirm modal** `.modal` via `confirmDialog()`: replaces native `confirm`; focus moves to confirm, Esc and backdrop cancel, destructive actions use `--danger`.
- **Toasts** via `toast.*`: success 4s, errors 7s.
- **Studio stage**: real garment-only photograph at 1000:1150; the print rectangle is positioned per colourway in percentages and keeps the production aspect ratio.

## Content model
Storefront copy and imagery are data (`site-content` setting, bilingual `{hy,en}`), edited in Admin → Content: announcement, hero banners, category tiles, steps, benefits, closing CTA, contact, free pages at `/p/:slug`. Page bodies render through a safe mini-markdown (`##`, `-`, `1.`), never raw HTML.

## Do
- Use real photographs of garments; studio images show clothing only, no people.
- Reference tokens only; add a token before adding a one-off value.
- Give every control a visible hover, a focus ring and a pressed state; respect `prefers-reduced-motion`.
- Keep Armenian first-class: set `lang`, test long strings.

## Don't
- No SVG-drawn garments, no violet, no gradient text, no more than one accent.
- No native `alert/confirm/prompt`.
- No `dangerouslySetInnerHTML` for admin-authored text.
- Don't print on a side the admin has not enabled; the server rejects it.

## Responsive
Mobile-first. Grids use `auto-fit/auto-fill` minmax tracks (220–230px); the hero shrinks to content height; sub-navigation scrolls horizontally; touch targets ≥ 44px. Playwright checks that the home page has no horizontal overflow at 412px.
