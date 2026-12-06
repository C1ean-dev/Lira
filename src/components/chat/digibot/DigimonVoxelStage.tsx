import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { cn } from '../../../lib/cn'
import type { DigimonSpecies } from '../../../services/bots/digimonCatalog'
import { mountCanvas } from '../../../utils/mountCanvas'
import { DigimonSprite } from './DigibotRpgHelpers'
import type { VoxelDigimonAction } from './voxel/agumonModel'
import { createVoxelRigForSpecies } from './voxel/voxelRegistry'

export interface VoxelActionTrigger {
  type: Exclude<VoxelDigimonAction, 'idle'>
  id: number
}

export interface DigimonVoxelStageProps {
  species: DigimonSpecies
  action?: VoxelActionTrigger | null
  resting?: boolean
  size?: 'md' | 'lg' | 'xl'
  rareGlow?: boolean
  interactive?: boolean
  paused?: boolean
  onClick?: () => void
  className?: string
}

const STAGE_SIZE_CLASS: Record<NonNullable<DigimonVoxelStageProps['size']>, string> = {
  md: 'w-14 h-14',
  lg: 'w-28 h-28 sm:w-32 sm:h-32',
  xl: 'w-full h-full',
}

const ACTION_BADGE_LABEL: Record<Exclude<VoxelDigimonAction, 'idle'>, string> = {
  eat: 'Comendo!',
  train: 'Treinando!',
  attack: 'Atacando!',
  defend: 'Defendendo!',
  special: 'Especial!',
  happy: 'Feliz!',
  rest: 'Descansando!',
}

const ACTION_BADGE_CLASS: Record<Exclude<VoxelDigimonAction, 'idle'>, string> = {
  eat: 'bg-lira-online/20 border-lira-online/60 text-lira-online animate-pulse',
  train: 'bg-lira-amber/20 border-lira-amber/60 text-lira-amber animate-pulse',
  attack: 'bg-lira-error/20 border-lira-error/60 text-lira-error animate-pulse',
  defend: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-300 animate-pulse',
  special: 'bg-orange-500/25 border-orange-400/70 text-orange-300 animate-pulse',
  happy: 'bg-rose-500/20 border-rose-400/60 text-rose-300 animate-pulse',
  rest: 'bg-sky-500/20 border-sky-400/60 text-sky-300 animate-pulse',
}

function normalizeAngleDiff(target: number, current: number): number {
  let diff = (target - current) % (Math.PI * 2)
  if (diff > Math.PI) diff -= Math.PI * 2
  if (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

export const DigimonVoxelStage: React.FC<DigimonVoxelStageProps> = ({
  species,
  action = null,
  resting = false,
  size = 'lg',
  rareGlow = false,
  interactive = true,
  paused = false,
  onClick,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const rigRef = useRef<ReturnType<typeof createVoxelRigForSpecies>>(null)
  const setActionRef = useRef<((type: Exclude<VoxelDigimonAction, 'idle'>) => void) | null>(null)
  const setRestingRef = useRef<((resting: boolean) => void) | null>(null)
  const restingRef = useRef(resting)
  const lastHandledActionIdRef = useRef<number | null>(null)
  const pausedRef = useRef(paused)
  const resumeLoopRef = useRef<(() => void) | null>(null)
  const [webglFailed, setWebglFailed] = useState(false)
  const [currentAction, setCurrentAction] = useState<VoxelDigimonAction>(
    () => action?.type ?? (resting ? 'rest' : 'idle')
  )

  useEffect(() => {
    pausedRef.current = paused
    if (!paused) {
      resumeLoopRef.current?.()
    }
  }, [paused])

  useEffect(() => {
    setWebglFailed(false)
    setCurrentAction(restingRef.current ? 'rest' : 'idle')
  }, [species.id])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer | null = null
    let frameId = 0
    let resizeObserver: ResizeObserver | null = null
    let disposed = false

    const rig = createVoxelRigForSpecies(species)
    if (!rig) {
      setWebglFailed(true)
      return
    }
    rigRef.current = rig

    try {
      const testCanvas = document.createElement('canvas')
      const gl =
        testCanvas.getContext('webgl2', { alpha: true, antialias: true }) ||
        testCanvas.getContext('webgl', { alpha: true, antialias: true })
      if (!gl) {
        rig.dispose()
        rigRef.current = null
        setWebglFailed(true)
        return
      }

      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      })
    } catch {
      rig.dispose()
      rigRef.current = null
      setWebglFailed(true)
      return
    }

    const width = Math.max(container.clientWidth || 128, 56)
    const height = Math.max(container.clientHeight || 128, 56)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    renderer.outputColorSpace = THREE.SRGBColorSpace

    const canvas = renderer.domElement
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'
    mountCanvas(container, canvas)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100)
    camera.position.set(0, 1.85, 5.4)
    camera.lookAt(0, 1.15, 0)

    // 3-point studio lighting tailored for crisp voxel faces
    const hemi = new THREE.HemisphereLight('#FFF8EC', '#273043', 1.15)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight('#FFF3DC', 1.75)
    keyLight.position.set(3.2, 5.2, 4.4)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight('#66D9E8', 0.65)
    rimLight.position.set(-3.4, 2.6, -3.2)
    scene.add(rimLight)

    const turntable = new THREE.Group()
    turntable.rotation.y = 0.36
    scene.add(turntable)

    // Subtle digital pedestal ring beneath feet
    const ringGeom = new THREE.RingGeometry(0.76, 0.92, 32)
    ringGeom.rotateX(-Math.PI / 2)
    const ringMat = new THREE.MeshBasicMaterial({
      color: rareGlow ? '#F59F00' : '#38BDF8',
      transparent: true,
      opacity: rareGlow ? 0.55 : 0.32,
      side: THREE.DoubleSide,
    })
    const pedestalRing = new THREE.Mesh(ringGeom, ringMat)
    pedestalRing.position.y = 0.01
    turntable.add(pedestalRing)

    const discGeom = new THREE.CircleGeometry(0.76, 32)
    discGeom.rotateX(-Math.PI / 2)
    const discMat = new THREE.MeshBasicMaterial({
      color: rareGlow ? '#F59F00' : '#0F172A',
      transparent: true,
      opacity: rareGlow ? 0.14 : 0.25,
    })
    const pedestalDisc = new THREE.Mesh(discGeom, discMat)
    pedestalDisc.position.y = 0.005
    turntable.add(pedestalDisc)

    turntable.add(rig.root)

    let isDragging = false
    let lastPointerX = 0
    let lastPointerY = 0
    let resumeAutoRotateAt = 0
    let lastObservedAction: VoxelDigimonAction = 'idle'

    setActionRef.current = (type) => {
      rig.playAction(type)
      lastObservedAction = type
      setCurrentAction(type)
      resumeAutoRotateAt = 0
    }

    setRestingRef.current = (isRestingNow) => {
      rig.setResting(isRestingNow)
      const nextAction = rig.getCurrentAction()
      if (nextAction !== lastObservedAction) {
        lastObservedAction = nextAction
        setCurrentAction(nextAction)
      }
      if (isRestingNow) {
        resumeAutoRotateAt = 0
      }
    }

    if (restingRef.current) {
      setRestingRef.current(true)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return
      isDragging = true
      lastPointerX = e.clientX
      lastPointerY = e.clientY
      canvas.setPointerCapture?.(e.pointerId)
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging || !interactive) return
      const dx = e.clientX - lastPointerX
      const dy = e.clientY - lastPointerY
      lastPointerX = e.clientX
      lastPointerY = e.clientY
      turntable.rotation.y += dx * 0.014
      turntable.rotation.x = Math.max(-0.35, Math.min(0.45, turntable.rotation.x + dy * 0.008))
    }

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return
      isDragging = false
      resumeAutoRotateAt = performance.now() + 1800
      canvas.releasePointerCapture?.(e.pointerId)
    }

    if (interactive) {
      canvas.addEventListener('pointerdown', onPointerDown)
      canvas.addEventListener('pointermove', onPointerMove)
      canvas.addEventListener('pointerup', onPointerUp)
      canvas.addEventListener('pointercancel', onPointerUp)
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        if (!renderer || disposed) return
        const rect = entries[0]?.contentRect
        if (!rect || rect.width <= 0 || rect.height <= 0) return
        camera.aspect = rect.width / rect.height
        camera.updateProjectionMatrix()
        renderer.setSize(rect.width, rect.height, false)
      })
      resizeObserver.observe(container)
    }

    let prevTime = performance.now()
    const startTime = prevTime
    let loopActive = false

    const animate = (now: number) => {
      if (disposed || !renderer) return
      if (pausedRef.current) {
        loopActive = false
        frameId = 0
        return
      }
      const dt = Math.min((now - prevTime) / 1000, 0.08)
      const elapsed = (now - startTime) / 1000
      prevTime = now

      rig.update(dt, elapsed)
      const activeAction = rig.getCurrentAction()
      if (activeAction !== lastObservedAction) {
        lastObservedAction = activeAction
        setCurrentAction(activeAction)
      }

      if (!isDragging) {
        if (activeAction !== 'idle') {
          if (!interactive || now >= resumeAutoRotateAt) {
            // Smoothly face 3/4 front so combat, training, eating, and resting animations are always clearly visible
            const diffY = normalizeAngleDiff(0.35, turntable.rotation.y)
            turntable.rotation.y += diffY * Math.min(1, dt * 6)
            turntable.rotation.x += (0 - turntable.rotation.x) * Math.min(1, dt * 6)
          }
        } else if (now >= resumeAutoRotateAt) {
          turntable.rotation.y += dt * 0.58
          turntable.rotation.x += (0 - turntable.rotation.x) * Math.min(1, dt * 3)
        }
      }

      renderer.render(scene, camera)
      frameId = window.requestAnimationFrame(animate)
    }

    const startLoop = () => {
      if (disposed || loopActive || pausedRef.current) return
      loopActive = true
      prevTime = performance.now()
      frameId = window.requestAnimationFrame(animate)
    }

    resumeLoopRef.current = startLoop
    renderer.render(scene, camera)
    startLoop()

    return () => {
      disposed = true
      loopActive = false
      resumeLoopRef.current = null
      setActionRef.current = null
      setRestingRef.current = null
      rigRef.current = null
      if (frameId) window.cancelAnimationFrame(frameId)
      resizeObserver?.disconnect()
      if (interactive) {
        canvas.removeEventListener('pointerdown', onPointerDown)
        canvas.removeEventListener('pointermove', onPointerMove)
        canvas.removeEventListener('pointerup', onPointerUp)
        canvas.removeEventListener('pointercancel', onPointerUp)
      }
      ringGeom.dispose()
      ringMat.dispose()
      discGeom.dispose()
      discMat.dispose()
      rig.dispose()
      renderer?.dispose()
      if (canvas.parentElement === container) {
        container.removeChild(canvas)
      }
    }
  }, [species, rareGlow, interactive])

  useEffect(() => {
    restingRef.current = resting
    if (setRestingRef.current) {
      setRestingRef.current(resting)
    } else {
      setCurrentAction((prev) => {
        if (resting) return prev === 'idle' ? 'rest' : prev
        return prev === 'rest' ? 'idle' : prev
      })
    }
  }, [resting])

  useEffect(() => {
    if (!action || lastHandledActionIdRef.current === action.id) return
    lastHandledActionIdRef.current = action.id
    if (setActionRef.current) {
      setActionRef.current(action.type)
    } else {
      setCurrentAction(action.type)
    }
  }, [action])

  const canClickExpand = Boolean(onClick && !interactive)

  if (webglFailed) {
    return (
      <div
        data-testid="digimon-voxel-stage"
        data-voxel-action={currentAction}
        data-voxel-interactive={interactive ? 'true' : 'false'}
        data-voxel-fallback="sprite"
        className={cn(size === 'xl' ? 'w-full h-full flex items-center justify-center' : 'inline-flex')}
      >
        <DigimonSprite
          species={species}
          size={size === 'xl' ? 'lg' : size}
          rareGlow={rareGlow}
          onClick={canClickExpand ? onClick : undefined}
          className={size === 'xl' ? 'w-full h-full' : className}
        />
      </div>
    )
  }

  return (
    <div
      data-testid="digimon-voxel-stage"
      data-voxel-action={currentAction}
      data-voxel-interactive={interactive ? 'true' : 'false'}
      onClick={canClickExpand ? onClick : undefined}
      role={canClickExpand ? 'button' : undefined}
      tabIndex={canClickExpand ? 0 : undefined}
      onKeyDown={
        canClickExpand && onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      title={
        interactive
          ? `${species.name} 3D (arraste para girar)`
          : canClickExpand
            ? `Ampliar ${species.name} 3D`
            : `${species.name} 3D`
      }
      className={cn(
        'relative rounded-lg border bg-gradient-to-b from-lira-surface/80 to-lira-ground/95 overflow-hidden shrink-0 select-none',
        STAGE_SIZE_CLASS[size],
        rareGlow
          ? 'border-lira-amber shadow-[0_0_14px_rgba(245,159,0,0.3)]'
          : 'border-lira-rule',
        interactive
          ? 'cursor-grab active:cursor-grabbing touch-none'
          : canClickExpand
            ? 'cursor-pointer hover:border-lira-accent transition-colors'
            : '',
        className
      )}
    >
      <div ref={containerRef} className="w-full h-full" />
      <span
        className={cn(
          'pointer-events-none absolute top-1 right-1 px-1 py-0.5 rounded text-[8px] font-bold font-mono leading-none border',
          currentAction !== 'idle'
            ? ACTION_BADGE_CLASS[currentAction]
            : 'bg-lira-ground/80 border-lira-quiet text-lira-accent'
        )}
      >
        {currentAction !== 'idle' ? ACTION_BADGE_LABEL[currentAction] : '3D'}
      </span>
    </div>
  )
}
