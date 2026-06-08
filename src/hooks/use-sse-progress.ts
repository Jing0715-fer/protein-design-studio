'use client'

import { useEffect, useRef, useCallback } from 'react'
import { useAppStore, type Job } from '@/lib/store'

interface SSEProgressEvent {
  type: string
  jobId: string
  status?: string
  progress?: number
  error?: string
  result?: Record<string, unknown>
  message?: string
}

/**
 * Hook that subscribes to SSE progress updates for active jobs.
 * Falls back to polling if SSE fails or is not available.
 */
export function useSSEProgress() {
  const { jobs, updateJob } = useAppStore()
  const eventSourcesRef = useRef<Map<string, EventSource>>(new Map())

  const subscribeToJob = useCallback((jobId: string) => {
    // Don't duplicate subscriptions
    if (eventSourcesRef.current.has(jobId)) return

    try {
      const es = new EventSource(`/api/jobs/progress/${jobId}`)

      es.onmessage = (event) => {
        try {
          const data: SSEProgressEvent = JSON.parse(event.data)

          if (data.type === 'progress') {
            const updates: Partial<Job> = {
              status: data.status as Job['status'],
              progress: data.progress ?? 0,
            }
            if (data.error) updates.error = data.error
            if (data.result) updates.result = data.result as Job['result']

            updateJob(jobId, updates)

            // If job is done, close the connection
            if (data.status === 'completed' || data.status === 'failed') {
              es.close()
              eventSourcesRef.current.delete(jobId)
            }
          } else if (data.type === 'error') {
            console.warn(`SSE error for job ${jobId}:`, data.message)
            updateJob(jobId, { status: 'failed', error: data.message || 'SSE error' })
            es.close()
            eventSourcesRef.current.delete(jobId)
          } else if (data.type === 'timeout') {
            console.warn(`SSE timeout for job ${jobId}`)
            es.close()
            eventSourcesRef.current.delete(jobId)
          }
        } catch {
          // Ignore parse errors
        }
      }

      es.onerror = () => {
        // SSE connection failed, fall back to polling
        es.close()
        eventSourcesRef.current.delete(jobId)
      }

      eventSourcesRef.current.set(jobId, es)
    } catch {
      // SSE not available, fall back to polling
    }
  }, [updateJob])

  const unsubscribeFromJob = useCallback((jobId: string) => {
    const es = eventSourcesRef.current.get(jobId)
    if (es) {
      es.close()
      eventSourcesRef.current.delete(jobId)
    }
  }, [])

  // Subscribe to active jobs on mount and when jobs change
  useEffect(() => {
    const activeJobs = jobs.filter((j) => j.status === 'running' || j.status === 'pending')

    // Subscribe to active jobs that we're not already subscribed to
    for (const job of activeJobs) {
      subscribeToJob(job.id)
    }

    // Unsubscribe from jobs that are no longer active
    for (const [jobId, es] of eventSourcesRef.current.entries()) {
      if (!activeJobs.some((j) => j.id === jobId)) {
        es.close()
        eventSourcesRef.current.delete(jobId)
      }
    }
  }, [jobs, subscribeToJob])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      for (const [, es] of eventSourcesRef.current.entries()) {
        es.close()
      }
      eventSourcesRef.current.clear()
    }
  }, [])

  return { subscribeToJob, unsubscribeFromJob }
}
