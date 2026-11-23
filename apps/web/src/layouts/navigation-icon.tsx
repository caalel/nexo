type IconName =
  | 'dashboard'
  | 'opportunities'
  | 'applications'
  | 'resumes'
  | 'signOut'
  | 'expand'
  | 'collapse'
  | 'menu'
  | 'close'

export function NavigationIcon({ name, className = 'size-5' }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`${className} shrink-0 fill-none stroke-current`}
      viewBox="0 0 24 24"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'dashboard' && (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </>
      )}
      {name === 'opportunities' && (
        <>
          <rect x="4" y="7" width="16" height="13" rx="2" />
          <path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M4 12h16M10 12v2h4v-2" />
        </>
      )}
      {name === 'applications' && <path d="M20 4 4 10l7 3 3 7 6-16ZM11 13l9-9" />}
      {name === 'resumes' && (
        <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5ZM14 3v5h5M9 12h6M9 16h6" />
      )}
      {name === 'signOut' && <path d="M10 4.5H6.5A2.5 2.5 0 004 7v10a2.5 2.5 0 002.5 2.5H10M14 8.5l4 3.5-4 3.5M8.5 12H18" />}
      {name === 'collapse' && <path d="M13 7l-5 5 5 5M18 6v12" />}
      {name === 'expand' && <path d="M11 7l5 5-5 5M6 6v12" />}
      {name === 'menu' && <path d="M4 6h16M4 12h16M4 18h16" />}
      {name === 'close' && <path d="M6 6l12 12M6 18L18 6" />}
    </svg>
  )
}
