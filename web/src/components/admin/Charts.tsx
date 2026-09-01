/**
 * Charts, drawn as plain SVG.
 *
 * A charting library would add ~100 KB to render two shapes, and would fight the design
 * system for control of colour and type. These read directly from the same tokens as the
 * rest of the interface and carry no runtime cost.
 *
 * Every chart answers an operational question. None of them are decorative.
 */

interface Point {
  label: string
  value: number
}

/** Builds a smooth path through the points using Catmull-Rom converted to cubic Béziers. */
function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length < 2) return ''

  let d = 'M ' + points[0].x + ' ' + points[0].y
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2

    const tension = 6
    const c1x = p1.x + (p2.x - p0.x) / tension
    const c1y = p1.y + (p2.y - p0.y) / tension
    const c2x = p2.x - (p3.x - p1.x) / tension
    const c2y = p2.y - (p3.y - p1.y) / tension

    d += ' C ' + c1x + ' ' + c1y + ', ' + c2x + ' ' + c2y + ', ' + p2.x + ' ' + p2.y
  }
  return d
}

function niceMax(value: number): number {
  if (value <= 0) return 10
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / magnitude) * magnitude
}

/**
 * Grid positions for the value axis.
 *
 * With a small maximum, four evenly spaced ticks round to the same integers and the axis
 * reads "2 2 1 1 0". Below five, one tick per whole unit is used instead so every label is
 * distinct and truthful.
 */
function axisTicks(max: number): number[] {
  if (max <= 4) {
    return Array.from({ length: max + 1 }, (_, i) => i / max)
  }
  return [0, 0.25, 0.5, 0.75, 1]
}

export function AreaChart({
  data,
  height = 240,
  formatValue = (v: number) => String(v),
  label,
}: {
  data: Point[]
  height?: number
  formatValue?: (value: number) => string
  label: string
}) {
  const width = 720
  const padding = { top: 12, right: 8, bottom: 26, left: 52 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom

  if (data.length === 0) return null

  const max = niceMax(Math.max(...data.map((d) => d.value)))
  const stepX = data.length > 1 ? plotWidth / (data.length - 1) : plotWidth

  const points = data.map((d, i) => ({
    x: padding.left + i * stepX,
    y: padding.top + plotHeight - (d.value / max) * plotHeight,
  }))

  const line = smoothPath(points)
  const area =
    line +
    ' L ' + points[points.length - 1].x + ' ' + (padding.top + plotHeight) +
    ' L ' + points[0].x + ' ' + (padding.top + plotHeight) +
    ' Z'

  const ticks = axisTicks(max)

  return (
    <svg
      className="chart"
      viewBox={'0 0 ' + width + ' ' + height}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="dn-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand-bone)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--brand-bone)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {ticks.map((tick) => {
        const y = padding.top + plotHeight - tick * plotHeight
        return (
          <g key={tick}>
            <line className="chart__grid" x1={padding.left} y1={y} x2={width - padding.right} y2={y} />
            <text className="chart__axis" x={padding.left - 8} y={y + 3} textAnchor="end">
              {formatValue(Math.round(max * tick))}
            </text>
          </g>
        )
      })}

      <path d={area} fill="url(#dn-area)" />
      <path className="chart__line" d={line} />

      {points.map((point, i) => (
        <circle key={i} className="chart__dot" cx={point.x} cy={point.y} r={2.5}>
          <title>
            {data[i].label}: {formatValue(data[i].value)}
          </title>
        </circle>
      ))}

      {data.map((d, i) => (
        <text
          key={d.label + i}
          className="chart__axis"
          x={padding.left + i * stepX}
          y={height - 8}
          textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}
        >
          {d.label}
        </text>
      ))}
    </svg>
  )
}

export function BarChart({
  data,
  height = 240,
  label,
  formatValue = (v: number) => String(v),
}: {
  data: Point[]
  height?: number
  label: string
  formatValue?: (value: number) => string
}) {
  const width = 460
  const padding = { top: 12, right: 8, bottom: 26, left: 44 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom

  if (data.length === 0) return null

  const max = niceMax(Math.max(...data.map((d) => d.value)))
  const slot = plotWidth / data.length
  const barWidth = Math.min(38, slot * 0.55)
  const ticks = axisTicks(max)

  return (
    <svg className="chart" viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label={label}>
      {ticks.map((tick) => {
        const y = padding.top + plotHeight - tick * plotHeight
        return (
          <g key={tick}>
            <line className="chart__grid" x1={padding.left} y1={y} x2={width - padding.right} y2={y} />
            <text className="chart__axis" x={padding.left - 8} y={y + 3} textAnchor="end">
              {formatValue(Math.round(max * tick))}
            </text>
          </g>
        )
      })}

      {data.map((d, i) => {
        const barHeight = (d.value / max) * plotHeight
        const x = padding.left + i * slot + (slot - barWidth) / 2
        return (
          <g key={d.label + i}>
            <rect
              className="chart__bar"
              x={x}
              y={padding.top + plotHeight - barHeight}
              width={barWidth}
              height={Math.max(barHeight, d.value > 0 ? 2 : 0)}
            >
              <title>
                {d.label}: {formatValue(d.value)}
              </title>
            </rect>
            <text className="chart__axis" x={x + barWidth / 2} y={height - 8} textAnchor="middle">
              {d.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** Compact trend line for a KPI card, matching the reference dashboard. */
export function Sparkline({ data, height = 44 }: { data: number[]; height?: number }) {
  const width = 220
  if (data.length < 2) return null

  const max = Math.max(...data, 1)
  const stepX = width / (data.length - 1)
  const points = data.map((value, i) => ({ x: i * stepX, y: height - (value / max) * (height - 4) - 2 }))

  const line = smoothPath(points)
  const area = line + ' L ' + width + ' ' + height + ' L 0 ' + height + ' Z'

  return (
    <svg className="chart" viewBox={'0 0 ' + width + ' ' + height} aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <linearGradient id="dn-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand-bone)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--brand-bone)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#dn-spark)" />
      <path className="chart__line" d={line} strokeWidth={1.5} />
    </svg>
  )
}
