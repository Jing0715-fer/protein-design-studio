import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { access, readdir, stat } from 'fs/promises'
import { join } from 'path'
import { homedir } from 'os'

const execFileAsync = promisify(execFile)

interface DetectedSoftware {
  toolType: string
  name: string
  executablePath: string | null
  condaEnv: string | null
  pythonPath: string | null
  modelDir: string | null
  confidence: 'high' | 'medium' | 'low'
  source: string
}

// GET /api/connections/detect - Auto-detect locally installed software
export async function GET() {
  try {
    const detected: DetectedSoftware[] = []

    // Run all detection strategies in parallel
    const [condaEnvs, pipPackages, commonPaths] = await Promise.all([
      detectCondaEnvironments().catch(() => []),
      detectPipPackages().catch(() => []),
      detectCommonPaths().catch(() => []),
    ])

    detected.push(...condaEnvs, ...pipPackages, ...commonPaths)

    // Deduplicate by toolType + key identifier
    const seen = new Set<string>()
    const unique = detected.filter(d => {
      const key = `${d.toolType}:${d.condaEnv || d.executablePath || d.source}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    // Check which ones are already saved in DB
    const existing = await db.softwareConnection.findMany()
    const existingKeys = new Set(existing.map(e => `${e.toolType}:${e.condaEnv || e.executablePath || e.name}`))

    const newDiscoveries = unique.filter(d => {
      const key = `${d.toolType}:${d.condaEnv || d.executablePath || d.name}`
      return !existingKeys.has(key)
    })

    return NextResponse.json({
      detected: unique,
      newDiscoveries,
      existingConnections: existing.length,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to detect software:', error)
    return NextResponse.json({ error: `Failed to detect software: ${message}` }, { status: 500 })
  }
}

async function detectCondaEnvironments(): Promise<DetectedSoftware[]> {
  const results: DetectedSoftware[] = []
  const condaPath = process.env.CONDA_EXE || 'conda'

  let envListJson: string
  try {
    const { stdout } = await execFileAsync(condaPath, ['env', 'list', '--json'], { timeout: 10000 })
    envListJson = stdout
  } catch {
    return results
  }

  const envList = JSON.parse(envListJson)
  const envs: string[] = envList.envs || []

  for (const envPath of envs) {
    const envName = envPath.split('/').pop() || ''
    const pythonBin = join(envPath, 'bin', 'python')

    // Check if python exists in this env
    try {
      await access(pythonBin)
    } catch {
      continue
    }

    // Check for each tool in this conda env
    const env = { ...process.env, PATH: `${join(envPath, 'bin')}:${process.env.PATH}` }

    // Check RFdiffusion
    try {
      const { stdout } = await execFileAsync(pythonBin, ['-c', 'import rfdiffusion; print("ok")'], { timeout: 15000, env })
      if (stdout.trim() === 'ok') {
        // Try to find model checkpoints
        const modelDir = await findModelDir(envPath, 'rfdiffusion')
        results.push({
          toolType: 'rfdiffusion',
          name: `RFdiffusion (${envName})`,
          executablePath: null,
          condaEnv: envName,
          pythonPath: pythonBin,
          modelDir,
          confidence: 'high',
          source: `conda env: ${envName}`,
        })
      }
    } catch {
      // rfdiffusion not in this env
    }

    // Check ProteinMPNN
    try {
      const { stdout } = await execFileAsync(pythonBin, ['-c', 'import protein_mpnn; print("ok")'], { timeout: 15000, env })
      if (stdout.trim() === 'ok') {
        results.push({
          toolType: 'proteinmpnn',
          name: `ProteinMPNN (${envName})`,
          executablePath: null,
          condaEnv: envName,
          pythonPath: pythonBin,
          modelDir: null,
          confidence: 'high',
          source: `conda env: ${envName}`,
        })
      }
    } catch {
      // protein_mpnn not in this env
    }

    // Check RFantibody
    try {
      const { stdout } = await execFileAsync(pythonBin, ['-c', 'import rfantibody; print("ok")'], { timeout: 15000, env })
      if (stdout.trim() === 'ok') {
        results.push({
          toolType: 'rfantibody',
          name: `RFantibody (${envName})`,
          executablePath: null,
          condaEnv: envName,
          pythonPath: pythonBin,
          modelDir: null,
          confidence: 'high',
          source: `conda env: ${envName}`,
        })
      }
    } catch {
      // rfantibody not in this env
    }
  }

  return results
}

async function detectPipPackages(): Promise<DetectedSoftware[]> {
  const results: DetectedSoftware[] = []
  const pythonPath = 'python3'

  // Check each tool via pip
  const tools = [
    { toolType: 'rfdiffusion', packageName: 'rfdiffusion', displayName: 'RFdiffusion' },
    { toolType: 'proteinmpnn', packageName: 'protein_mpnn', displayName: 'ProteinMPNN' },
    { toolType: 'rfantibody', packageName: 'rfantibody', displayName: 'RFantibody' },
  ]

  for (const tool of tools) {
    try {
      const { stdout } = await execFileAsync(pythonPath, ['-c', `import ${tool.packageName}; print("ok")`], { timeout: 15000 })
      if (stdout.trim() === 'ok') {
        results.push({
          toolType: tool.toolType,
          name: `${tool.displayName} (system Python)`,
          executablePath: null,
          condaEnv: null,
          pythonPath,
          modelDir: null,
          confidence: 'medium',
          source: 'system python3',
        })
      }
    } catch {
      // Not installed in system python
    }
  }

  return results
}

async function detectCommonPaths(): Promise<DetectedSoftware[]> {
  const results: DetectedSoftware[] = []
  const home = homedir()

  // Common installation directories to check
  const searchPaths = [
    join(home, 'RFdiffusion'),
    join(home, 'rfdiffusion'),
    join(home, 'software', 'RFdiffusion'),
    join(home, 'opt', 'RFdiffusion'),
    '/opt/RFdiffusion',
    '/usr/local/RFdiffusion',
    join(home, 'ProteinMPNN'),
    join(home, 'protein_mpnn'),
    join(home, 'software', 'ProteinMPNN'),
    join(home, 'opt', 'ProteinMPNN'),
    '/opt/ProteinMPNN',
    join(home, 'RFantibody'),
    join(home, 'rfantibody'),
    join(home, 'software', 'RFantibody'),
    join(home, 'opt', 'RFantibody'),
    '/opt/RFantibody',
  ]

  for (const searchPath of searchPaths) {
    try {
      const s = await stat(searchPath)
      if (!s.isDirectory()) continue

      // Determine tool type from directory name
      let toolType: string | null = null
      const lower = searchPath.toLowerCase()
      if (lower.includes('rfdiffusion') || lower.includes('rf-diffusion')) {
        toolType = 'rfdiffusion'
      } else if (lower.includes('proteinmpnn') || lower.includes('protein-mpnn') || lower.includes('protein_mpnn')) {
        toolType = 'proteinmpnn'
      } else if (lower.includes('rfantibody') || lower.includes('rf-antibody')) {
        toolType = 'rfantibody'
      }

      if (!toolType) continue

      // Check for run_inference.py or similar entry points
      let executablePath: string | null = null
      try {
        const files = await readdir(searchPath)
        const entryPoints = ['run_inference.py', 'inference.py', 'main.py', 'predict.py']
        for (const ep of entryPoints) {
          if (files.includes(ep)) {
            executablePath = join(searchPath, ep)
            break
          }
        }
        if (!executablePath && files.length > 0) {
          executablePath = searchPath // Use directory as path
        }
      } catch {
        executablePath = searchPath
      }

      const modelDir = await findModelDir(searchPath, toolType)
      const displayName = toolType === 'rfdiffusion' ? 'RFdiffusion' :
        toolType === 'proteinmpnn' ? 'ProteinMPNN' : 'RFantibody'

      results.push({
        toolType,
        name: `${displayName} (${searchPath})`,
        executablePath,
        condaEnv: null,
        pythonPath: null,
        modelDir,
        confidence: 'low',
        source: `directory: ${searchPath}`,
      })
    } catch {
      // Directory doesn't exist, skip
    }
  }

  return results
}

async function findModelDir(basePath: string, toolType: string): Promise<string | null> {
  const candidates = [
    join(basePath, 'models'),
    join(basePath, 'checkpoints'),
    join(basePath, 'weights'),
    join(basePath, 'model'),
    join(basePath, 'inputs', 'models'),  // RFdiffusion structure
    join(basePath, 'RFdiffusion', 'models'),
  ]

  for (const candidate of candidates) {
    try {
      const s = await stat(candidate)
      if (s.isDirectory()) {
        // Verify it contains .pt or .pth files
        const files = await readdir(candidate)
        const hasModelFiles = files.some(f => f.endsWith('.pt') || f.endsWith('.pth'))
        if (hasModelFiles) {
          return candidate
        }
      }
    } catch {
      // Not found
    }
  }

  return null
}
