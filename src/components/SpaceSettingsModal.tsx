import React, { useRef, useState } from 'react'
import { Camera, Settings2, Trash2 } from 'lucide-react'
import { useGameStore } from '../store/useGameStore'
import { canManageRoom } from '../utils/roomPermissions'
import { cropImageToSquare } from '../utils/avatarUtils'
import { isSpacePicture } from '../utils/spacePicture'
import { ImageCropModal } from './common/ImageCropModal'
import { saveSpaceSettings } from '../services/spaceSettingsService'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui'

const inputClass = 'w-full rounded-lg border border-lira-rule bg-lira-ground px-3 py-2.5 text-sm text-lira-ink outline-none focus:border-lira-accent'
const secondaryClass = 'rounded-lg border border-lira-rule bg-lira-surface px-3 py-2 text-xs font-bold text-lira-ink hover:border-lira-accent disabled:opacity-50'

export function SpaceSettingsModal({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const canEdit = useGameStore(state => canManageRoom(state) && state.roomId === roomId)
  const [name, setName] = useState(() => useGameStore.getState().roomName)
  const [description, setDescription] = useState(() => useGameStore.getState().roomDescription)
  const [color, setColor] = useState(() => /^#[a-f0-9]{6}$/i.test(useGameStore.getState().roomColor) ? useGameStore.getState().roomColor : '#3b82f6')
  const [picture, setPicture] = useState(() => useGameStore.getState().roomPicture)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [loadingPicture, setLoadingPicture] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  if (!canEdit) return null

  async function selectPicture(file?: File) {
    if (!file) return
    setError('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Selecione uma foto PNG, JPG ou WebP de até 10 MB.')
      return
    }
    setLoadingPicture(true)
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Imagem inválida.'))
        reader.onerror = () => reject(new Error('Não foi possível ler a foto.'))
        reader.readAsDataURL(file)
      })
      setCropSrc(image)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a foto.')
    } finally {
      setLoadingPicture(false)
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (saving || loadingPicture || cropSrc || !name.trim()) return
    setSaving(true)
    setError('')
    try {
      await saveSpaceSettings(roomId, { name, description, color, picture })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as configurações.')
    } finally {
      setSaving(false)
    }
  }

  const initials = name.trim().split(/\s+/).filter((_, i, words) => i === 0 || i === words.length - 1).map(word => Array.from(word)[0]).join('').toUpperCase() || 'L'
  return (
    <Dialog open onOpenChange={open => { if (!open && !saving && !cropSrc) onClose() }}>
      <DialogContent overlayClassName="z-[120]" className="z-[121] w-[calc(100%-1.5rem)] max-w-lg max-h-[90vh] overflow-y-auto font-mono sm:p-6" hideCloseButton={saving}>
        <DialogTitle className="flex items-center gap-2 pr-9 font-display text-lg font-bold text-lira-accent">
          <Settings2 size={20} /> Configurações do espaço
        </DialogTitle>
        <DialogDescription className="mt-1 text-xs text-lira-muted">Personalize a identidade do seu espaço.</DialogDescription>
        <form onSubmit={save} className="mt-5 space-y-5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-lira-rule font-display text-2xl font-bold" style={{ backgroundColor: `color-mix(in srgb, ${color} 32%, var(--surface))` }}>
              {picture ? <img className="h-full w-full object-cover" src={picture} alt="Foto do espaço" /> : initials}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold text-lira-ink">Foto do espaço</p>
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Selecionar foto do espaço" className="hidden" onChange={e => { void selectPicture(e.target.files?.[0]); e.target.value = '' }} />
                <button type="button" className={`${secondaryClass} inline-flex items-center gap-2`} onClick={() => fileRef.current?.click()} disabled={saving || loadingPicture}><Camera size={15} />{loadingPicture ? 'Carregando...' : 'Alterar foto'}</button>
                {picture && <button type="button" className={`${secondaryClass} inline-flex items-center gap-1 text-lira-error`} onClick={() => setPicture(null)} disabled={saving || loadingPicture}><Trash2 size={14} /> Remover</button>}
              </div>
              <p className="text-[11px] text-lira-muted">PNG, JPG ou WebP · até 10 MB</p>
            </div>
          </div>
          <label className="block space-y-1.5 text-xs font-bold">Nome do espaço
            <input className={inputClass} required maxLength={160} value={name} onChange={e => setName(e.target.value)} disabled={saving} />
          </label>
          <label className="block space-y-1.5 text-xs font-bold">Descrição
            <textarea rows={3} className={`${inputClass} resize-y`} maxLength={512} value={description} onChange={e => setDescription(e.target.value)} disabled={saving} />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs font-bold">Cor do espaço
            <input type="color" className="h-9 w-20 cursor-pointer rounded-lg border border-lira-rule bg-lira-ground p-1" value={color} onChange={e => setColor(e.target.value)} disabled={saving} />
          </label>
          {error && <p role="alert" className="text-xs text-lira-error">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-dashed border-lira-rule pt-4">
            <button type="button" onClick={onClose} className={secondaryClass} disabled={saving}>Cancelar</button>
            <button type="submit" disabled={saving || loadingPicture || !!cropSrc || !name.trim()} className="rounded-lg bg-lira-accent px-4 py-2 text-xs font-bold text-lira-ground hover:brightness-110 disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar alterações'}</button>
          </div>
        </form>
        {cropSrc && <ImageCropModal isOpen imageSrc={cropSrc} shape="square" title="Recortar foto do espaço"
          renderCrop={(source, x, y, size) => {
            for (const dimension of [192, 128, 96]) {
              const cropped = cropImageToSquare(source, x, y, size, dimension, 'image/webp', 0.8)
              if (isSpacePicture(cropped)) return cropped
            }
            return ''
          }}
          onCropComplete={cropped => { setPicture(cropped); setCropSrc(null) }}
          onCancel={() => setCropSrc(null)} />}
      </DialogContent>
    </Dialog>
  )
}
