import React, { useEffect, useState } from 'react'
import { Package, Plus, Maximize2 } from 'lucide-react'
import { CustomAssetType } from '../../types/customAsset'

interface Props {
  elementName: string
  setElementName: (name: string) => void
  elementType: CustomAssetType
  onSelectElementType: (type: CustomAssetType) => void
  category: string
  setCategory: (cat: string) => void
  allCategories: string[]
  isCreatingNewCategory: boolean
  setIsCreatingNewCategory: (creating: boolean) => void
  newCategoryName: string
  setNewCategoryName: (name: string) => void
  onAddNewCategory: () => void
  canvasWidth: number
  canvasHeight: number
  onSetCanvasSize: (w: number, h: number) => void | Promise<void>
  tileWidth: number
  tileHeight: number
  onSetBoardSizeInTiles: (w: number, h: number) => void
  pixelWidth: number
  pixelHeight: number
  onSetPixelSize: (w: number, h: number) => void
  scaleFitMode: 'fit' | 'stretch'
  setScaleFitMode: (mode: 'fit' | 'stretch') => void
  selection?: { w: number; h: number }
  studioMode?: 'draw' | 'crop' | 'compose'
  hasSourceImage?: boolean
  visualHeight?: number
  overhangPx?: number
}

function clampPixelInput(raw: string, fallback: number): number {
  const parsed = parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.max(1, Math.min(4096, parsed))
}

export const AssetPropertiesForm: React.FC<Props> = ({
  elementName,
  setElementName,
  elementType,
  onSelectElementType,
  category,
  setCategory,
  allCategories,
  isCreatingNewCategory,
  setIsCreatingNewCategory,
  newCategoryName,
  setNewCategoryName,
  onAddNewCategory,
  canvasWidth,
  canvasHeight,
  onSetCanvasSize,
  tileWidth,
  tileHeight,
  onSetBoardSizeInTiles,
  pixelWidth,
  pixelHeight,
  onSetPixelSize,
  scaleFitMode,
  setScaleFitMode,
  selection,
  studioMode,
  hasSourceImage = false,
  visualHeight,
  overhangPx = 0,
}) => {
  const [canvasWText, setCanvasWText] = useState(String(canvasWidth))
  const [canvasHText, setCanvasHText] = useState(String(canvasHeight))
  const [pixelWText, setPixelWText] = useState(String(pixelWidth))
  const [pixelHText, setPixelHText] = useState(String(pixelHeight))

  useEffect(() => { setCanvasWText(String(canvasWidth)) }, [canvasWidth])
  useEffect(() => { setCanvasHText(String(canvasHeight)) }, [canvasHeight])
  useEffect(() => { setPixelWText(String(pixelWidth)) }, [pixelWidth])
  useEffect(() => { setPixelHText(String(pixelHeight)) }, [pixelHeight])

  const commitCanvasWidth = (raw = canvasWText) => {
    const next = clampPixelInput(raw, canvasWidth)
    setCanvasWText(String(next))
    if (next !== canvasWidth) void onSetCanvasSize(next, canvasHeight)
  }
  const commitCanvasHeight = (raw = canvasHText) => {
    const next = clampPixelInput(raw, canvasHeight)
    setCanvasHText(String(next))
    if (next !== canvasHeight) void onSetCanvasSize(canvasWidth, next)
  }
  const commitPixelWidth = (raw = pixelWText) => {
    const next = clampPixelInput(raw, pixelWidth)
    setPixelWText(String(next))
    if (next !== pixelWidth) onSetPixelSize(next, pixelHeight)
  }
  const commitPixelHeight = (raw = pixelHText) => {
    const next = clampPixelInput(raw, pixelHeight)
    setPixelHText(String(next))
    if (next !== pixelHeight) onSetPixelSize(pixelWidth, next)
  }

  const handleNumericKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    currentVal: number,
    draft: string,
    commit: (val: string) => void
  ) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
      e.preventDefault()
      commit(draft)
      e.currentTarget.blur()
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      commit(String(currentVal))
      e.currentTarget.blur()
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const step = e.shiftKey ? 8 : 1
      const base = clampPixelInput(draft, currentVal)
      const next = Math.max(1, Math.min(4096, base + (e.key === 'ArrowUp' ? step : -step)))
      commit(String(next))
    }
  }
  return (
    <div className="bg-lira-panel rounded-[12px] p-4 border border-lira-quiet space-y-3.5 font-mono text-lira-ink">
      <div className="flex items-center gap-2">
        <Package className="w-4 h-4 text-lira-accent" />
        <span className="text-xs font-display font-bold text-lira-accent">Propriedades do Elemento</span>
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-mono font-semibold text-lira-muted">Nome do Objeto</label>
        <input
          type="text"
          value={elementName}
          onChange={(e) => setElementName(e.target.value)}
          placeholder="Ex: Forja de Armas, Trono de Ouro, Parede Rústica..."
          className="w-full bg-lira-ground border border-lira-rule rounded-[8px] px-3 py-1.5 text-xs font-mono text-lira-ink focus:outline-none focus:border-lira-accent"
          maxLength={30}
        />
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-mono font-semibold text-lira-muted">Tipo de Elemento</label>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { type: 'avatar', label: '👤 Avatar' },
            { type: 'furniture', label: '🪑 Mobília' },
            { type: 'floor', label: '🟩 Piso' },
            { type: 'wall', label: '🧱 Parede' },
          ].map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => onSelectElementType(item.type as CustomAssetType)}
              className={`py-1.5 px-1 rounded-[8px] text-[11px] font-mono font-bold border transition-colors ${
                elementType === item.type
                  ? 'bg-lira-accent border-lira-accent text-lira-ground'
                  : 'bg-lira-ground border-lira-quiet text-lira-muted hover:text-lira-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-dashed border-lira-rule/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Maximize2 className="w-3.5 h-3.5 text-lira-accent" />
            <label className="block text-[11px] font-mono font-bold text-lira-ink">
              Dimensões do elemento
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-lira-ground p-2 rounded-[8px] border border-lira-quiet">
          <div>
            <span className="block text-[10px] font-mono font-semibold text-lira-muted mb-1">Tamanho da tela (px)</span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                value={canvasWText}
                onChange={(e) => setCanvasWText(e.target.value.replace(/\D/g, ''))}
                onBlur={() => commitCanvasWidth()}
                onKeyDown={(e) => handleNumericKeyDown(e, canvasWidth, canvasWText, commitCanvasWidth)}
                className="w-full bg-lira-panel border border-lira-rule rounded-[6px] px-2 py-1 text-xs font-mono font-bold text-center text-lira-ink focus:outline-none focus:border-lira-accent"
                aria-label="Largura da tela em pixels" title="Largura da área de desenho da camada (Enter para aplicar)"
              />
              <span className="text-lira-muted text-xs font-bold">×</span>
              <input
                type="text"
                inputMode="numeric"
                value={canvasHText}
                onChange={(e) => setCanvasHText(e.target.value.replace(/\D/g, ''))}
                onBlur={() => commitCanvasHeight()}
                onKeyDown={(e) => handleNumericKeyDown(e, canvasHeight, canvasHText, commitCanvasHeight)}
                className="w-full bg-lira-panel border border-lira-rule rounded-[6px] px-2 py-1 text-xs font-mono font-bold text-center text-lira-ink focus:outline-none focus:border-lira-accent"
                aria-label="Altura da tela em pixels" title="Altura da área de desenho da camada (Enter para aplicar)"
              />
            </div>
          </div>

          <div>
            <span className="block text-[10px] font-mono font-semibold text-lira-muted mb-1">Tamanho final no mapa (px)</span>
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                value={pixelWText}
                onChange={(e) => setPixelWText(e.target.value.replace(/\D/g, ''))}
                onBlur={() => commitPixelWidth()}
                onKeyDown={(e) => handleNumericKeyDown(e, pixelWidth, pixelWText, commitPixelWidth)}
                className="w-full bg-lira-panel border border-lira-rule rounded-[6px] px-2 py-1 text-xs font-mono font-bold text-center text-lira-online focus:outline-none focus:border-lira-accent"
                aria-label="Largura final no mapa em pixels" title="Largura da base de exibição no mapa (Enter para aplicar)"
              />
              <span className="text-lira-muted text-xs font-bold">×</span>
              <input
                type="text"
                inputMode="numeric"
                value={pixelHText}
                onChange={(e) => setPixelHText(e.target.value.replace(/\D/g, ''))}
                onBlur={() => commitPixelHeight()}
                onKeyDown={(e) => handleNumericKeyDown(e, pixelHeight, pixelHText, commitPixelHeight)}
                className="w-full bg-lira-panel border border-lira-rule rounded-[6px] px-2 py-1 text-xs font-mono font-bold text-center text-lira-online focus:outline-none focus:border-lira-accent"
                aria-label="Altura final no mapa em pixels" title="Altura da base de exibição no mapa (Enter para aplicar)"
              />
            </div>
          </div>
        </div>

        <p className="text-[10px] font-mono text-lira-muted">Tela: resolução da camada em edição. Final: tamanho da base no mapa (Enter aplica).</p>

        <div className="space-y-1">
          <label className="block text-[10px] font-mono font-semibold text-lira-muted">Ajuste da Camada para o Tamanho Final:</label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setScaleFitMode('fit')}
              className={`py-1 px-2 rounded-[8px] text-[10px] font-mono font-bold border transition-colors ${
                scaleFitMode === 'fit'
                  ? 'bg-lira-accent border-lira-accent text-lira-ground'
                  : 'bg-lira-ground border-lira-quiet text-lira-muted hover:text-lira-ink'
              }`}
              title="Ajusta o sprite mantendo as proporções originais (alinhado à base do chão)"
            >
              Ajustar Proporcional
            </button>
            <button
              type="button"
              onClick={() => setScaleFitMode('stretch')}
              className={`py-1 px-2 rounded-[8px] text-[10px] font-mono font-bold border transition-colors ${
                scaleFitMode === 'stretch'
                  ? 'bg-lira-accent border-lira-accent text-lira-ground'
                  : 'bg-lira-ground border-lira-quiet text-lira-muted hover:text-lira-ink'
              }`}
              title="Preenche exatamente toda a largura e altura final"
            >
              Preencher (Esticar)
            </button>
          </div>
        </div>

        {studioMode === 'crop' && hasSourceImage && selection && selection.w > 0 && selection.h > 0 ? (
          <div className="p-2 rounded-[8px] bg-lira-surface border border-lira-quiet text-[10px] font-mono flex items-center justify-between text-lira-muted">
            <span>
              Recorte: <strong className="font-mono text-lira-ink">{selection.w}×{selection.h}px</strong>
            </span>
            <span className="text-lira-muted">➔</span>
            <span>
              Final:{' '}
              <strong className="font-mono text-lira-online">
                {pixelWidth}×{pixelHeight}px
              </strong>
            </span>
          </div>
        ) : (
          <div className="p-2 rounded-[8px] bg-lira-surface border border-lira-quiet text-[10px] font-mono flex flex-wrap items-center justify-between gap-1 text-lira-muted">
            <span>
              Arte: <strong className="font-mono text-lira-ink">{canvasWidth}×{canvasHeight}px</strong>
            </span>
            <span>
              Base:{' '}
              <strong className="font-mono text-lira-online">
                {pixelWidth}×{pixelHeight}px
              </strong>
            </span>
            {overhangPx > 0 && visualHeight && visualHeight > pixelHeight && (
              <span className="w-full text-[10px] text-lira-amber">
                Visual com telhado: <strong>{pixelWidth}×{visualHeight}px</strong> (+{overhangPx}px acima da base)
              </span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1 pt-1 border-t border-dashed border-lira-rule/60">
        <div className="flex items-center justify-between">
          <label className="block text-[11px] font-mono font-semibold text-lira-muted">Categoria no Menu</label>
          <button
            type="button"
            onClick={() => setIsCreatingNewCategory(!isCreatingNewCategory)}
            className="text-[10px] font-mono text-lira-accent hover:text-lira-ink flex items-center gap-0.5"
          >
            <Plus className="w-3 h-3" />
            <span>{isCreatingNewCategory ? 'Usar Existente' : 'Nova Categoria'}</span>
          </button>
        </div>

        {isCreatingNewCategory ? (
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Nome da categoria..."
              className="flex-1 bg-lira-ground border border-lira-rule rounded-[8px] px-3 py-1 text-xs font-mono text-lira-ink focus:outline-none focus:border-lira-accent"
              maxLength={20}
            />
            <button
              type="button"
              onClick={onAddNewCategory}
              className="px-3 py-1 bg-lira-accent hover:bg-lira-ink text-lira-ground rounded-[8px] text-xs font-mono font-bold transition-colors"
            >
              Salvar
            </button>
          </div>
        ) : (
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full bg-lira-ground border border-lira-rule rounded-[8px] px-3 py-1.5 text-xs font-mono text-lira-ink focus:outline-none focus:border-lira-accent"
          >
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}
