import { createRef, useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { SearchField } from './search-field'

afterEach(cleanup)

it('provides a labeled controlled search input and exposes its reference for focus', async () => {
  const inputRef = createRef<HTMLInputElement>()
  function SearchForm() {
    const [search, setSearch] = useState('')

    return (
      <SearchField
        id="records-search"
        label="Search records"
        placeholder="Title or company"
        value={search}
        onChange={setSearch}
        inputRef={inputRef}
      />
    )
  }
  const user = userEvent.setup()
  render(<SearchForm />)
  const search = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search records' })

  await user.click(screen.getByText('Search records'))

  expect(document.activeElement).toBe(search)
  expect(search.placeholder).toBe('Title or company')

  await user.type(search, '  Nexo  ')

  expect(search.value).toBe('  Nexo  ')

  await user.clear(search)
  search.blur()
  inputRef.current?.focus()

  expect(search.value).toBe('')
  expect(document.activeElement).toBe(search)
})
