import { useTranslation } from 'react-i18next'
import { RecordActionsMenu } from '../../components/record-actions-menu'

export function ApplicationNoteMenu({ unavailable, onSelect }: {
  unavailable: boolean
  onSelect: (action: 'edit' | 'delete', trigger: HTMLButtonElement) => void
}) {
  const { t } = useTranslation()
  return <RecordActionsMenu
    unavailable={unavailable}
    onSelect={onSelect}
    label={t('applicationNotes.actions')}
    actions={[
      { id: 'edit', label: t('applicationDetails.edit'), icon: 'M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z' },
      { id: 'delete', label: t('applicationNotes.deleteAction'), icon: 'M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6', destructive: true },
    ]}
  />
}
