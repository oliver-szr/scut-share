import { apiClient } from './client'

export const guideApi = {
  complete: () => apiClient.post('/guide/complete') as Promise<{ completed: boolean }>,
}
