import React, { useEffect, useRef, useState } from 'react'
import { presetSheet, roomPresets, roomPreview, roomSize } from '../../assets/roomPresets'
import type { HouseShellConfig } from '../../types/customAsset'

interface Props {
  houseShell: HouseShellConfig
  live: boolean
  onChange: (shell: HouseShellConfig) => void
}

export function RoomPicker({ houseShell, live, onChange }: Props) {
  const canvases = useRef<Array<HTMLCanvasElement | null>>([])
  const [pending, setPending] = useState<string>()
  const selected = roomPresets.find(room => room.id === pending)
  useEffect(() => {
    const atlases = roomPresets.map((room, index) => {
      const atlas = new Image()
      atlas.onload = () => {
        const context = canvases.current[index]?.getContext('2d')
        if (!context) return
        for (const { x, y, width, height, left, top } of roomPreview(room)) {
          context.drawImage(atlas, x, y, width, height, left, top, width, height)
        }
      }
      atlas.src = presetSheet(room)
      return atlas
    })
    return () => atlases.forEach(atlas => { atlas.onload = null })
  }, [])

  function apply(room: typeof roomPresets[number]) {
    const { width, height } = roomSize(room)
    onChange({
      ...houseShell, defaultRoomPreset: room.id,
      defaultInteriorWidth: width, defaultInteriorHeight: height, defaultInteriorWall: null,
    })
    setPending(undefined)
  }

  return (
    <fieldset className="min-w-0">
      <legend className="text-[11px] font-semibold mb-1">Quartos</legend>
      <div className="grid grid-cols-3 gap-1">
        {roomPresets.map((room, index) => (
          <button type="button" key={room.id}
            aria-pressed={(live ? pending : houseShell.defaultRoomPreset) === room.id}
            onClick={() => live ? setPending(room.id) : apply(room)}
            className="flex flex-col items-center rounded-md border border-lira-rule bg-lira-ground p-1 text-[10px] hover:border-lira-amber aria-pressed:border-lira-amber aria-pressed:text-lira-amber">
            <canvas ref={node => { canvases.current[index] = node }} aria-hidden="true"
              width={roomSize(room).width * 32} height={roomSize(room).height * 32}
              className="w-full max-w-16 mb-1" style={{ imageRendering: 'pixelated' }} />
            {room.name}
          </button>
        ))}
      </div>
      {selected && (
        <div className="mt-2 text-[11px]">
          <p>Substituir pisos, paredes, móveis e zonas por {selected.name} ({roomSize(selected).width}×{roomSize(selected).height})?</p>
          <div className="mt-1 flex gap-3">
            <button type="button" className="font-bold text-lira-amber" onClick={() => apply(selected)}>Aplicar quarto</button>
            <button type="button" onClick={() => setPending(undefined)}>Cancelar</button>
          </div>
        </div>
      )}
      {!live && houseShell.defaultRoomPreset && (
        <button type="button" className="mt-1 text-[11px] text-lira-muted"
          onClick={() => onChange({ ...houseShell, defaultRoomPreset: undefined })}>
          Usar quarto vazio
        </button>
      )}
    </fieldset>
  )
}
