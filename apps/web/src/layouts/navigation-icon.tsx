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
      {name === 'opportunities' && <path d="M6 3.5h12v17l-6-4-6 4z" />}
      {name === 'applications' && (
        <>
          <rect x="3.5" y="7" width="17" height="13" rx="2.5" />
          <path d="M8 7V5.5A2.5 2.5 0 0110.5 3h3A2.5 2.5 0 0116 5.5V7M3.5 11.5c5.5 2.2 11.5 2.2 17 0M12 12v2" />
        </>
      )}
      {name === 'resumes' && (
        <>
          <rect x="3.5" y="7.5" width="13" height="13" rx="2" />
          <path d="M7.5 7.5v-2a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2" />
        </>
      )}
      {name === 'signOut' && <path d="M10 4.5H6.5A2.5 2.5 0 004 7v10a2.5 2.5 0 002.5 2.5H10M14 8.5l4 3.5-4 3.5M8.5 12H18" />}
      {name === 'collapse' && <path d="M13 7l-5 5 5 5M18 6v12" />}
      {name === 'expand' && <path d="M11 7l5 5-5 5M6 6v12" />}
      {name === 'menu' && <path d="M4 6h16M4 12h16M4 18h16" />}
      {name === 'close' && <path d="M6 6l12 12M6 18L18 6" />}
    </svg>
  )
}
