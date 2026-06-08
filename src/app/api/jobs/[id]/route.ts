import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { processJob, serializeJob } from '@/lib/job-processor'

// GET /api/jobs/[id] - Get a single job
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const job = await db.job.findUnique({
      where: { id },
      include: { files: true },
    })

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    return NextResponse.json(serializeJob(job))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to fetch job:', error)
    return NextResponse.json({ error: `Failed to fetch job: ${message}` }, { status: 500 })
  }
}

// PATCH /api/jobs/[id] - Update a job (cancel, retry)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { status, error: errorMsg } = body

    const job = await db.job.findUnique({ where: { id } })
    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    // Cancel a running/pending job
    if (status === 'failed' && (job.status === 'running' || job.status === 'pending')) {
      const updated = await db.job.update({
        where: { id },
        data: {
          status: 'failed',
          error: errorMsg || 'Cancelled by user',
          progress: 0,
        },
        include: { files: true },
      })
      return NextResponse.json(serializeJob(updated))
    }

    // Retry a failed job
    if (status === 'pending' && job.status === 'failed') {
      const updated = await db.job.update({
        where: { id },
        data: {
          status: 'pending',
          error: null,
          progress: 0,
        },
        include: { files: true },
      })

      // Re-process the job - fetch associated files from DB
      const jobParams = JSON.parse(updated.params)
      const jobFiles = updated.files.map(f => ({
        name: f.name,
        content: f.content,
        fileType: f.fileType,
      }))
      processJob(updated.id, updated.type, jobParams, jobFiles).catch(console.error)

      return NextResponse.json(serializeJob(updated))
    }

    return NextResponse.json({ error: 'Invalid status transition' }, { status: 400 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to update job:', error)
    return NextResponse.json({ error: `Failed to update job: ${message}` }, { status: 500 })
  }
}

// DELETE /api/jobs/[id] - Delete a job
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const job = await db.job.findUnique({ where: { id } })

    if (!job) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404 })
    }

    await db.job.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to delete job:', error)
    return NextResponse.json({ error: `Failed to delete job: ${message}` }, { status: 500 })
  }
}
