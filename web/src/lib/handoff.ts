/** A picture chosen on the home page, on its way to the studio. */
let picture: File | null = null

export const hasPicture = () => picture !== null
export const givePicture = (file: File | null) => {
  picture = file
}
export const takePicture = () => {
  const file = picture
  picture = null
  return file
}
