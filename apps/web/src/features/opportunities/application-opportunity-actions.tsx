import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApplicationOpportunityDialog } from './application-opportunity-dialog'
import { ArchiveOpportunityDialog } from './archive-opportunity-dialog'
import { DeleteOpportunityDialog } from './delete-opportunity-dialog'
import type { Opportunity } from './opportunities-api'

interface ApplicationOpportunityActionsProps {
  opportunity: Opportunity
  onClose: () => void
  onChanged?: () => void
}

export function ApplicationOpportunityActions({ opportunity, onClose, onChanged }: ApplicationOpportunityActionsProps) {
  const { t } = useTranslation()
  const [action, setAction] = useState<'archive' | 'delete' | null>(null)

  function changed() {
    onChanged?.()
    onClose()
  }

  if (action === 'archive') {
    return (
      <ArchiveOpportunityDialog
        opportunity={opportunity}
        defaultReason={t('opportunities.applicationArchiveReason')}
        onClose={onClose}
        onArchived={changed}
      />
    )
  }

  if (action === 'delete') {
    return <DeleteOpportunityDialog opportunity={opportunity} onClose={onClose} onDeleted={changed} />
  }

  return (
    <ApplicationOpportunityDialog
      opportunity={opportunity}
      onClose={onClose}
      onArchive={() => setAction('archive')}
      onDelete={() => setAction('delete')}
    />
  )
}
