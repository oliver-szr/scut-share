import { apiClient } from './client'
import type { ItemImage, ItemOwner } from './items'

export type TradeStatus = 'communicating' | 'pending' | 'reserved' | 'paid' | 'shipped' | 'after_sale' | 'rejected' | 'canceled' | 'completed' | 'refunded'
export type TradeRole = 'buyer' | 'seller'
export type TradeAction = 'accept' | 'reject' | 'cancel' | 'pay' | 'ship' | 'receive'
export interface Trade {
  id: number; item_id: number; buyer_id: number; seller_id: number; price_cents_snapshot: number
  payment_price_cents?: number | null
  note: string | null; status: TradeStatus; buyer_confirmed_at: string | null; seller_confirmed_at: string | null
  created_at: string; updated_at: string; completed_at: string | null
  fee_cents_snapshot: number | null; paid_at: string | null; shipped_at: string | null; received_at: string | null
  after_sale_reason: string | null; after_sale_status: 'requested' | 'approved' | 'rejected' | null
  after_sale_requested_at: string | null; after_sale_resolved_at: string | null; refunded_at: string | null
  item: { id: number; title: string; images: ItemImage[] }; buyer: ItemOwner; seller: ItemOwner
}
export interface TradeList { trades: Trade[]; total: number; page: number; page_size: number }
export const TRADE_STATUS_LABELS: Record<TradeStatus, string> = {
  communicating: '沟通中', pending: '待卖家处理', reserved: '待支付', paid: '待发货', shipped: '待收货', after_sale: '售后处理中', rejected: '已拒绝', canceled: '已取消', completed: '交易完成', refunded: '退款完成',
}

function parseTrade(data: unknown): Trade {
  if (typeof data !== 'object' || data === null || !('id' in data) || typeof data.id !== 'number' || !('status' in data) || !(String(data.status) in TRADE_STATUS_LABELS)) throw new Error('Invalid trade response')
  return data as Trade
}

export const tradesApi = {
  create: async (itemId: number, note: string) => parseTrade(await apiClient.post(`/items/${itemId}/trade-intents`, { note: note.trim() || null })),
  simulatePayment: async (itemId: number, priceCents: number) => parseTrade(await apiClient.post(
    `/items/${itemId}/simulated-payment`, { price_cents: priceCents },
  )),
  mine: async (role: TradeRole, page = 1, signal?: AbortSignal, record?: string | null): Promise<TradeList> => {
    const data = await apiClient.get(`/trades/mine?role=${role}&page=${record ? 1 : page}&page_size=20${record ? '&record_id=' + encodeURIComponent(record) : ''}`, signal)
    if (typeof data !== 'object' || data === null || !('trades' in data) || !Array.isArray(data.trades)) throw new Error('Invalid trade list response')
    return { ...(data as TradeList), trades: data.trades.map(parseTrade) }
  },
  action: async (id: number, action: TradeAction) => parseTrade(await apiClient.post(`/trades/${id}/${action}`)),
  pendingCount: async (signal?: AbortSignal) => await apiClient.get('/trades/pending-count', signal) as { count: number },
  requestAfterSale: async (id: number, reason: string) => parseTrade(await apiClient.post(`/trades/${id}/after-sale`, { reason })),
  resolveAfterSale: async (id: number, decision: 'approve' | 'reject') => parseTrade(await apiClient.post(`/trades/${id}/after-sale/${decision}`)),
}
