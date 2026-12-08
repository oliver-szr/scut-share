import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

window.matchMedia ??= (query: string) => ({
  matches: false, media: query, onchange: null,
  addListener: () => {}, removeListener: () => {},
  addEventListener: () => {}, removeEventListener: () => {},
  dispatchEvent: () => false,
})

globalThis.ResizeObserver ??= class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

Element.prototype.animate ??= (() => ({
  finished: Promise.resolve(), cancel() {}, finish() {}, play() {}, pause() {}, reverse() {},
  addEventListener() {}, removeEventListener() {},
})) as unknown as typeof Element.prototype.animate

afterEach(() => cleanup())
