import type { Ref } from 'react'

interface SearchFieldProps {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
}

export function SearchField({ id, label, placeholder, value, onChange, inputRef }: SearchFieldProps) {
  return (
    <div className="grid min-w-0 flex-1 gap-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative min-w-0">
        <svg
          className="pointer-events-none absolute top-3.5 left-3.5 size-4 fill-none stroke-current text-nexo-muted"
          viewBox="0 0 24 24"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
        <input
          ref={inputRef}
          id={id}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="h-11 w-full min-w-0 rounded-lg border border-nexo-border-control bg-nexo-surface pr-3.5 pl-10 text-sm text-nexo-text placeholder:text-nexo-muted hover:border-nexo-border-hover focus-visible:border-nexo-focus focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus"
        />
      </div>
    </div>
  )
}
