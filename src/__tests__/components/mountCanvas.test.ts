// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { mountCanvas } from '../../utils/mountCanvas'

it.each([true, false])('replaces the canvas host content with replaceChildren available: %s', (hasReplaceChildren) => {
  const host = document.createElement('div')
  host.append(document.createElement('canvas'), 'old content')
  if (!hasReplaceChildren) Object.defineProperty(host, 'replaceChildren', { value: undefined })

  const canvas = document.createElement('canvas')
  mountCanvas(host, canvas)

  expect(Array.from(host.childNodes)).toEqual([canvas])
})
