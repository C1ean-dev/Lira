import React, { useRef, useState } from 'react'
import { Rotate3d, X } from 'lucide-react'
import type { DigimonSpecies } from '../../../services/bots/digimonCatalog'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '../../ui/Dialog'
import { DigimonVoxelStage, type VoxelActionTrigger } from './DigimonVoxelStage'
import type { VoxelDigimonAction } from './voxel/agumonModel'

export interface DigimonVoxelModalProps {
  species: DigimonSpecies
  resting?: boolean
  rareGlow?: boolean
  onClose: () => void
}

const PREVIEW_ACTIONS: ReadonlyArray<{
  type: Exclude<VoxelDigimonAction, 'idle'>
  label: string
}> = [
  { type: 'eat', label: 'Comer' },
  { type: 'train', label: 'Treinar' },
  { type: 'attack', label: 'Atacar' },
  { type: 'special', label: 'Especial' },
  { type: 'defend', label: 'Defender' },
  { type: 'happy', label: 'Carinho' },
  { type: 'rest', label: 'Descansar' },
]

export const DigimonVoxelModal: React.FC<DigimonVoxelModalProps> = ({
  species,
  resting = false,
  rareGlow = false,
  onClose,
}) => {
  const [previewAction, setPreviewAction] = useState<VoxelActionTrigger | null>(null)
  const seqRef = useRef(0)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const triggerPreview = (type: Exclude<VoxelDigimonAction, 'idle'>) => {
    seqRef.current += 1
    setPreviewAction({ type, id: seqRef.current })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        data-testid="digimon-voxel-modal"
        className="z-[128] flex w-[calc(100%-2rem)] max-w-lg flex-col items-center gap-3 border-0 bg-transparent p-0"
        overlayClassName="z-[127] bg-lira-ground/90"
        hideCloseButton
        onOpenAutoFocus={() => {
          const activeElement = document.activeElement
          returnFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null
        }}
        onCloseAutoFocus={(event) => {
          const previousFocus = returnFocusRef.current
          if (!previousFocus?.isConnected) return
          event.preventDefault()
          previousFocus.focus({ preventScroll: true })
        }}
      >
        <div className="w-full flex items-center justify-between gap-2 text-lira-ink px-1">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-sm text-lira-ink truncate">
                {species.name}
              </DialogTitle>
              <span className="text-[10px] font-mono text-lira-muted">
                {species.stage} • {species.attribute}
              </span>
            </div>
            <DialogDescription className="flex items-center gap-1 text-[10px] text-lira-accent mt-0.5">
              <Rotate3d className="w-3 h-3 shrink-0" />
              <span>Arraste para girar o modelo 3D</span>
            </DialogDescription>
          </div>
          <DialogClose
            type="button"
            aria-label="Fechar visualização 3D"
            className="p-1.5 rounded-lg bg-lira-surface hover:border-lira-accent border border-lira-rule text-lira-ink transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </DialogClose>
        </div>

        <div className="w-[min(82vw,420px)] h-[min(82vw,420px)]">
          <DigimonVoxelStage
            species={species}
            action={previewAction}
            resting={resting}
            size="xl"
            interactive={true}
            rareGlow={rareGlow}
            className="rounded-xl border-dashed border-lira-rule"
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {PREVIEW_ACTIONS.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => triggerPreview(item.type)}
              className="px-2.5 py-1 rounded-md border border-lira-rule bg-lira-surface text-[11px] font-mono font-semibold text-lira-ink hover:border-lira-accent hover:text-lira-accent transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
