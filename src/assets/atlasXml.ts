import { DOMParser, onWarningStopParsing, type Element } from '@xmldom/xmldom'

export interface SubTexture {
  name: string
  x: number
  y: number
  width: number
  height: number
  frameX?: number
  frameY?: number
  frameWidth?: number
  frameHeight?: number
}

export interface TextureAtlasData {
  imagePath: string
  subTextures: Map<string, SubTexture>
  liraVersion?: string
}

export const xmlEscape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

export function parseXmlRoot(xml: string): Element {
  if (xml.includes('<!DOCTYPE')) throw new Error('DTD não permitido no XML do atlas')
  // Saved catalog strings can contain literal CRLF sequences.
  const parser = new DOMParser({ onError: onWarningStopParsing, normalizeLineEndings: source => source })
  const root = parser.parseFromString(xml, 'application/xml').documentElement
  if (!root) throw new Error('XML sem elemento raiz')
  return root
}

export function parseTextureAtlasRoot(xml: string): Element {
  const root = parseXmlRoot(xml)
  if (root.tagName !== 'TextureAtlas') throw new Error('Raiz TextureAtlas ausente')
  return root
}

const requiredCoordinates = ['x', 'y', 'width', 'height'] as const
const frameCoordinates = ['frameX', 'frameY', 'frameWidth', 'frameHeight'] as const

export function readTextureAtlas(root: Element): TextureAtlasData {
  const subTextures = new Map<string, SubTexture>()
  for (const node of Array.from(root.getElementsByTagName('SubTexture'))) {
    const name = node.getAttribute('name')
    const [x, y, width, height] = requiredCoordinates.map(key => Number.parseFloat(node.getAttribute(key) ?? ''))
    if (!name || ![x, y, width, height].every(Number.isFinite)) continue

    const sub: SubTexture = { name, x, y, width, height }
    for (const key of frameCoordinates) {
      const value = Number.parseFloat(node.getAttribute(key) ?? '')
      if (Number.isFinite(value)) sub[key] = value
    }
    subTextures.set(name, sub)
  }
  const liraVersion = root.getAttribute('liraVersion')
  return { imagePath: root.getAttribute('imagePath') ?? '', subTextures, ...(liraVersion ? { liraVersion } : {}) }
}
