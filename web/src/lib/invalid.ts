import { toast } from '../store/toast'

/**
 * What a form refuses is said in the language of the page. Left to itself the browser says it in its own
 * language, which for an Armenian shop is English or Russian, and without the name of the field.
 */
export function speakForForms(): void {
  let told = false
  document.addEventListener(
    'invalid',
    (event) => {
      event.preventDefault()
      // A form reports every wrong field at once, from the top: the first is enough to go on with.
      if (told) return
      told = true
      setTimeout(() => (told = false))

      const field = event.target as HTMLInputElement
      const isHy = document.documentElement.lang !== 'en'
      const name = (field.closest('label')?.querySelector('.field__label')?.textContent ?? field.getAttribute('aria-label') ?? '').replace('*', '').trim()
      toast.error((name ? '«' + name + '». ' : '') + reason(field, isHy))
      field.focus()
    },
    true,
  )
}

function reason(field: HTMLInputElement, isHy: boolean): string {
  const v = field.validity
  if (v.valueMissing) return isHy ? 'Պարտադիր դաշտ է, լրացրու։' : 'This field is needed.'
  if (v.rangeUnderflow) return isHy ? 'Ամենաքիչը ' + field.min + '։' : 'At least ' + field.min + '.'
  if (v.rangeOverflow) return isHy ? 'Ամենաշատը ' + field.max + '։' : 'At most ' + field.max + '.'
  if (v.tooShort) return isHy ? 'Առնվազն ' + field.minLength + ' նիշ։' : 'At least ' + field.minLength + ' characters.'
  if (v.badInput) return isHy ? 'Գրիր թվով։' : 'Type a number.'
  if (v.stepMismatch) return isHy ? 'Գրիր ամբողջ թիվ։' : 'Type a whole number.'
  if (v.typeMismatch && field.type === 'email') return isHy ? 'Էլ. հասցեն ճիշտ չէ. օրինակ՝ name@mail.am' : 'This is not an email address.'
  return isHy ? 'Այսպես չի կարելի լրացնել։' : 'This cannot be accepted.'
}
