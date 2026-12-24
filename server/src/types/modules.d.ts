/**
 * Ambient declarations for dependencies that ship without their own types.
 */

declare module 'svg-to-pdfkit' {
  import type PDFDocument from 'pdfkit'

  interface SVGtoPDFOptions {
    width?: number
    height?: number
    preserveAspectRatio?: string
    useCSS?: boolean
    fontCallback?: (family: string, bold: boolean, italic: boolean) => string
    assumePt?: boolean
    precision?: number
    warningCallback?: (warning: string) => void
    colorCallback?: (color: [number[], number] | null, raw: string) => [number[], number]
  }

  function SVGtoPDF(
    doc: typeof PDFDocument.prototype,
    svg: string,
    x?: number,
    y?: number,
    options?: SVGtoPDFOptions,
  ): void

  export = SVGtoPDF
}
