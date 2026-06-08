import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

// Friendly name mapping for known RFdiffusion model files
const RFDIFFUSION_MODEL_NAMES: Record<string, string> = {
  'Base_ckpt.pt': 'Base Model (monomer design)',
  'Complex_base_ckpt.pt': 'Complex Base (PPI/binder design)',
  'Complex_Fold_base_ckpt.pt': 'Complex Fold Base (fold-conditioned PPI)',
  'InpaintSeq_ckpt.pt': 'InpaintSeq (sequence inpainting)',
  'InpaintSeq_Fold_ckpt.pt': 'InpaintSeq Fold (fold-conditioned inpainting)',
  'ActiveSite_ckpt.pt': 'ActiveSite (active site scaffolding)',
  'Base_epoch8_ckpt.pt': 'Base Epoch 8 (early stopping)',
  'Complex_beta_ckpt.pt': 'Complex Beta (experimental PPI)',
  'RF_structure_prediction_weights.pt': 'RF Structure Prediction',
}

// ProteinMPNN model friendly name generator
function getProteinMPNNFriendlyName(filename: string): string {
  // e.g. "v_48_010.pt" → "ProteinMPNN v48 epoch 010"
  const match = filename.match(/^v_(\d+)_(.+)\.pt$/)
  if (match) {
    return `ProteinMPNN v${match[1]} epoch ${match[2]}`
  }
  return `ProteinMPNN (${filename})`
}

// RFdiffusion friendly name generator
function getRFDiffusionFriendlyName(filename: string): string {
  if (RFDIFFUSION_MODEL_NAMES[filename]) {
    return RFDIFFUSION_MODEL_NAMES[filename]
  }
  // Derive a friendly name from unknown .pt files
  const baseName = filename.replace(/\.pt$/, '').replace(/_/g, ' ')
  return `RFdiffusion (${baseName})`
}

interface ModelInfo {
  filename: string
  name: string
  path: string
  size: number // in MB
  type: 'rfdiffusion' | 'proteinmpnn'
}

function scanDirectory(
  dirPath: string,
  filePattern: RegExp,
  type: 'rfdiffusion' | 'proteinmpnn',
  relativeBase: string
): ModelInfo[] {
  const models: ModelInfo[] = []

  if (!fs.existsSync(dirPath)) {
    return models
  }

  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true })

    for (const entry of entries) {
      if (entry.isFile() && filePattern.test(entry.name)) {
        const fullPath = path.join(dirPath, entry.name)
        try {
          const stats = fs.statSync(fullPath)
          const sizeMB = Number((stats.size / (1024 * 1024)).toFixed(2))
          const friendlyName =
            type === 'rfdiffusion'
              ? getRFDiffusionFriendlyName(entry.name)
              : getProteinMPNNFriendlyName(entry.name)

          models.push({
            filename: entry.name,
            name: friendlyName,
            path: path.join(relativeBase, entry.name).replace(/\\/g, '/'),
            size: sizeMB,
            type,
          })
        } catch (statError) {
          console.error(`Failed to stat file ${fullPath}:`, statError)
        }
      }
    }
  } catch (readError) {
    console.error(`Failed to read directory ${dirPath}:`, readError)
  }

  return models
}

// GET /api/models - Scan for available model checkpoint files
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const typeFilter = searchParams.get('type')

    const modelsDir = path.join(process.cwd(), 'models')
    const proteinMPNNModelsDir = path.join(modelsDir, 'proteinmpnn', 'models')

    const allModels: ModelInfo[] = []

    // Scan for RFdiffusion models (all .pt files in the root models/ directory)
    if (!typeFilter || typeFilter === 'rfdiffusion') {
      const rfdiffusionModels = scanDirectory(
        modelsDir,
        /\.pt$/,
        'rfdiffusion',
        'models'
      )
      allModels.push(...rfdiffusionModels)
    }

    // Scan for ProteinMPNN models (v_48_*.pt pattern in proteinmpnn/models/ subdirectory)
    if (!typeFilter || typeFilter === 'proteinmpnn') {
      const proteinMPNNModels = scanDirectory(
        proteinMPNNModelsDir,
        /^v_48_.*\.pt$/,
        'proteinmpnn',
        'models/proteinmpnn/models'
      )
      allModels.push(...proteinMPNNModels)
    }

    return NextResponse.json({ models: allModels })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error('Failed to scan models:', error)
    return NextResponse.json(
      { error: `Failed to scan models directory: ${message}` },
      { status: 500 }
    )
  }
}
