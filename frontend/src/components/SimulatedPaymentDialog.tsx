import { useRef, useState } from 'react'
import { errorMessage } from '../api/client'
import { tradesApi, type Trade } from '../api/trades'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog'
import { Spinner } from './ui/spinner'

export function SimulatedPaymentDialog({ itemId, title, priceCents, onPaid, onAbort }: {
  itemId: number
  title: string
  priceCents: number
  onPaid: (trade: Trade) => void
  onAbort: () => void
}) {
  const submitting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function completePayment() {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      const trade = await tradesApi.simulatePayment(itemId, priceCents)
      onPaid(trade)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) void completePayment() }}>
      <DialogContent className="simulated-payment" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>模拟付款</DialogTitle>
          <DialogDescription>关闭窗口即完成模拟付款，无需扫码。</DialogDescription>
        </DialogHeader>
        <div className="simulated-payment-summary">
          <span>{title}</span>
          <strong>¥{(priceCents / 100).toFixed(2)}</strong>
          <img src="/simulated-payment.png" alt="模拟付款演示二维码" width="172" height="172" />
        </div>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          {error && <Button variant="outline" disabled={busy} onClick={onAbort}>返回</Button>}
          <Button disabled={busy} onClick={() => void completePayment()}>
            {busy && <Spinner />}{busy ? '正在完成付款…' : error ? '重试付款' : '退出并完成模拟付款'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
