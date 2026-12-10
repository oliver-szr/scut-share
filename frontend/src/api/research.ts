import { apiClient } from './client'

export interface SurveyInput {
  usage_frequency: string
  common_categories: string[]
  current_channels: string[]
  pain_points: string[]
  willingness: string
  concerns: string[]
  preferred_scope: string
  desired_features: string[]
  open_comment: string | null
  consent: boolean
}

export interface SurveyResponse extends Omit<SurveyInput, 'consent'> {
  id: number
  created_at: string
  updated_at: string
}

export interface CountItem { key: string; count: number }
export interface ResearchOverview {
  registered_users: number
  survey_responses: number
  usage_frequency: CountItem[]
  willingness: CountItem[]
  top_categories: CountItem[]
  top_concerns: CountItem[]
  borrow_funnel: {
    total_requests: number
    approved_or_beyond: number
    borrowed_or_beyond: number
    completed: number
    canceled_or_rejected: number
    on_time_completed: number
  }
  borrow_event_count: number
}

export const researchApi = {
  mySurvey: (signal?: AbortSignal) => apiClient.get('/research/survey/me', signal) as Promise<SurveyResponse>,
  submit: (payload: SurveyInput) => apiClient.post('/research/survey', payload) as Promise<SurveyResponse>,
  overview: (signal?: AbortSignal) => apiClient.get('/admin/research/overview', signal) as Promise<ResearchOverview>,
}
