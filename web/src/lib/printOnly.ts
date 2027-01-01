/** Sends one part of the page to the printer, and nothing around it (`.print-now` in admin.css). */
export function printOnly(node: HTMLElement | null) {
  if (!node) return
  node.classList.add('print-now')
  window.addEventListener('afterprint', () => node.classList.remove('print-now'), { once: true })
  window.print()
}
