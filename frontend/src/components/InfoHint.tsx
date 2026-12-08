import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

export function InfoHint({ text }: { text: string }) {
  return <Tooltip><TooltipTrigger type="button" className="info-hint" aria-label={text}><Info size={16} aria-hidden="true" /></TooltipTrigger><TooltipContent>{text}</TooltipContent></Tooltip>
}
