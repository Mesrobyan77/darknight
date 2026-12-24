/** Scraps of the shop's coloured paper, thrown once when an order is placed. */
const PAPERS = ['apricot', 'butter', 'pistachio', 'sky', 'rose']

export default function Burst() {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: 30 }, (_, i) => {
        const angle = (i / 30) * Math.PI * 2 + (i % 3) * 0.2
        const far = 110 + ((i * 53) % 130)
        return (
          <i
            key={i}
            style={{
              ['--x' as string]: Math.round(Math.cos(angle) * far) + 'px',
              ['--y' as string]: Math.round(Math.sin(angle) * far * 0.75 - 60) + 'px',
              ['--r' as string]: ((i * 97) % 540) - 270 + 'deg',
              background: 'var(--paper-' + PAPERS[i % PAPERS.length] + ')',
              animationDelay: (i % 5) * 18 + 'ms',
            }}
          />
        )
      })}
    </span>
  )
}
