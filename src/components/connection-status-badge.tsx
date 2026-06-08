'use client'

import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useConnections } from '@/hooks/use-connections'
import {
  Wifi,
  WifiOff,
  Loader2,
  AlertCircle,
  Settings2,
} from 'lucide-react'

interface ConnectionStatusBadgeProps {
  toolType: 'rfdiffusion' | 'rfantibody' | 'proteinmpnn'
  showLabel?: boolean
  compact?: boolean
}

/**
 * Shows a small badge indicating whether the given tool has an available connection.
 * Uses the shared `useConnections` hook which auto-refreshes every 60s.
 */
export function ConnectionStatusBadge({ toolType, showLabel = true, compact = false }: ConnectionStatusBadgeProps) {
  const { getConnectionStatus, loading } = useConnections()
  const connection = getConnectionStatus(toolType)

  if (loading) {
    return (
      <Badge variant="outline" className="text-[10px] gap-1 bg-muted/30 border-muted">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        {showLabel && <span>Checking...</span>}
      </Badge>
    )
  }

  if (connection && connection.status === 'available') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className={`gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 cursor-default ${
              compact ? 'text-[9px] px-1.5 py-0' : 'text-[10px]'
            }`}
          >
            <Wifi className={compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} />
            {showLabel && <span>Connected</span>}
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs max-w-64">
          <p className="font-medium">{connection.name}</p>
          {connection.statusMessage && (
            <p className="text-muted-foreground mt-0.5 text-[10px]">{connection.statusMessage.split(';')[0]}</p>
          )}
          {connection.lastChecked && (
            <p className="text-muted-foreground mt-0.5 text-[10px]">
              Last checked: {new Date(connection.lastChecked).toLocaleTimeString()}
            </p>
          )}
        </TooltipContent>
      </Tooltip>
    )
  }

  if (connection && connection.status === 'unavailable') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant="outline"
            className={`gap-1 bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20 cursor-default ${
              compact ? 'text-[9px] px-1.5 py-0' : 'text-[10px]'
            }`}
          >
            <AlertCircle className={compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} />
            {showLabel && <span>Unavailable</span>}
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs max-w-64">
          <p className="font-medium">{connection.name}</p>
          {connection.statusMessage && (
            <p className="text-muted-foreground mt-0.5 text-[10px]">{connection.statusMessage.split('\n')[0]}</p>
          )}
        </TooltipContent>
      </Tooltip>
    )
  }

  // No connection configured - show offline badge
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className={`gap-1 bg-muted/30 text-muted-foreground border-muted cursor-default ${
            compact ? 'text-[9px] px-1.5 py-0' : 'text-[10px]'
          }`}
        >
          <WifiOff className={compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} />
          {showLabel && <span>Offline</span>}
        </Badge>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        <p>No {toolType === 'rfdiffusion' ? 'RFdiffusion' : toolType === 'rfantibody' ? 'RFantibody' : 'ProteinMPNN'} connection configured</p>
        <p className="text-muted-foreground mt-0.5 text-[10px]">Click "Connections" in the header to set up</p>
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Summary badge for the header showing total connection status.
 */
export function ConnectionSummaryBadge() {
  const { connections, loading } = useConnections()
  const available = connections.filter(c => c.status === 'available').length
  const total = connections.length

  if (loading) {
    return (
      <Badge variant="outline" className="text-[10px] gap-1 bg-muted/30 border-muted h-6 px-2">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        <span className="hidden sm:inline">Checking...</span>
      </Badge>
    )
  }

  const hasAnyAvailable = available > 0

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={`flex items-center gap-1 rounded-md border px-2 h-6 text-[10px] font-medium transition-colors cursor-default ${
          hasAnyAvailable
            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
            : 'bg-muted/30 text-muted-foreground border-muted'
        }`}>
          <Settings2 className="w-3 h-3" />
          <span className="hidden sm:inline">
            {available}/{total}
          </span>
          {hasAnyAvailable ? (
            <Wifi className="w-2.5 h-2.5" />
          ) : (
            <WifiOff className="w-2.5 h-2.5" />
          )}
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        <p className="font-medium">Software Connections</p>
        <p className="text-muted-foreground">{available} of {total} connections available</p>
        {available === 0 && (
          <p className="text-muted-foreground mt-0.5">Click "Connections" to set up local software</p>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
