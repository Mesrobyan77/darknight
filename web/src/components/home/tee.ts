import { createContext, type CSSProperties } from 'react'

/**
 * The shirt the home page draws on, cut out of its photograph, and where a chest print sits on
 * it. Grey is the one the page is meant for; the white one stands in while grey is not on sale,
 * so the page never shows a colour the studio will not open in.
 */
export interface Tee {
  src: string
  w: number
  h: number
  x: number
  y: number
  width: number
}

export const GREY: Tee = { src: '/cutouts/home-tee.webp', w: 774, h: 886, x: 0.5, y: 0.36, width: 0.44 }
export const WHITE: Tee = { src: '/cutouts/tee-white-front.webp', w: 774, h: 914, x: 0.453, y: 0.336, width: 0.5 }

export const TeeContext = createContext<Tee>(GREY)

/** The same numbers for storefront.css. */
export const teeStyle = (tee: Tee) =>
  ({ '--tee-x': tee.x * 100 + '%', '--tee-y': tee.y * 100 + '%', '--tee-w': tee.width * 100 + '%', '--tee-h': tee.h }) as CSSProperties

export const withQuery = (path: string, query: string) => path + (path.includes('?') ? '&' : '?') + query
