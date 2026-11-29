import { useTranslation } from 'react-i18next'
import { RecordActionsMenu } from '../../components/record-actions-menu'

export function ApplicationResumeMenu({ fileName, unavailable, onSelect }: {
  fileName: string
  unavailable: boolean
  onSelect: (action: 'replace' | 'unlink', trigger: HTMLButtonElement) => void
}) {
  const { t } = useTranslation()
  return <RecordActionsMenu
    unavailable={unavailable}
    onSelect={onSelect}
    label={t('resumes.fileActions', { name: fileName })}
    width={224}
    actions={[
      { id: 'replace', label: t('applicationResume.replace'), icon: 'M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-2l2 2M4 17l2 2a7 7 0 0 0 12-2' },
      { id: 'unlink', label: t('applicationResume.unlink'), icon: 'm9 15-2 2a4 4 0 0 1-6-6l4-4m10 2 2-2a4 4 0 0 1 6 6l-4 4M8 8l8 8M3 3l18 18', destructive: true },
    ]}
  />
}
