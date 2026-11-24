import { useTranslation } from 'react-i18next'

export function ApplicationJobLink({ url }: { url: string }) {
  const { t } = useTranslation()
  const hostname = new URL(url).hostname

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('applications.openLink', { domain: hostname })}
      className="mt-1.5 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-xs font-medium text-nexo-muted transition-colors hover:text-nexo-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nexo-focus motion-reduce:transition-none"
    >
      <svg
        className="size-3.5 shrink-0 fill-none stroke-current"
        viewBox="0 0 24 24"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
      </svg>
      <span className="min-w-0 wrap-anywhere">{hostname}</span>
    </a>
  )
}
