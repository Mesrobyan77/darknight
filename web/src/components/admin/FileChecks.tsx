import { useI18n } from '../../lib/i18n'
import type { ExportJobView } from '../../lib/types'
import { IconAlert, IconCheck } from '../ui/Icons'

const HY: Record<string, string> = {
  file: 'Ֆայլը պատրաստ է',
  dimensions: 'Չափը ճիշտ է',
  dpi: 'Խտությունը ճիշտ է',
  'physical-size': 'Իրական չափը գրված է',
  bounds: 'Ամեն ինչ հագուստի վրա է',
  assets: 'Բոլոր նկարները տեղում են',
  resolution: 'Նկարները բավական հստակ են',
  fonts: 'Տառատեսակները գտնված են',
  reconstruction: 'Պատրաստվել է առանց զգուշացման',
}

/** One line that says whether the file can be printed; the list opens by itself only when it cannot. */
export default function FileChecks({ validation }: { validation: NonNullable<ExportJobView['validation']> }) {
  const { isHy } = useI18n()
  const wrong = validation.checks.filter((check) => !check.passed).length
  return (
    <details className="file-checks" open={wrong > 0}>
      <summary data-passed={wrong === 0}>
        {wrong ? <IconAlert size={13} /> : <IconCheck size={13} />}
        {wrong
          ? isHy ? 'Նայիր մինչև տպելը՝ ' + wrong + ' բան կարգին չէ' : 'Look before printing: ' + wrong + ' to check'
          : isHy ? 'Ստուգված է, կարելի է տպել' : 'Checked, ready to print'}
      </summary>
      <ul className="check-list">
        {validation.checks.map((check) => (
          <li key={check.id} data-passed={check.passed}>
            {check.passed ? <IconCheck size={13} /> : <IconAlert size={13} />}
            {isHy ? (HY[check.id] ?? check.label) + (check.passed ? '' : '՝ ոչ') : check.label}
            {check.detail && <span className="meta ml-1">{check.detail}</span>}
          </li>
        ))}
      </ul>
    </details>
  )
}
