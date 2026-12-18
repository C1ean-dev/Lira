import { expect, it } from 'vitest'
import { transcriptionTransferGroup } from '../../../scripts/transcription-transfer-group.mjs'

it('counts only actual HTTPS jsDelivr requests as dependencies', () => {
  expect(transcriptionTransferGroup('https://cdn.jsdelivr.net/npm/asset')).toBe('dependencies')
  for (const input of [
    'https://model.example.test/?cdn.jsdelivr.net',
    'https://cdn.jsdelivr.net.example.test/asset',
    'https://cdn.jsdelivr.net@model.example.test/asset',
    'http://cdn.jsdelivr.net/npm/asset',
    'invalid',
  ]) {
    expect(transcriptionTransferGroup(input)).toBe('model')
  }
})
