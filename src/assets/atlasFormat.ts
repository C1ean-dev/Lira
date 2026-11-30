import type { Element } from '@xmldom/xmldom'
import type { CustomAsset } from '../types/customAsset'
import { readSpriteFrame, spriteFrame } from './spriteFrame'
import { parseTextureAtlasRoot, parseXmlRoot, xmlEscape } from './atlasXml'

export interface AtlasRect { name: string; x: number; y: number; width: number; height: number }
export interface PersistedAtlas { xml: string; png: string }
export interface AtlasDocument { assets: CustomAsset[]; categories: string[]; deletedAssetIds?: string[] }
export { xmlEscape }

// A typed XML tree preserves editor metadata without embedding a second JSON catalog.
export function encodeValue(value: unknown, images: Map<string, string>): string {
  if (value === null || value === undefined) return '<Null/>'
  if (typeof value === 'string') {
    const frame = readSpriteFrame(value)
    if (frame) return `<Sprite image="${xmlEscape(images.get(frame.source) || frame.source)}" x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"/>`
    const image = images.get(value)
    return image ? `<Image>${xmlEscape(image)}</Image>` : `<String>${xmlEscape(value)}</String>`
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Número inválido no atlas')
    return `<Number>${value}</Number>`
  }
  if (typeof value === 'boolean') return `<Boolean>${value}</Boolean>`
  if (Array.isArray(value)) return `<Array>${value.map(v => encodeValue(v, images)).join('')}</Array>`
  if (typeof value !== 'object') throw new Error('Metadado não suportado')
  return `<Object>${Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => `<Entry key="${xmlEscape(k)}">${encodeValue(v, images)}</Entry>`).join('')}</Object>`
}

function elementChildren(element: Element): Element[] {
  const children: Element[] = []
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === child.ELEMENT_NODE) children.push(child as Element)
    else if (child.nodeType !== child.TEXT_NODE || child.textContent?.trim()) throw new Error('Metadados XML inválidos')
  }
  return children
}

function decodeElement(element: Element, image: (name: string) => string): unknown {
  switch (element.tagName) {
    case 'Array':
      return elementChildren(element).map(child => decodeElement(child, image))
    case 'Object': {
      const object: Record<string, unknown> = Object.create(null)
      for (const entry of elementChildren(element)) {
        const key = entry.getAttribute('key')
        if (entry.tagName !== 'Entry' || key === null || ['__proto__', 'prototype', 'constructor'].includes(key)
          || Object.prototype.hasOwnProperty.call(object, key)) throw new Error('Chave XML inválida')
        const children = elementChildren(entry)
        if (children.length !== 1) throw new Error('Entrada XML inválida')
        object[key] = decodeElement(children[0], image)
      }
      return object
    }
    case 'Sprite': {
      const source = element.getAttribute('image')
      const coordinates = ['x', 'y', 'width', 'height'].map(key => element.getAttribute(key) ?? '')
      if (!source || !coordinates.every(value => /^\d+$/.test(value)) || element.hasChildNodes()) throw new Error('Recorte XML inválido')
      const [x, y, width, height] = coordinates.map(Number)
      return spriteFrame(image(source), x, y, width, height)
    }
    case 'Null':
      if (element.hasChildNodes()) throw new Error('Metadados XML inválidos')
      return null
    default: {
      if (Array.from(element.childNodes).some(child => child.nodeType !== child.TEXT_NODE)) throw new Error('Metadados XML inválidos')
      const value = element.textContent ?? ''
      if (element.tagName === 'String') return value
      if (element.tagName === 'Image') return image(value)
      if (element.tagName === 'Number' && value && Number.isFinite(Number(value))) return Number(value)
      if (element.tagName === 'Boolean' && (value === 'true' || value === 'false')) return value === 'true'
      throw new Error('Metadados XML inválidos')
    }
  }
}

export function decodeValue(xml: string, image: (name: string) => string): unknown {
  return decodeElement(parseXmlRoot(xml), image)
}

export function serializeAtlas(document: AtlasDocument, rects: AtlasRect[], images: Map<string, string>, imagePath: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<TextureAtlas imagePath="${xmlEscape(imagePath)}" liraVersion="1">\n${rects.map(r => `  <SubTexture name="${xmlEscape(r.name)}" x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}"/>`).join('\n')}\n<LiraAssets>${encodeValue(document, images)}</LiraAssets>\n</TextureAtlas>\n`
}

export function parseAtlasFile(xml: string) {
  if (xml.includes('<!') || !xml.trimStart().startsWith('<?xml')) throw new Error('Estrutura XML do atlas inválida')
  const root = parseTextureAtlasRoot(xml)
  if (root.getAttribute('liraVersion') !== '1') throw new Error('Versão do atlas inválida')
  const metadata = elementChildren(root).filter(child => child.tagName === 'LiraAssets')
  const values = metadata.length === 1 ? elementChildren(metadata[0]) : []
  if (values.length !== 1) throw new Error('Metadados do atlas inválidos')
  return {
    root,
    readDocument(image: (name: string) => string): AtlasDocument {
      return validateAtlasDocument(decodeElement(values[0], image) as AtlasDocument)
    },
  }
}

export function parseAtlasDocument(xml: string, image: (name: string) => string): AtlasDocument {
  return parseAtlasFile(xml).readDocument(image)
}

/** Validate the catalog structure without copying image bytes into XML. */
export function validateAtlasDocument(doc: AtlasDocument): AtlasDocument {
  if (!doc || !Array.isArray(doc.assets) || !Array.isArray(doc.categories) || doc.categories.some(c => typeof c !== 'string')) throw new Error('Catálogo XML inválido')
  if (doc.deletedAssetIds !== undefined && (!Array.isArray(doc.deletedAssetIds) || doc.deletedAssetIds.some(id => typeof id !== 'string' || !id) || new Set(doc.deletedAssetIds).size !== doc.deletedAssetIds.length)) throw new Error('Exclusões do atlas inválidas')
  const ids = new Set<string>()
  for (const asset of doc.assets) {
    if (!asset || typeof asset.id !== 'string' || !asset.id || ids.has(asset.id) || typeof asset.name !== 'string' || !['avatar', 'furniture', 'floor', 'wall'].includes(asset.type) || !Array.isArray(asset.frames) || !Number.isFinite(asset.width) || !Number.isFinite(asset.height)) throw new Error('Asset XML inválido')
    ids.add(asset.id)
  }
  return doc
}

export function layoutSprites(sizes: { name: string; width: number; height: number }[]): { rects: AtlasRect[]; width: number; height: number } {
  const sorted = [...sizes].sort((a, b) => b.height - a.height || a.name.localeCompare(b.name))
  const width = Math.max(1, ...sorted.map(s => s.width), Math.min(4096, Math.ceil(Math.sqrt(sorted.reduce((n, s) => n + s.width * s.height, 0)))))
  let x = 0, y = 0, row = 0
  const rects = sorted.map(s => {
    if (s.width <= 0 || s.height <= 0 || s.width > 8192 || s.height > 8192) throw new Error('Imagem excede o limite do atlas')
    if (x + s.width > width) { x = 0; y += row; row = 0 }
    const r = { ...s, x, y }
    x += s.width; row = Math.max(row, s.height)
    return r
  })
  const height = Math.max(1, y + row)
  if (height > 16384) throw new Error('Atlas excede o limite de tamanho')
  return { rects, width: Math.max(width, ...sizes.map(s => s.width)), height }
}
