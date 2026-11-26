import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '../../i18n'
import { ApplicationNoteForm } from './application-note-form'

const fetch = vi.fn<typeof globalThis.fetch>()
beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('fetch', fetch)
  fetch.mockReset().mockResolvedValue(Response.json({ id: 'note', content: 'saved' }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it.each([false, true])('validates and counts trimmed Unicode content in editing=%s', async (editing) => {
  const beginOperation = vi.fn(() => true)
  render(<ApplicationNoteForm id="one" note={editing ? { id: 'note', content: 'old' } : undefined} unavailable={editing} beginOperation={beginOperation} endOperation={vi.fn()} onSaved={vi.fn()} />)
  const input = screen.getByRole('textbox') as HTMLTextAreaElement
  const form = screen.getByRole('form')

  fireEvent.change(input, { target: { value: ` ${'😀'.repeat(2500)}x \n` } })
  expect(screen.getByText('5,001 / 5,000')).toBeDefined()
  expect(screen.getByRole('alert')).toBeDefined()
  fireEvent.submit(form)
  expect(fetch).not.toHaveBeenCalled()
  expect(input.value.trim().length).toBe(5001)

  fireEvent.change(input, { target: { value: ` ${'😀'.repeat(2499)}\nx \n` } })
  expect(screen.getByText('5,000 / 5,000')).toBeDefined()
  fireEvent.submit(form)
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).content).toBe(`${'😀'.repeat(2499)}\nx`)
})

it.each([false, true])('validates empty, whitespace and ASCII boundaries in editing=%s', async (editing) => {
  await i18n.changeLanguage('pt-BR')
  render(<ApplicationNoteForm id="one" note={editing ? { id: 'note', content: '' } : undefined} unavailable={false} beginOperation={() => true} endOperation={vi.fn()} onSaved={vi.fn()} />)
  const input = screen.getByRole('textbox') as HTMLTextAreaElement
  for (const value of ['', ' \n\t ', 'x'.repeat(5001)]) {
    fireEvent.change(input, { target: { value } })
    fireEvent.submit(screen.getByRole('form'))
    expect(screen.getByRole('alert')).toBeDefined()
    expect(input.value).toBe(value)
    expect(fetch).not.toHaveBeenCalled()
  }
  fireEvent.change(input, { target: { value: 'x'.repeat(4999) } })
  expect(screen.getByText('4.999 / 5.000')).toBeDefined()
  fireEvent.submit(screen.getByRole('form'))
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
})
