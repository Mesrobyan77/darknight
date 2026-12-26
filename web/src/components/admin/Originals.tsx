import { saveFile } from '../../lib/exportFile'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'
import { IconDownload } from '../ui/Icons'

export interface OriginalFile {
  id: string
  mime: string
  width: number
  height: number
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/svg+xml': 'svg' }

/** The customer's own pictures, untouched and at full size. */
export default function Originals({ files, base }: { files: OriginalFile[]; base: string }) {
  const { isHy } = useI18n()
  if (files.length === 0) return null
  return (
    <div className="originals flex flex-wrap gap-2" data-testid="originals">
      {files.map((file, i) => (
        <button
          key={file.id}
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() =>
            void saveFile('/admin/design-assets/' + file.id + '/original', base + '-original-' + (i + 1) + '.' + (EXT[file.mime] ?? 'bin')).catch(() =>
              toast.error(isHy ? 'Ներբեռնումը ձախողվեց' : 'The download failed.'),
            )
          }
        >
          <IconDownload size={14} />
          {isHy ? 'Բնօրինակ նկար' : 'Original picture'} {files.length > 1 && i + 1}
          <span className="meta">{file.mime === 'image/svg+xml' ? 'SVG' : file.width + '×' + file.height}</span>
        </button>
      ))}
    </div>
  )
}
