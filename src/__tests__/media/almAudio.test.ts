import { expect, it } from 'vitest'
import { planAudioStart } from '../../media/almAudio'

it('snaps neighbouring buffers to the exact end of the previous one', () => {
  // Wall-clock targets jitter by fractions of a millisecond; without the
  // snap each boundary overlaps or gaps, which is heard as hiss.
  const first = planAudioStart(10, null, 9.9, 0.02)!
  expect(first).toEqual({ start: 10, offset: 0, end: 10.02 })
  const early = planAudioStart(10.0198, first.end, 9.95, 0.02)!
  expect(early.start).toBe(first.end)
  const late = planAudioStart(10.0403, early.end, 9.97, 0.02)!
  expect(late.start).toBe(early.end)
  expect(late.end).toBeCloseTo(10.06, 10)
})

it('re-anchors after a real timeline jump instead of snapping', () => {
  const plan = planAudioStart(11, 10.02, 10.9, 0.02)!
  expect(plan.start).toBe(11)
})

it('trims a slightly late buffer and drops a mostly late one', () => {
  const trimmed = planAudioStart(10, null, 10.005, 0.02)!
  expect(trimmed.start).toBe(10.005)
  expect(trimmed.offset).toBeCloseTo(0.005, 10)
  expect(trimmed.end).toBeCloseTo(10.02, 10)
  expect(planAudioStart(10, null, 10.015, 0.02)).toBeNull()
})
