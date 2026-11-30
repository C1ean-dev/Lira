import fs from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { imageIdentity, imageNamePattern, openLibrary, libraryImagePath, libraryCutFolder, type LibraryLocation, type LibraryPacket } from '../src/assets/individualLibrary'
import { createLatestWriter } from './latestWriter'
import { spriteXmlBySheet } from '../src/assets/sourceSprites'

async function publishFile(target: string, bytes: Buffer | string): Promise<void> {
  const temporary = path.join(path.dirname(target), `.image-${randomUUID()}.tmp`)
  try {
    await fs.writeFile(temporary, bytes, { flag: 'wx' })
    for (let attempt = 0; ; attempt++) {
      try { await fs.rename(temporary, target); break }
      catch (error) {
        if (attempt >= 10 || !['EBUSY', 'EPERM', 'EACCES'].includes((error as NodeJS.ErrnoException).code || '')) throw error
        await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)))
      }
    }
  } finally { await fs.unlink(temporary).catch(() => {}) }
}

async function writeImage(target: string, bytes: Buffer): Promise<void> {
  try { if ((await fs.readFile(target)).equals(bytes)) return }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  // A crash must never leave a partially written image under its final hash.
  // Existing valid files keep their timestamps; interrupted legacy writes heal.
  await publishFile(target, bytes)
}

export async function readIndividualLibrary(directory: string): Promise<LibraryLocation | null> {
  let json: string
  try { json = await fs.readFile(path.join(directory, 'catalog.json'), 'utf8') }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
  const catalog = JSON.parse(json)
  // Validate metadata only. Images are immutable and loaded by the renderer on demand.
  openLibrary(catalog, name => name)
  return { catalog, baseUrl: pathToFileURL(directory + path.sep).href }
}
export async function writeIndividualLibrary(directory: string, packet: LibraryPacket): Promise<void> {
  const document = openLibrary(packet.catalog, name => name)
  const pending = Object.entries(packet.images)
  for (const [name, data] of pending) {
    if (!imageNamePattern.test(name) || !packet.catalog.images.includes(name) || await imageIdentity(data) !== name) throw new Error('Assinatura da imagem inválida')
  }
  // Content-addressed files are never overwritten or reclaimed while a renderer
  // could still reference an earlier catalog. Only metadata is replaced.
  for (const [name, data] of pending) {
    const target = path.join(directory, libraryImagePath(packet.catalog, name))
    await fs.mkdir(path.dirname(target), { recursive: true })
    await writeImage(target, Buffer.from(data.split(',')[1], 'base64'))
  }
  let previous: LibraryLocation | null | undefined
  const getPrevious = async () => {
    if (previous === undefined) previous = await readIndividualLibrary(directory)
    return previous
  }
  for (const name of packet.catalog.images) {
    const target = path.join(directory, libraryImagePath(packet.catalog, name))
    try { await fs.access(target) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      // Renames and upgrades can still refer to the previous on-disk layout.
      const prev = await getPrevious()
      const oldPath = prev?.catalog.images.includes(name) ? libraryImagePath(prev.catalog, name) : `images/${name}`
      const bytes = await fs.readFile(path.join(directory, oldPath))
      const mime = name.endsWith('.jpg') ? 'image/jpeg' : `image/${name.split('.').pop()}`
      if (await imageIdentity(`data:${mime};base64,${bytes.toString('base64')}`) !== name) throw new Error('Imagem salva corrompida')
      await fs.mkdir(path.dirname(target), { recursive: true })
      await writeImage(target, bytes)
    }
  }
  const images = new Set(packet.catalog.images)
  for (const asset of document.assets) {
    const sheets = spriteXmlBySheet(asset, name => images.has(name)
      ? path.posix.relative(libraryCutFolder(asset, name), libraryImagePath(packet.catalog, name))
      : undefined)
    for (const [name, xml] of sheets) {
      const folder = path.join(directory, libraryCutFolder(asset, name))
      await fs.mkdir(folder, { recursive: true })
      const xmlTarget = path.join(folder, 'sprite.xml')
      try {
        if (await fs.readFile(xmlTarget, 'utf8') === xml) continue
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
      await publishFile(xmlTarget, xml)
    }
  }
  await publishFile(path.join(directory, 'catalog.json'), JSON.stringify(packet.catalog))
}
export async function stageBundledLibraryImages(directory: string, packet: LibraryPacket, bundledDirectory: string): Promise<void> {
  openLibrary(packet.catalog, name => name, false)
  const bundled = await readIndividualLibrary(bundledDirectory)
  let local: LibraryLocation | null | undefined
  const getLocal = async () => {
    if (local === undefined) local = await readIndividualLibrary(directory)
    return local
  }
  for (const name of packet.catalog.images) {
    if (Object.prototype.hasOwnProperty.call(packet.images, name)) continue
    const target = path.join(directory, libraryImagePath(packet.catalog, name))
    try { await fs.access(target); continue }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    const localLib = await getLocal()
    let bytes: Buffer
    const previous = localLib?.catalog.images.includes(name) ? libraryImagePath(localLib.catalog, name) : `images/${name}`
    try { bytes = await fs.readFile(path.join(directory, previous)) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      bytes = await fs.readFile(path.join(bundledDirectory, bundled ? libraryImagePath(bundled.catalog, name) : `images/${name}`))
    }
    const mime = name.endsWith('.jpg') ? 'image/jpeg' : `image/${name.split('.').pop()}`
    if (await imageIdentity(`data:${mime};base64,${bytes.toString('base64')}`) !== name) throw new Error('Imagem distribuída corrompida')
    await fs.mkdir(path.dirname(target), { recursive: true })
    await writeImage(target, bytes)
  }
}
export const writeIndividualLibraryLatest = createLatestWriter(writeIndividualLibrary)
