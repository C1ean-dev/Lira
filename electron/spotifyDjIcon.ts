import fs from 'node:fs'
import path from 'node:path'
import { runtimeAssetPath } from './assetPaths'

export const SPOTIFY_DJ_ICON_FILE = 'tray-icon-dj.png'

export function resolveSpotifyDjIconPath(
  appPath: string,
  isPackaged: boolean,
  resourcesPath: string,
  exists: (candidate: string) => boolean = fs.existsSync,
): string {
  const candidates = [
    runtimeAssetPath(appPath, isPackaged, SPOTIFY_DJ_ICON_FILE),
    path.join(resourcesPath, SPOTIFY_DJ_ICON_FILE),
  ]
  const found = candidates.find(exists)
  if (!found) throw new Error('Ícone da bandeja do Spotify não encontrado.')
  return found
}
