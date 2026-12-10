import { apiClient } from './client'

export type XiaomanModel = 'deepseek-flash' | 'deepseek-v4-pro'
export type XiaomanSettings = { configured: boolean; model: XiaomanModel }
export type ChatTurn = { role: 'user' | 'assistant'; content: string }

export const xiaomanApi = {
  settings: () => apiClient.get('/xiaoman/settings') as Promise<XiaomanSettings>,
  saveSettings: (model: XiaomanModel, apiKey?: string) => apiClient.put('/xiaoman/settings', {
    model, ...(apiKey ? { api_key: apiKey } : {}),
  }) as Promise<XiaomanSettings>,
  deleteSettings: () => apiClient.delete('/xiaoman/settings'),
  testConnection: () => apiClient.post('/xiaoman/settings/test', undefined, undefined, 40000) as Promise<{ connected: boolean }>,
  chat: (message: string, history: ChatTurn[]) => apiClient.post('/xiaoman/chat', { message, history }, undefined, 40000) as Promise<{ reply: string }>,
}
