import type { ApplicationStatus } from './applications-api'

export const statusColors = {
  neutral: {
    background: 'bg-nexo-surface-muted',
    text: 'text-nexo-muted',
  },
  positive: {
    background: 'bg-nexo-success-soft',
    text: 'text-nexo-success',
  },
  inactive: {
    background: 'bg-nexo-surface',
    text: 'text-nexo-inactive',
  },
}

export const statusPresentation = {
  AWAITING_RESPONSE: {
    group: 'open',
    tone: 'neutral',
  },
  IN_PROGRESS: {
    group: 'open',
    tone: 'neutral',
  },
  OFFER_RECEIVED: {
    group: 'offers',
    tone: 'positive',
  },
  HIRED: {
    group: 'closed',
    tone: 'positive',
  },
  REJECTED: {
    group: 'closed',
    tone: 'inactive',
  },
  WITHDRAWN: {
    group: 'closed',
    tone: 'inactive',
  },
  NO_RESPONSE: {
    group: 'closed',
    tone: 'inactive',
  },
} satisfies Record<ApplicationStatus, { group: 'open' | 'offers' | 'closed'; tone: keyof typeof statusColors }>

