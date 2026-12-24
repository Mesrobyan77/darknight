import { JSDOM } from 'jsdom'
import createDOMPurify from 'dompurify'
import { badRequest } from './errors.js'

const window = new JSDOM('').window
const DOMPurify = createDOMPurify(window as unknown as Window & typeof globalThis)

// A gradient may borrow its colours from another one in the same file; nothing else may be linked.
DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
  if ((data.attrName === 'href' || data.attrName === 'xlink:href') && !/^#[\w.-]+$/.test(data.attrValue)) data.keepAttr = false
})

/**
 * Sanitizes untrusted SVG before it is stored or rendered.
 *
 * Uploaded SVG is active content: it can carry scripts, event handlers, external
 * references and entity expansions. We strip everything that is not drawing instructions,
 * which keeps the artwork as true vector data while removing the attack surface.
 */
export function sanitizeSvg(source: string): string {
  if (source.length > 4 * 1024 * 1024) {
    throw badRequest('SVG source is too large to process safely (limit 4 MB of markup).')
  }

  const clean = DOMPurify.sanitize(source, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'audio', 'video', 'animate', 'set', 'handler'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover'],
    ADD_ATTR: ['viewBox', 'preserveAspectRatio'],
    KEEP_CONTENT: false,
  })

  if (!clean.trim() || !/<svg[\s>]/i.test(clean)) {
    throw badRequest('The uploaded file did not contain usable SVG artwork after sanitization.')
  }
  return clean
}

const PAINT = /^(fill|stroke|opacity|color$|font|text-anchor|letter-spacing|clip-|mask$|stop-|display$|visibility$|paint-order$|mix-blend-mode$)/

/** How strongly a simple selector binds: ids over classes over tags. */
const weight = (selector: string) =>
  (selector.match(/#/g)?.length ?? 0) * 100 + (selector.match(/[.[:]/g)?.length ?? 0) * 10 + (/^[a-z]/i.test(selector) ? 1 : 0)

const byHref = (svg: Element, el: Element): Element | null => {
  const id = (el.getAttribute('href') ?? el.getAttribute('xlink:href'))?.slice(1)
  return id ? ([...svg.querySelectorAll('[id]')].find((x) => x.id === id) ?? null) : null
}

/**
 * Turns an uploaded vector into a piece that can sit inside a bigger drawing unchanged.
 *
 * Its stylesheet becomes plain attributes, because print programs ignore it and two logos
 * often share class names; its ids get a prefix for the same reason; and what was written
 * on its outer <svg> (colours, an offset viewBox) moves to a group. Fits `w` by `h`.
 */
export function inlineSvg(markup: string, prefix: string, w: number, h: number): string {
  const { document, XMLSerializer } = new JSDOM('<!DOCTYPE html><body>' + markup).window
  const svg = document.querySelector('svg')
  if (!svg) return ''

  const rules: Array<{ selector: string; style: CSSStyleDeclaration }> = []
  for (const source of [...svg.querySelectorAll('style')]) {
    const sheet = document.createElement('style')
    sheet.textContent = source.textContent
    document.head.append(sheet)
    for (const rule of [...(sheet.sheet?.cssRules ?? [])] as CSSStyleRule[]) {
      for (const selector of rule.selectorText?.split(',') ?? []) rules.push({ selector: selector.trim(), style: rule.style })
    }
    source.remove()
  }
  rules.sort((a, b) => weight(a.selector) - weight(b.selector))
  const all = [svg, ...svg.querySelectorAll('*')]
  for (const { selector, style } of rules) {
    for (const el of all) {
      try {
        if (!el.matches(selector)) continue
      } catch {
        break
      }
      for (const name of Array.from(style)) if (PAINT.test(name)) el.setAttribute(name, style.getPropertyValue(name))
    }
  }

  // Not every print program follows a gradient that borrows from another, so each gets its own copy.
  for (const gradient of svg.querySelectorAll('linearGradient, radialGradient')) {
    const seen = new Set<Element>([gradient])
    let from: Element | null = gradient
    while ((from = byHref(svg, from)) && !seen.has(from)) {
      seen.add(from)
      if (!gradient.querySelector('stop')) gradient.append(...[...from.children].map((stop) => stop.cloneNode(true)))
      for (const attr of [...from.attributes]) if (attr.name !== 'id' && !/href$/.test(attr.name) && !gradient.hasAttribute(attr.name)) gradient.setAttribute(attr.name, attr.value)
    }
  }
  for (const gradient of svg.querySelectorAll('linearGradient, radialGradient')) for (const name of ['href', 'xlink:href']) gradient.removeAttribute(name)

  const ids = new Set(all.map((el) => el.id).filter(Boolean))
  for (const el of all) {
    for (const attr of [...el.attributes]) {
      if (attr.name === 'id') attr.value = prefix + attr.value
      else if (/href$/.test(attr.name)) attr.value = attr.value.replace(/^#(.+)$/, (all, id) => (ids.has(id) ? '#' + prefix + id : all))
      else if (attr.value.includes('url(')) attr.value = attr.value.replace(/url\(\s*["']?#([^"')\s]+)["']?\s*\)/g, (all, id) => (ids.has(id) ? 'url(#' + prefix + id + ')' : all))
    }
  }

  const { width, height, viewBox } = readSvgDimensions(markup)
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  for (const attr of [...svg.attributes]) if (attr.name === 'style' || PAINT.test(attr.name)) group.setAttribute(attr.name, attr.value)
  group.setAttribute('transform', `scale(${w / width} ${h / height}) translate(${-(viewBox?.[0] ?? 0)} ${-(viewBox?.[1] ?? 0)})`)
  group.append(...svg.childNodes)
  return new XMLSerializer().serializeToString(group)
}

export interface SvgDimensions {
  width: number
  height: number
  viewBox?: [number, number, number, number]
}

/** Extracts drawing dimensions, preferring viewBox so the artwork scales without distortion. */
export function readSvgDimensions(markup: string): SvgDimensions {
  const viewBoxMatch = markup.match(/viewBox\s*=\s*["']([^"']+)["']/i)
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
      return { width: parts[2], height: parts[3], viewBox: [parts[0], parts[1], parts[2], parts[3]] }
    }
  }

  const widthMatch = markup.match(/\bwidth\s*=\s*["']([0-9.]+)(?:px)?["']/i)
  const heightMatch = markup.match(/\bheight\s*=\s*["']([0-9.]+)(?:px)?["']/i)
  const dim = (m: RegExpMatchArray | null): number | null => (m ? Number(m[1]) : null)
  const w = dim(widthMatch)
  const h = dim(heightMatch)
  if (w && h && w > 0 && h > 0) return { width: w, height: h }

  // A vector without intrinsic size still scales cleanly; fall back to a square unit box.
  return { width: 1000, height: 1000 }
}

/** Collects the distinct fill colours in the artwork so the editor can offer recolouring. */
export function extractSvgColors(markup: string): string[] {
  const colors = new Set<string>()
  for (const m of markup.matchAll(/fill\s*[=:]\s*["']?(#[0-9a-fA-F]{3,8})/g)) colors.add(m[1].toLowerCase())
  for (const m of markup.matchAll(/stroke\s*[=:]\s*["']?(#[0-9a-fA-F]{3,8})/g)) colors.add(m[1].toLowerCase())
  return [...colors].slice(0, 24)
}
