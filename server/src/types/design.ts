/**
 * Design object model — the structured, vector-aware source of truth for every design.
 *
 * A design is NEVER stored only as a flattened preview. Every object keeps enough
 * information to be deterministically reconstructed for 300 DPI print production.
 *
 * Coordinate space: all geometry is stored in PRODUCTION pixels (300 DPI). The editor
 * renders a scaled-down view; see `productionScale` in the customizer store.
 */

import type { PlacedRegion } from './production.js'

export type DesignSide = 'front' | 'back'

export type DesignObjectType = 'image' | 'svg' | 'text' | 'shape' | 'path' | 'group'

export type ShapeType = 'rectangle' | 'circle' | 'line' | 'triangle'

export interface BaseDesignObject {
  /** Stable identity — survives save/load, undo/redo and production reconstruction. */
  id: string
  type: DesignObjectType
  name?: string
  x: number
  y: number
  width: number
  height: number
  scaleX: number
  scaleY: number
  rotation: number
  opacity: number
  flipX?: boolean
  flipY?: boolean
  originX?: 'left' | 'center' | 'right'
  originY?: 'top' | 'center' | 'bottom'
  zIndex: number
  locked?: boolean
  hidden?: boolean
  /** The part of the garment the customer put it on; without it, where it lies decides. */
  region?: PlacedRegion
  /** Shared by the artwork of both sleeves while the two are kept alike. */
  pair?: string
}

export interface ImageDesignObject extends BaseDesignObject {
  type: 'image'
  assetId: string
  /** Natural pixel dimensions of the source asset, used for real print-quality analysis. */
  naturalWidth?: number
  /** The same picture before its background was taken away. */
  uncut?: string
  naturalHeight?: number
}

export interface SvgDesignObject extends BaseDesignObject {
  type: 'svg'
  assetId: string
  /** Sanitized inline SVG markup — kept as vector, never rasterized on save. */
  markup?: string
  /** Per-instance colour overrides applied to the vector, keyed by original fill. */
  colorOverrides?: Record<string, string>
}

export interface TextDesignObject extends BaseDesignObject {
  type: 'text'
  text: string
  fontFamily: string
  fontSize: number
  fontWeight: string
  fill: string
  textAlign: 'left' | 'center' | 'right' | 'justify'
  letterSpacing: number
  lineHeight: number
  uppercase?: boolean
  stroke?: string
  strokeWidth?: number
}

export interface ShapeDesignObject extends BaseDesignObject {
  type: 'shape'
  shapeType: ShapeType
  fill: string
  stroke?: string
  strokeWidth?: number
  cornerRadius?: number
}

export interface PathDesignObject extends BaseDesignObject {
  type: 'path'
  /** SVG path `d` data, preserved as vector. */
  d: string
  fill: string
  stroke?: string
  strokeWidth?: number
}

export interface GroupDesignObject extends BaseDesignObject {
  type: 'group'
  children: DesignObject[]
}

export type DesignObject =
  | ImageDesignObject
  | SvgDesignObject
  | TextDesignObject
  | ShapeDesignObject
  | PathDesignObject
  | GroupDesignObject

export interface DesignSideCanvas {
  /** Production canvas width in pixels at `dpi`. */
  width: number
  height: number
  objects: DesignObject[]
}

export interface DesignCanvas {
  unit: 'PX'
  dpi: number
  front: DesignSideCanvas
  back: DesignSideCanvas
}

export interface PrintConfiguration {
  front: boolean
  back: boolean
}

/** Rectangular printable region, in production pixels, relative to the side canvas. */
export interface PrintArea {
  x: number
  y: number
  width: number
  height: number
  /** Physical print size, used for DPI and print-quality calculations. */
  widthMm: number
  heightMm: number
}
