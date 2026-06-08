'use client'

import { useState, useEffect, useCallback, useRef } from 'react'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SoftwareConnection {
  id: string
  toolType: string
  name: string
  executablePath: string | null
  condaEnv: string | null
  pythonPath: string | null
  modelDir: string | null
  workingDir: string | null
  extraArgs: string | null
  status: string
  statusMessage: string | null
  lastChecked: string | null
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

const REFRESH_INTERVAL_MS = 60_000

export function useConnections() {
  const [connections, setConnections] = useState<SoftwareConnection[]>([])
  const [loading, setLoading] = useState(true)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/connections')
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setConnections(data)
    } catch {
      // Silently fail — callers can retry via refresh()
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial fetch + auto-refresh every 60 seconds
  useEffect(() => {
    refresh()
    intervalRef.current = setInterval(refresh, REFRESH_INTERVAL_MS)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [refresh])

  /** Return the default available connection for a given tool type */
  const getConnectionStatus = useCallback(
    (toolType: string): SoftwareConnection | undefined => {
      return connections.find(
        (c) => c.toolType === toolType && c.isDefault && c.status === 'available'
      ) ?? connections.find(
        (c) => c.toolType === toolType && c.status === 'available'
      )
    },
    [connections],
  )

  return { connections, getConnectionStatus, refresh, loading } as const
}
