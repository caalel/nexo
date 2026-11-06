type DashboardIconName = 'arrow' | 'awaitingResponse' | 'inSelection' | 'offerReceived'

export function DashboardIcon({
  name,
  className = 'size-5',
}: {
  name: DashboardIconName
  className?: string
}) {
  return (
    <svg
      className={`${className} shrink-0 fill-none stroke-current`}
      viewBox="0 0 24 24"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'arrow' && <path d="M5 12h14M14 7l5 5-5 5" />}
      {name === 'awaitingResponse' && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v5l3 2" />
        </>
      )}
      {name === 'inSelection' && (
        <path d="M4 17.5V20h2.5M20 6.5V4h-2.5M5 8.5a7.5 7.5 0 0112.5-2.5M19 15.5a7.5 7.5 0 01-12.5 2.5M15 6.5l2.5-2.5-2.5-2.5M9 17.5l-2.5 2.5 2.5 2.5" />
      )}
      {name === 'offerReceived' && (
        <>
          <rect x="4" y="4.5" width="16" height="15" rx="2.5" />
          <path d="M9 12l2 2 4.5-4.5" />
        </>
      )}
    </svg>
  )
}
