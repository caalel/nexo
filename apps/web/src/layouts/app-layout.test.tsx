import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../App'
import { i18n } from '../i18n'

const { useSession, signOut } = vi.hoisted(() => ({ useSession: vi.fn(), signOut: vi.fn() }))
vi.mock('../lib/auth-client', () => ({ authClient: { useSession, signOut } }))

let desktop: EventTarget & { matches: boolean }

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])))
  localStorage.clear()
  await i18n.changeLanguage('pt-BR')
  useSession.mockReturnValue({ data: { user: { id: 'user-id' } }, isPending: false })
  window.history.replaceState(null, '', '/dashboard')
  desktop = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => desktop)
  // Model only visibility; jsdom cannot verify native focus containment or restoration.
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true
  })
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false
  })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  document.body.style.overflow = ''
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('navigates between the four authenticated sections and marks the active route', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const sidebar = screen.getByRole('complementary', { name: i18n.t('navigation.desktop') })
  const navigation = within(sidebar).getByRole('navigation')
  const sections = ['dashboard', 'opportunities', 'applications', 'resumes'] as const

  expect(within(navigation).getAllByRole('link')).toHaveLength(4)

  for (const section of sections) {
    const link = within(navigation).getByRole('link', { name: i18n.t(`navigation.${section}`) })

    await user.click(link)

    expect(window.location.pathname).toBe(`/${section}`)
    expect(link.getAttribute('aria-current')).toBe('page')
    expect(within(navigation).getAllByRole('link').filter((item) => item.hasAttribute('aria-current'))).toHaveLength(1)
    if (section !== 'dashboard') {
      expect(screen.getByRole('heading', { name: i18n.t(`navigation.${section}`) })).toBeDefined()
    }
    expect(screen.getByRole('complementary', { name: i18n.t('navigation.desktop') })).toBe(sidebar)
  }
})

it('changes the desktop sidebar only by its toggle and restores the persisted preference', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<App />, { wrapper: BrowserRouter })
  const toggle = screen.getByRole('button', { name: i18n.t('navigation.collapse') })

  expect(toggle.getAttribute('aria-expanded')).toBe('true')

  await user.click(toggle)

  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(localStorage.getItem('nexo.sidebar.collapsed')).toBe('true')
  const sidebar = screen.getByRole('complementary', { name: i18n.t('navigation.desktop') })
  const dashboard = within(sidebar).getByRole('link', { name: i18n.t('navigation.dashboard') })
  expect(dashboard.getAttribute('aria-current')).toBe('page')

  await user.hover(sidebar)
  await user.hover(dashboard)

  expect(toggle.getAttribute('aria-expanded')).toBe('false')

  unmount()
  render(<App />, { wrapper: BrowserRouter })

  const restoredToggle = screen.getByRole('button', { name: i18n.t('navigation.expand') })
  expect(restoredToggle.getAttribute('aria-expanded')).toBe('false')

  await user.click(restoredToggle)

  expect(restoredToggle.getAttribute('aria-expanded')).toBe('true')
  expect(localStorage.getItem('nexo.sidebar.collapsed')).toBe('false')
})

it('opens the mobile menu as a native modal and closes it on a cancel request', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = screen.getByRole('button', { name: i18n.t('navigation.open') })

  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(trigger)

  const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: i18n.t('navigation.mobile') })
  expect(dialog).toBeInstanceOf(HTMLDialogElement)
  expect(dialog.showModal).toHaveBeenCalledTimes(1)
  expect(dialog.open).toBe(true)

  fireEvent(dialog, new Event('cancel', { cancelable: true }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(dialog.close).toHaveBeenCalled()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
})

it('closes the mobile menu through its close button and the backdrop', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = screen.getByRole('button', { name: i18n.t('navigation.open') })
  await user.click(trigger)

  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('navigation.close') }))

  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(trigger)
  await user.click(screen.getByRole('dialog'))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
})

it('closes the mobile dialog on a desktop viewport change and restores the previous scrolling setting', async () => {
  document.body.style.overflow = 'auto'
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(screen.getByRole('button', { name: i18n.t('navigation.open') }))

  expect(document.body.style.overflow).toBe('hidden')

  act(() => {
    desktop.matches = true
    desktop.dispatchEvent(new Event('change'))
  })

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.body.style.overflow).toBe('auto')
})

it('closes mobile navigation when selecting a section and marks its destination active', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  const trigger = screen.getByRole('button', { name: i18n.t('navigation.open') })
  await user.click(trigger)

  await user.click(within(screen.getByRole('dialog')).getByRole('link', { name: i18n.t('navigation.opportunities') }))

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(window.location.pathname).toBe('/opportunities')

  await user.click(trigger)

  expect(within(screen.getByRole('dialog')).getByRole('link', {
    name: i18n.t('navigation.opportunities'),
  }).getAttribute('aria-current')).toBe('page')
})

it('keeps mobile logout failures visible and uses the shared logout action on retry', async () => {
  signOut.mockResolvedValueOnce({ data: null, error: { status: 500, message: 'Internal details' } })
  signOut.mockImplementationOnce(async () => {
    useSession.mockReturnValue({ data: null, isPending: false })
    return { data: { success: true }, error: null }
  })
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(screen.getByRole('button', { name: i18n.t('navigation.open') }))
  const dialog = screen.getByRole('dialog')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('navigation.signOut') }))

  expect(window.location.pathname).toBe('/dashboard')
  expect(within(dialog).getByRole('alert').textContent).toBe(i18n.t('navigation.signOutFailed'))
  expect(within(dialog).getByRole('alert').textContent).not.toContain('Internal details')

  await user.click(within(dialog).getByRole('button', { name: i18n.t('navigation.signOut') }))

  expect(signOut).toHaveBeenCalledTimes(2)
  expect(window.location.pathname).toBe('/login')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('changes language within mobile navigation and closes only the language menu on Escape', async () => {
  const user = userEvent.setup()
  render(<App />, { wrapper: BrowserRouter })
  await user.click(screen.getByRole('button', { name: i18n.t('navigation.open') }))
  const dialog = screen.getByRole('dialog')
  const selector = within(dialog).getByRole('button', { name: i18n.t('common.languageSelector') })

  await user.click(selector)
  const selectedLanguage = within(dialog).getByRole('menuitemradio', { checked: true })

  expect(fireEvent.keyDown(selectedLanguage, { key: 'Escape' })).toBe(false)

  expect(screen.queryByRole('menu')).toBeNull()
  expect(screen.getByRole('dialog')).toBe(dialog)
  expect(document.activeElement).toBe(selector)

  await user.click(selector)
  await user.click(within(dialog).getByRole('menuitemradio', { checked: false }))

  expect(i18n.resolvedLanguage).toBe('en')
  expect(localStorage.getItem('nexo.language')).toBe('en')
  expect(window.location.pathname).toBe('/dashboard')
  expect(within(dialog).getByRole('link', { name: i18n.t('navigation.opportunities') })).toBeDefined()
  expect(screen.getByRole('dialog')).toBe(dialog)
})
