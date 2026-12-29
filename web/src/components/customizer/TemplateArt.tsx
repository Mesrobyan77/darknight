import { ART, type Template } from '../../lib/art'

/** A ready design drawn small, in the same proportions the studio places it with. */
export default function TemplateArt({ template }: { template: Template }) {
  return (
    <svg viewBox="-60 -60 120 120" className="template-art" aria-hidden="true">
      {template.parts.map((part, i) =>
        'art' in part ? (
          <g key={i} transform={`translate(${-50 * part.width} ${part.y * 100 - 50 * part.width}) scale(${part.width})`}>
            <path d={ART.find((a) => a.id === part.art)?.d} />
          </g>
        ) : 'image' in part ? (
          // its place on the garment is not its place in the small card: here it just fills the card
          <image key={i} href={part.image} x={-55} y={-55} width={110} height={110} />
        ) : (
          <text
            key={i}
            y={part.y * 100}
            dominantBaseline="central"
            textAnchor="middle"
            fontFamily={part.font ?? 'Noto Sans Armenian Black'}
            fontSize={Math.min((part.max ?? 0.26) * 100, (part.fit * 100) / (part.text.length * (part.font ? 0.48 : 0.76)))}
          >
            {part.text}
          </text>
        ),
      )}
    </svg>
  )
}
