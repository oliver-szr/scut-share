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

globalThis.IntersectionObserver ??= class IntersectionObserver {
  root = null
  rootMargin = ''
  thresholds = []
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

if (typeof globalThis.SVGGeometryElement === 'undefined') {
  Object.defineProperty(globalThis, 'SVGGeometryElement', {
    value: SVGElement,
    configurable: true,
  })
}

Element.prototype.animate ??= (() => ({
  finished: Promise.resolve(), cancel() {}, finish() {}, play() {}, pause() {}, reverse() {},
  addEventListener() {}, removeEventListener() {},
})) as unknown as typeof Element.prototype.animate
Element.prototype.getAnimations ??= (() => []) as typeof Element.prototype.getAnimations

afterEach(() => cleanup())
