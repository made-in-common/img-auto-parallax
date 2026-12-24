import { afterEach, describe, expect, it, vi } from 'vitest'
import { createParallaxMotion } from '../src/motion'

function preference(initial = true) {
  let reduced = initial
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  Object.defineProperty(query, 'matches', {
    get: () => reduced,
  })
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation(value => value === query.media
    ? query
    : matchMedia(value))
  return {
    query,
    set(value: boolean) {
      reduced = value
      query.dispatchEvent(new Event('change'))
    },
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('idle sway and reduced motion', () => {
  it('keeps the initial frame still under reduce without changing the configured idle mode', () => {
    preference()
    const motion = createParallaxMotion({ idle: 'sway', trigger: 'manual', smoothing: 0 })
    motion.connect()
    expect(motion.step(0).pointer).toEqual([0, 0])
    expect(motion.step(16000)).toMatchObject({
      pointer: [0, 0],
      active: false,
    })
    motion.dispose()
  })

  it('stops at the rendered position, wakes on resume, and keeps an explicit pause', () => {
    const media = preference(false)
    const onChange = vi.fn()
    const motion = createParallaxMotion({ idle: 'sway', smoothing: 300, onChange })
    motion.connect()
    const before = motion.step(100).pointer
    expect(before.some(value => value !== 0)).toBe(true)
    media.set(true)
    expect(motion.step(200).pointer).toEqual(before)
    expect(motion.step(16000).pointer).toEqual(before)
    onChange.mockClear()
    media.set(false)
    expect(onChange).toHaveBeenCalledOnce()
    expect(motion.step(17000).pointer).not.toEqual(before)
    motion.configure({ idle: 'none' })
    motion.reset()
    media.set(true)
    media.set(false)
    expect(motion.step(18000)).toMatchObject({
      pointer: [0, 0],
      active: false,
    })
    motion.dispose()
  })

  it('preserves hover and manual input under reduce', () => {
    preference()
    const element = document.createElement('div')
    element.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100)
    document.body.append(element)
    const motion = createParallaxMotion({
      element,
      idle: 'sway',
      trigger: 'hover',
      smoothing: 0,
    })
    motion.connect()
    element.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: 150, clientY: 25 }))
    expect(motion.step(100).pointer).toEqual([0.5, -0.5])
    element.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    expect(motion.step(200).pointer).toEqual([0, 0])
    motion.setPointer(-0.4, 0.7)
    expect(motion.step(300).pointer).toEqual([-0.4, 0.7])
    motion.dispose()
  })

  it('removes the media listener and rereads the preference when reconnected', () => {
    const media = preference(false)
    const onChange = vi.fn()
    const motion = createParallaxMotion({ idle: 'sway', onChange })
    motion.connect()
    motion.disconnect()
    onChange.mockClear()
    media.set(true)
    expect(onChange).not.toHaveBeenCalled()
    motion.connect()
    motion.reset()
    expect(motion.step(100).pointer).toEqual([0, 0])
    onChange.mockClear()
    media.set(false)
    expect(onChange).toHaveBeenCalledOnce()
    motion.dispose()
    onChange.mockClear()
    media.set(true)
    expect(onChange).not.toHaveBeenCalled()
  })
  it('allows an explicit playback override and can revoke it without changing idle', () => {
    const media = preference()
    const motion = createParallaxMotion({ idle: 'sway', ignoreReducedMotion: true, smoothing: 0 })
    motion.connect()
    expect(motion.step(100).pointer.some(value => value !== 0)).toBe(true)
    media.set(false)
    media.set(true)
    const playing = motion.step(200).pointer
    expect(motion.step(1200).pointer).not.toEqual(playing)
    motion.configure({ ignoreReducedMotion: false })
    const stopped = motion.step(1300).pointer
    expect(motion.step(15000).pointer).toEqual(stopped)
    motion.configure({ idle: 'none', ignoreReducedMotion: true })
    motion.reset()
    media.set(false)
    media.set(true)
    expect(motion.step(16000)).toMatchObject({
      pointer: [0, 0],
      active: false,
    })
    motion.dispose()
  })
})
