import { useI18n } from '../../lib/i18n'
import type { SizeChartRow } from '../../lib/types'

/** Garment measurements, shown only once the shop has filled them in. */
export default function SizeChart({ rows }: { rows?: SizeChartRow[] }) {
  const { isHy } = useI18n()
  const cols = (['width', 'length', 'sleeve'] as const).filter((key) => rows?.some((r) => r[key]))
  if (!rows?.length || cols.length === 0) return null
  const names = {
    width: isHy ? 'Լայնք' : 'Width',
    length: isHy ? 'Երկարություն' : 'Length',
    sleeve: isHy ? 'Թև' : 'Sleeve',
  }
  return (
    <details className="size-chart" data-testid="size-chart">
      <summary>{isHy ? 'Չափսերի աղյուսակ (սմ)' : 'Size chart (cm)'}</summary>
      <table>
        <thead>
          <tr>
            <th>{isHy ? 'Չափս' : 'Size'}</th>
            {cols.map((c) => <th key={c}>{names[c]}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.size}>
              <th>{r.size}</th>
              {cols.map((c) => <td key={c} className="numeric">{r[c] || '–'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="field__hint">{isHy ? 'Չափված է փռված հագուստի վրա։ Լայնքը՝ թևատակից թևատակ։' : 'Measured on the garment laid flat. Width is armpit to armpit.'}</p>
    </details>
  )
}
