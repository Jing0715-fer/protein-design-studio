import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { processJob, serializeJob } from '@/lib/job-processor'

// GET /api/jobs - List all jobs
// NOTE: Excludes file content (base64) and job result (contains PDB data)
// to keep response small (~12KB vs ~1.2MB). Fetch details via /api/jobs/[id].
export async function GET() {
  try {
    const jobs = await db.job.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        type: true,
        status: true,
        name: true,
        params: true,
        progress: true,
        error: true,
        createdAt: true,
        updatedAt: true,
        files: {
          select: {
            id: true,
            name: true,
            fileType: true,
            size: true,
            createdAt: true,
          },
        },
      },
    })
    return NextResponse.json(jobs.map((job) => {
      let parsedParams = {}
      try { parsedParams = JSON.parse(job.params) } catch { /* ignore */ }
      return {
        ...job,
        params: parsedParams,
        result: null, // Fetch via /api/jobs/[id]
      }
    }))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to fetch jobs:', error)
    return NextResponse.json({ error: `Failed to fetch jobs: ${message}` }, { status: 500 })
  }
}

// POST /api/jobs - Create a new job
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, name, params, files } = body

    if (!type || !params) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // Validate type
    const validTypes = ['rfdiffusion', 'rfantibody', 'proteinmpnn']
    if (!validTypes.includes(type)) {
      return NextResponse.json({ error: `Invalid job type. Must be one of: ${validTypes.join(', ')}` }, { status: 400 })
    }

    // Create the job
    const job = await db.job.create({
      data: {
        type,
        name: name || `${type} job`,
        params: JSON.stringify(params),
        status: 'pending',
        progress: 0,
      },
    })

    // Create associated files
    if (files && Array.isArray(files)) {
      for (const file of files) {
        await db.file.create({
          data: {
            jobId: job.id,
            name: file.name,
            content: file.content || '',
            fileType: file.fileType || 'pdb_input',
            size: file.size || 0,
          },
        })
      }
    }

    // Start processing the job asynchronously
    processJob(job.id, type, params, files).catch(console.error)

    // Fetch the job with files for response
    const jobWithFiles = await db.job.findUnique({
      where: { id: job.id },
      include: { files: true },
    })

    if (!jobWithFiles) {
      return NextResponse.json({ error: 'Job creation failed' }, { status: 500 })
    }
    return NextResponse.json(serializeJob(jobWithFiles))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to create job:', error)
    return NextResponse.json({ error: `Failed to create job: ${message}` }, { status: 500 })
  }
}
