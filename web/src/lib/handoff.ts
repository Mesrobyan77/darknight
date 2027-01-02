/** A picture chosen on the home page, on its way to the studio. */
let picture: File | null = null

export const hasPicture = () => picture !== null
export const givePicture = (file: File | null) => {
  picture = file
}
/** The same picture made ready; refused when another was chosen, or this one was taken, in the meantime. */
export const changePicture = (from: File, to: File) => {
  if (picture !== from) return false
  picture = to
  return true
}
export const takePicture = () => {
  const file = picture
  picture = null
  return file
}
