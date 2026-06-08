import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/** Determine Content-Type based on file extension */
function getContentType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'pdb':
      return 'chemical/x-pdb'
    case 'fasta':
    case 'fa':
      return 'text/plain'
    case 'trb':
      return 'application/json'
    case 'json':
      return 'application/json'
    case 'csv':
      return 'text/csv'
    case 'txt':
      return 'text/plain'
    default:
      return 'application/octet-stream'
  }
}

// GET /api/files/[id] - Download a file
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const file = await db.file.findUnique({
      where: { id },
    })

    if (!file) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }

    // All output file types are stored as base64 and should be decoded for download
    const isBase64 = file.fileType === 'pdb_output' ||
                    file.fileType === 'trajectory' ||
                    file.fileType === 'fasta_output' ||
                    file.fileType === 'trb_output' ||
                    file.fileType === 'json_output'

    if (isBase64) {
      // Decode base64 and return as binary file
      const buffer = Buffer.from(file.content, 'base64')
      const contentType = getContentType(file.name)
      return new NextResponse(buffer, {
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
          'Content-Length': buffer.length.toString(),
        },
      })
    }

    // Return raw content for input files
    return NextResponse.json({
      id: file.id,
      name: file.name,
      content: file.content,
      fileType: file.fileType,
      size: file.size,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to fetch file:', error)
    return NextResponse.json({ error: `Failed to fetch file: ${message}` }, { status: 500 })
  }
}
