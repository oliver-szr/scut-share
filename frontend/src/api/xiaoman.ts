import { apiClient } from './client'

export type XiaomanUsage = { configured: boolean; used: number; limit: number; remaining: number }
export type ChatTurn = { role: 'user' | 'assistant'; content: string }

export const xiaomanApi = {
  usage: () => apiClient.get('/xiaoman/usage') as Promise<XiaomanUsage>,
  chat: (message: string, history: ChatTurn[]) => apiClient.post('/xiaoman/chat', { message, history }, undefined, 40000) as Promise<{ reply: string; remaining: number }>,
}
