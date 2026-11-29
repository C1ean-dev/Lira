import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { SPOTIFY_DJ_ICON_FILE, resolveSpotifyDjIconPath } from '../../../electron/spotifyDjIcon'

function decodeRgbaPng(filePath: string) {
  const png = fs.readFileSync(filePath)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  expect(png[25]).toBe(6) // RGBA

  const idatChunks: Buffer[] = []
  let offset = 8
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset)
    const type = png.subarray(offset + 4, offset + 8).toString('ascii')
    const data = png.subarray(offset + 8, offset + 8 + length)
    if (type === 'IDAT') idatChunks.push(data)
    offset += 12 + length
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks))
  const stride = 1 + width * 4
  expect(raw.length).toBe(height * stride)

  const pixels: Array<{ r: number; g: number; b: number; a: number }> = []
  for (let y = 0; y < height; y++) {
    expect(raw[y * stride]).toBe(0)
    for (let x = 0; x < width; x++) {
      const idx = y * stride + 1 + x * 4
      pixels.push({ r: raw[idx], g: raw[idx + 1], b: raw[idx + 2], a: raw[idx + 3] })
    }
  }
  return { width, height, pixels }
}

describe('Spotify DJ green lyre icon', () => {
  it('resolves the DJ tray/window icon in dev, packaged, and resources fallback paths', () => {
    expect(SPOTIFY_DJ_ICON_FILE).toBe('tray-icon-dj.png')

    expect(
      resolveSpotifyDjIconPath(
        '/app',
        false,
        '/resources',
        candidate => candidate.replaceAll('\\', '/') === '/app/public/tray-icon-dj.png',
      ).replaceAll('\\', '/'),
    ).toBe('/app/public/tray-icon-dj.png')

    expect(
      resolveSpotifyDjIconPath(
        '/app',
        true,
        '/resources',
        candidate => candidate.replaceAll('\\', '/') === '/app/dist/tray-icon-dj.png',
      ).replaceAll('\\', '/'),
    ).toBe('/app/dist/tray-icon-dj.png')

    expect(
      resolveSpotifyDjIconPath(
        '/app',
        true,
        '/resources',
        candidate => candidate.replaceAll('\\', '/') === '/resources/tray-icon-dj.png',
      ).replaceAll('\\', '/'),
    ).toBe('/resources/tray-icon-dj.png')

    expect(() => resolveSpotifyDjIconPath('/app', true, '/resources', () => false)).toThrow(
      /Ícone da bandeja do Spotify/,
    )
  })

  it.each([
    path.resolve('public/tray-icon-dj.png'),
    path.resolve('electron/resources/tray-icon-dj.png'),
  ])('ships a transparent green lyre PNG at %s', filePath => {
    expect(fs.existsSync(filePath)).toBe(true)
    const { pixels } = decodeRgbaPng(filePath)
    const hasTransparent = pixels.some(p => p.a === 0)
    const hasGreenLyre = pixels.some(p => p.a > 200 && p.g > p.r + 40 && p.g > p.b + 40)
    const hasBrightWhite = pixels.some(p => p.a > 200 && p.r > 220 && p.g > 220 && p.b > 220)

    expect(hasTransparent).toBe(true)
    expect(hasGreenLyre).toBe(true)
    expect(hasBrightWhite).toBe(false)
  })
})
