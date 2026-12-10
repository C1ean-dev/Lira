import { z } from 'zod'
import type { AccountRepository } from './reconcile'

export const LEGACY_PREFERENCES_KEY = 'preferences'
export const LEGACY_DEVICE_SAVE_ID = '__legacy__'

export const deviceSaveIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)

export const deviceSavePlatformSchema = z.enum([
  'windows',
  'macos',
  'linux',
  'android',
  'ios',
  'web',
  'legacy',
])

export type DeviceSavePlatform = z.infer<typeof deviceSavePlatformSchema>

export const deviceSaveMetaSchema = z.object({
  id: deviceSaveIdSchema,
  name: z.string().trim().min(1).max(64),
  platform: deviceSavePlatformSchema,
  createdAt: z.number().finite().nonnegative(),
  updatedAt: z.number().finite().nonnegative(),
})

export type DeviceSaveMeta = z.infer<typeof deviceSaveMetaSchema>

export interface DeviceSaveOption extends DeviceSaveMeta {
  isLegacy?: boolean
}

const DEVICE_SAVE_KEY_PATTERN = /^device:([a-zA-Z0-9_-]{1,64}):(meta|preferences)$/

export function deviceMetaKey(saveId: string): string {
  return `device:${saveId}:meta`
}

export function devicePreferencesKey(saveId: string): string {
  return `device:${saveId}:preferences`
}

export function parseDeviceSaveKey(key: string): { saveId: string; field: 'meta' | 'preferences' } | null {
  const match = DEVICE_SAVE_KEY_PATTERN.exec(key)
  if (!match) return null
  return { saveId: match[1], field: match[2] as 'meta' | 'preferences' }
}

export function isDeviceSaveKey(key: string): boolean {
  return DEVICE_SAVE_KEY_PATTERN.test(key)
}

export function generateDeviceSaveId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const randomPart = Math.random().toString(36).slice(2, 12)
  return `dev-${Date.now().toString(36)}-${randomPart}`
}

export function detectDevicePlatform(): Exclude<DeviceSavePlatform, 'legacy'> {
  const electronPlatform = typeof window !== 'undefined' ? window.electronAPI?.platform : undefined
  if (electronPlatform === 'win32') return 'windows'
  if (electronPlatform === 'darwin') return 'macos'
  if (electronPlatform === 'linux') return 'linux'

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/windows/i.test(ua)) return 'windows'
  if (/mac os x|macintosh/i.test(ua)) return 'macos'
  if (/linux/i.test(ua)) return 'linux'
  return 'web'
}

export function getDefaultDeviceSaveName(platform: Exclude<DeviceSavePlatform, 'legacy'> = detectDevicePlatform()): string {
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron)
  switch (platform) {
    case 'windows':
      return isElectron ? 'Windows Desktop' : 'Windows'
    case 'macos':
      return isElectron ? 'macOS Desktop' : 'macOS'
    case 'linux':
      return isElectron ? 'Linux Desktop' : 'Linux'
    case 'android':
      return 'Android'
    case 'ios':
      return 'iOS'
    default:
      return 'Navegador'
  }
}

export function formatDevicePlatformLabel(platform: DeviceSavePlatform): string {
  switch (platform) {
    case 'windows':
      return 'Windows'
    case 'macos':
      return 'macOS'
    case 'linux':
      return 'Linux'
    case 'android':
      return 'Android'
    case 'ios':
      return 'iOS'
    case 'legacy':
      return 'Save anterior'
    default:
      return 'Navegador'
  }
}

export function sanitizeDeviceSaveName(raw: string, fallback = getDefaultDeviceSaveName()): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ').slice(0, 64).trim()
  return collapsed || fallback
}

export function createDeviceSaveMeta(
  name?: string,
  now = Date.now(),
  id = generateDeviceSaveId(),
  platform: Exclude<DeviceSavePlatform, 'legacy'> = detectDevicePlatform(),
): DeviceSaveMeta {
  return {
    id,
    name: sanitizeDeviceSaveName(name ?? '', getDefaultDeviceSaveName(platform)),
    platform,
    createdAt: now,
    updatedAt: now,
  }
}

export function sortDeviceSaves(saves: DeviceSaveOption[]): DeviceSaveOption[] {
  return [...saves].sort((a, b) => {
    if (Boolean(a.isLegacy) !== Boolean(b.isLegacy)) return a.isLegacy ? 1 : -1
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt
    if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

export interface RemoteDeviceSavesResult {
  saves: DeviceSaveOption[]
  revisions: Map<string, string>
  metaRevisionsSignature: string
  legacyPreferencesRevision?: string
}

export function computeDeviceMetaRevisionsSignature(revisions: Map<string, string>): string {
  const entries: string[] = []
  for (const [key, revision] of revisions.entries()) {
    const parsed = parseDeviceSaveKey(key)
    if (parsed?.field === 'meta' || key === LEGACY_PREFERENCES_KEY) {
      entries.push(`${key}=${revision}`)
    }
  }
  entries.sort()
  return entries.join('|')
}

export async function listRemoteDeviceSaves(
  remote: AccountRepository,
  existingRevisions?: Map<string, string>,
): Promise<RemoteDeviceSavesResult> {
  const revisions = existingRevisions ?? (await remote.list())
  const saves: DeviceSaveOption[] = []

  const metaEntries: Array<{ key: string; saveId: string; revision: string }> = []
  for (const [key, revision] of revisions.entries()) {
    const parsed = parseDeviceSaveKey(key)
    if (parsed?.field === 'meta') {
      metaEntries.push({ key, saveId: parsed.saveId, revision })
    }
  }

  for (const { key, saveId, revision } of metaEntries) {
    const entry = await remote.read(key, revision)
    if (!entry || entry.payload === null) continue
    const parsed = deviceSaveMetaSchema.safeParse(entry.payload)
    if (!parsed.success || parsed.data.id !== saveId) continue
    saves.push(parsed.data)
  }

  let legacyPreferencesRevision: string | undefined
  if (saves.length === 0) {
    const legacyRev = revisions.get(LEGACY_PREFERENCES_KEY)
    if (legacyRev) {
      const legacyEntry = await remote.read(LEGACY_PREFERENCES_KEY, legacyRev)
      if (legacyEntry && legacyEntry.payload !== null) {
        legacyPreferencesRevision = legacyRev
        saves.push({
          id: LEGACY_DEVICE_SAVE_ID,
          name: 'Save anterior da conta',
          platform: 'legacy',
          createdAt: 0,
          updatedAt: 0,
          isLegacy: true,
        })
      }
    }
  }

  return {
    saves: sortDeviceSaves(saves),
    revisions,
    metaRevisionsSignature: computeDeviceMetaRevisionsSignature(revisions),
    legacyPreferencesRevision,
  }
}

export async function deleteRemoteDeviceSave(remote: AccountRepository, saveId: string): Promise<boolean> {
  if (!deviceSaveIdSchema.safeParse(saveId).success) return false
  const revisions = await remote.list()
  const keys = [devicePreferencesKey(saveId), deviceMetaKey(saveId)]
  let allOk = true
  for (const key of keys) {
    const revision = revisions.get(key)
    if (!revision) continue
    const saved = await remote.write(key, revision, null)
    if (!saved) allOk = false
  }
  return allOk
}
