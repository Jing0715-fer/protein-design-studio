import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/connections - List all software connections
export async function GET() {
  try {
    const connections = await db.softwareConnection.findMany({
      orderBy: [{ toolType: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
    })
    return NextResponse.json(connections)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to fetch connections:', error)
    return NextResponse.json({ error: `Failed to fetch connections: ${message}` }, { status: 500 })
  }
}

// POST /api/connections - Create a new software connection
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { toolType, name, executablePath, condaEnv, pythonPath, modelDir, workingDir, extraArgs, isDefault } = body

    if (!toolType || !name) {
      return NextResponse.json({ error: 'Missing required fields: toolType, name' }, { status: 400 })
    }

    const validTypes = ['rfdiffusion', 'rfantibody', 'proteinmpnn']
    if (!validTypes.includes(toolType)) {
      return NextResponse.json({ error: `Invalid tool type. Must be one of: ${validTypes.join(', ')}` }, { status: 400 })
    }

    // If this is set as default, unset other defaults for the same tool
    if (isDefault) {
      await db.softwareConnection.updateMany({
        where: { toolType, isDefault: true },
        data: { isDefault: false },
      })
    }

    const connection = await db.softwareConnection.create({
      data: {
        toolType,
        name,
        executablePath: executablePath || null,
        condaEnv: condaEnv || null,
        pythonPath: pythonPath || null,
        modelDir: modelDir || null,
        workingDir: workingDir || null,
        extraArgs: extraArgs ? JSON.stringify(extraArgs) : null,
        status: 'untested',
        isDefault: isDefault || false,
      },
    })

    return NextResponse.json(connection)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to create connection:', error)
    return NextResponse.json({ error: `Failed to create connection: ${message}` }, { status: 500 })
  }
}

// PUT /api/connections - Update a software connection
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { id, toolType, name, executablePath, condaEnv, pythonPath, modelDir, workingDir, extraArgs, isDefault } = body

    if (!id) {
      return NextResponse.json({ error: 'Missing required field: id' }, { status: 400 })
    }

    const existing = await db.softwareConnection.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Connection not found' }, { status: 404 })
    }

    // If this is set as default, unset other defaults for the same tool
    if (isDefault) {
      await db.softwareConnection.updateMany({
        where: { toolType: toolType || existing.toolType, isDefault: true },
        data: { isDefault: false },
      })
    }

    const connection = await db.softwareConnection.update({
      where: { id },
      data: {
        ...(toolType !== undefined && { toolType }),
        ...(name !== undefined && { name }),
        ...(executablePath !== undefined && { executablePath: executablePath || null }),
        ...(condaEnv !== undefined && { condaEnv: condaEnv || null }),
        ...(pythonPath !== undefined && { pythonPath: pythonPath || null }),
        ...(modelDir !== undefined && { modelDir: modelDir || null }),
        ...(workingDir !== undefined && { workingDir: workingDir || null }),
        ...(extraArgs !== undefined && { extraArgs: extraArgs ? JSON.stringify(extraArgs) : null }),
        ...(isDefault !== undefined && { isDefault }),
      },
    })

    return NextResponse.json(connection)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to update connection:', error)
    return NextResponse.json({ error: `Failed to update connection: ${message}` }, { status: 500 })
  }
}

// DELETE /api/connections?id=xxx - Delete a software connection
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ error: 'Missing required parameter: id' }, { status: 400 })
    }

    const existing = await db.softwareConnection.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Connection not found' }, { status: 404 })
    }

    await db.softwareConnection.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to delete connection:', error)
    return NextResponse.json({ error: `Failed to delete connection: ${message}` }, { status: 500 })
  }
}
