import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApplicationNoteMenu } from './application-note-menu'
import '../../i18n'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('permanently closes when unavailable and ignores unavailable keyboard events', () => {
  const onSelect = vi.fn()
  const { rerender } = render(<ApplicationNoteMenu unavailable={false} onSelect={onSelect} />)
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('menu')).toBeDefined()
  rerender(<ApplicationNoteMenu unavailable onSelect={onSelect} />)
  const disabled = screen.getByRole<HTMLButtonElement>('button')
  expect(disabled.disabled).toBe(true)
  for (const token of ['disabled:cursor-not-allowed', 'disabled:bg-nexo-surface-muted', 'disabled:text-nexo-muted']) {
    expect(disabled.classList.contains(token)).toBe(true)
  }
  fireEvent.click(disabled)
  fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' })
  rerender(<ApplicationNoteMenu unavailable={false} onSelect={onSelect} />)
  expect(screen.queryByRole('menu')).toBeNull()
  expect(onSelect).not.toHaveBeenCalled()
})

it.each([15, 390])('keeps the popup within a shifted visual viewport at anchor x=%s', (left) => {
  const viewport = new EventTarget()
  Object.assign(viewport, { offsetLeft: 20, offsetTop: 100, width: 400, height: 250 })
  vi.stubGlobal('visualViewport', viewport)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute('role') === 'menu') {
      return { left: 0, top: 0, right: 160, bottom: 120, width: 160, height: 120 } as DOMRect
    }
    return { left, right: left + 44, top: 280, bottom: 324, width: 44, height: 44 } as DOMRect
  })
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(120)
  render(<ApplicationNoteMenu unavailable={false} onSelect={vi.fn()} />)
  fireEvent.click(screen.getByRole('button'))
  const menu = screen.getByRole('menu')
  expect(parseFloat(menu.style.left)).toBeGreaterThanOrEqual(28)
  expect(parseFloat(menu.style.left) + parseFloat(menu.style.width)).toBeLessThanOrEqual(412)
  expect(parseFloat(menu.style.top)).toBeGreaterThanOrEqual(108)
  expect(parseFloat(menu.style.top) + 120).toBeLessThanOrEqual(272)
  expect(parseFloat(menu.style.top) + parseFloat(menu.style.maxHeight)).toBeLessThanOrEqual(342)
  Object.assign(viewport, { width: 140, height: 120 })
  act(() => viewport.dispatchEvent(new Event('resize')))
  expect(parseFloat(menu.style.width)).toBeLessThanOrEqual(124)
})
