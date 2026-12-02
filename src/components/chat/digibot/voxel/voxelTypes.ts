import type * as THREE from 'three'

export type VoxelDigimonAction =
  | 'idle'
  | 'eat'
  | 'train'
  | 'attack'
  | 'defend'
  | 'special'
  | 'happy'
  | 'rest'

export interface VoxelRigDebugState {
  action: VoxelDigimonAction
  jawAngle: number
  meatScale: number
  shieldScale: number
  fireballScale: number
  barbellVisible: boolean
  bodyZ: number
}

export interface VoxelRigController {
  root: THREE.Group
  update: (dt: number, elapsed: number) => void
  playAction: (action: Exclude<VoxelDigimonAction, 'idle'>) => void
  setResting: (resting: boolean) => void
  getCurrentAction: () => VoxelDigimonAction
  getDebugState: () => VoxelRigDebugState
  dispose: () => void
}

export const ACTION_DURATION: Record<Exclude<VoxelDigimonAction, 'idle'>, number> = {
  eat: 3.4,
  train: 2.6,
  attack: 1.6,
  defend: 2.2,
  special: 2.5,
  happy: 2.4,
  rest: 2.8,
}
