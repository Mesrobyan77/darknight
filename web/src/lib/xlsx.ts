/**
 * Writes a small Excel file with no library.
 *
 * Excel rather than CSV: text stays text (a phone that starts with "+" is not a formula), sums stay
 * numbers, and it opens the same whatever separator the computer's language expects.
 */
export type Cell = string | number | Date | null | undefined

export interface Sheet {
  name: string
  columns: Array<{ title: string; width: number }>
  rows: Cell[][]
  /** Written in bold under the table, outside its filter. */
  footer?: Cell[]
}

const escape = (text: string) =>
  text
    // Characters XML does not allow would make Excel refuse the whole file.
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const column = (index: number): string =>
  (index >= 26 ? column(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26))

/** Excel counts days from 1900 and knows no time zones, so the moment is written as Yerevan's clock. */
const serial = (date: Date) => (date.getTime() + 4 * 3_600_000) / 86_400_000 + 25_569

const STYLE = { text: 0, bold: 1, number: 2, date: 3, boldNumber: 4 }

function cell(value: Cell, ref: string, bold: boolean): string {
  if (value === null || value === undefined || value === '') return ''
  if (value instanceof Date) return `<c r="${ref}" s="${STYLE.date}"><v>${serial(value)}</v></c>`
  if (typeof value === 'number') return `<c r="${ref}" s="${bold ? STYLE.boldNumber : STYLE.number}"><v>${value}</v></c>`
  return `<c r="${ref}" s="${bold ? STYLE.bold : STYLE.text}" t="inlineStr"><is><t xml:space="preserve">${escape(value)}</t></is></c>`
}

const row = (cells: Cell[], number: number, bold = false) =>
  `<row r="${number}">${cells.map((value, i) => cell(value, column(i) + number, bold)).join('')}</row>`

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006'

export function xlsx(sheet: Sheet): Blob {
  const last = sheet.rows.length + 1
  const body = [
    row(sheet.columns.map((c) => c.title), 1, true),
    ...sheet.rows.map((cells, i) => row(cells, i + 2)),
    // The empty row between keeps the total out of sorting and filtering.
    ...(sheet.footer ? [row(sheet.footer, last + 2, true)] : []),
  ].join('')

  // Excel insists on this order of the parts of a sheet.
  const worksheet =
    `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${body}</sheetData><autoFilter ref="A1:${column(sheet.columns.length - 1)}${last}"/></worksheet>`

  const font = (bold: string) => `<font>${bold}<sz val="11"/><name val="Calibri"/></font>`
  const xf = (numFmt: number, fontId: number) =>
    `<xf numFmtId="${numFmt}" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`
  const styles =
    `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy\\ hh:mm"/></numFmts>` +
    `<fonts count="2">${font('')}${font('<b/>')}</fonts>` +
    `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
    `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="5">${xf(0, 0)}${xf(0, 1)}${xf(3, 0)}${xf(164, 0)}${xf(3, 1)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

  const type = (part: string, kind: string) =>
    `<Override PartName="${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`

  return zip({
    '[Content_Types].xml':
      `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      type('/xl/workbook.xml', 'sheet.main') + type('/xl/worksheets/sheet1.xml', 'worksheet') + type('/xl/styles.xml', 'styles') + '</Types>',
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="${escape(sheet.name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': worksheet,
  })
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** A zip archive without compression: the files are small text. */
function zip(files: Record<string, string>): Blob {
  const encoder = new TextEncoder()
  const parts: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0

  const record = (fields: Array<[size: 2 | 4, value: number]>) => {
    const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)))
    let at = 0
    for (const [size, value] of fields) {
      if (size === 2) view.setUint16(at, value, true)
      else view.setUint32(at, value, true)
      at += size
    }
    return view.buffer as ArrayBuffer
  }

  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path)
    const data = encoder.encode(text)
    // Version, flags, method (stored), time, date (1 January 1980), checksum, sizes, name length, extra length.
    const common: Array<[2 | 4, number]> = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc32(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]]
    const local = record([[4, 0x04034b50], ...common])
    const central = record([[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]])
    parts.push(local, name, data)
    directory.push(central, name)
    offset += local.byteLength + name.length + data.length
    directorySize += central.byteLength + name.length
  }

  const count = Object.keys(files).length
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, directorySize], [4, offset], [2, 0]])
  return new Blob([...parts, ...directory, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
