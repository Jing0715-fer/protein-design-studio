import { NextRequest } from 'next/server'

// SSE endpoint for real-time job progress updates
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  // Set up SSE response
  const encoder = new TextEncoder()
  let intervalId: ReturnType<typeof setInterval> | null = null
  let closed = false

  const stream = new ReadableStream({
    async start(controller) {
      // Dynamically import db to avoid initialization issues
      const { db } = await import('@/lib/db')

      const sendEvent = (data: Record<string, unknown>) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        } catch {
          // Stream already closed
        }
      }

      const cleanup = () => {
        if (intervalId !== null) {
          clearInterval(intervalId)
          intervalId = null
        }
        if (!closed) {
          closed = true
          try {
            controller.close()
          } catch {
            // Already closed
          }
        }
      }

      // Send initial connection event
      sendEvent({ type: 'connected', jobId: id })

      let lastProgress = -1
      let lastStatus = ''
      let checkCount = 0
      const maxChecks = 600 // ~10 minutes at 1s interval

      intervalId = setInterval(async () => {
        if (closed) {
          cleanup()
          return
        }
        try {
          checkCount++
          const job = await db.job.findUnique({
            where: { id },
            select: { status: true, progress: true, error: true, result: true },
          })

          if (!job) {
            sendEvent({ type: 'error', message: 'Job not found' })
            cleanup()
            return
          }

          // Only send update if something changed
          if (job.progress !== lastProgress || job.status !== lastStatus) {
            lastProgress = job.progress
            lastStatus = job.status

            const eventData: Record<string, unknown> = {
              type: 'progress',
              jobId: id,
              status: job.status,
              progress: job.progress,
            }

            if (job.error) {
              eventData.error = job.error
            }

            if (job.status === 'completed' && job.result) {
              try {
                eventData.result = JSON.parse(job.result)
              } catch {
                eventData.result = job.result
              }
            }

            sendEvent(eventData)
          }

          // Stop streaming if job is done or we've exceeded max checks
          if (job.status === 'completed' || job.status === 'failed' || checkCount >= maxChecks) {
            if (checkCount >= maxChecks) {
              sendEvent({ type: 'timeout', message: 'Progress stream timed out' })
            }
            cleanup()
          }
        } catch (err) {
          console.error('SSE progress check error:', err)
          sendEvent({ type: 'error', message: 'Failed to check progress' })
          cleanup()
        }
      }, 1000)

      // Clean up on client disconnect - use { once: true } to avoid memory leaks
      request.signal.addEventListener('abort', cleanup, { once: true })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
