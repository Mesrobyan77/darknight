/**
 * The free storage plan takes files of up to 10 MB, while a phone's photograph, a cut-out or a print
 * file is often larger. Such a file is kept as pieces under names of their own, and under its name
 * stands a note saying how many there are. Not a byte of it is changed.
 */
export const PART_BYTES = 9 * 1024 * 1024
const MARK = 'HAGNEM-PARTS '

export const split = (body: Buffer): Buffer[] => {
  const parts: Buffer[] = []
  for (let at = 0; at < body.length; at += PART_BYTES) parts.push(body.subarray(at, at + PART_BYTES))
  return parts
}
export const noteFor = (parts: number, size: number) => Buffer.from(MARK + parts + ' ' + size)
export const partKey = (key: string, n: number) => key + '.part' + n

/** How many pieces there are, when this is such a note and not a file of its own. */
export function readNote(body: Buffer): { parts: number; size: number } | null {
  if (body.length > 64 || !body.subarray(0, MARK.length).equals(Buffer.from(MARK))) return null
  const [parts, size] = body.subarray(MARK.length).toString().split(' ').map(Number)
  return parts > 0 && size > 0 ? { parts, size } : null
}
