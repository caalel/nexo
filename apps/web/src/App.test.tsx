import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

afterEach(cleanup)

it('increments the starter counter when clicked', async () => {
  const user = userEvent.setup()
  render(<App />)

  await user.click(screen.getByRole('button', { name: 'Count is 0' }))

  expect(screen.getByRole('button', { name: 'Count is 1' })).toBeDefined()
})
