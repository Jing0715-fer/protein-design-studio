import { db } from '@/lib/db'

// ---------------------------------------------------------------------------
// Step labels per tool type – used by processJob to provide contextual info
// ---------------------------------------------------------------------------

const STEP_LABELS: Record<string, string[]> = {
  rfdiffusion: [
    'Loading RFdiffusion checkpoint',
    'Running diffusion inference',
    'Generating backbone structures',
    'Filtering & ranking designs',
  ],
  rfantibody: [
    'Backbone Design (RFdiffusion)',
    'Sequence Design (ProteinMPNN)',
    'Structure Validation (RF2)',
  ],
  proteinmpnn: [
    'Parsing input structure',
    'Running ProteinMPNN inference',
    'Generating sequences',
  ],
}

// ---------------------------------------------------------------------------
// processJob – shared async job processor
// ---------------------------------------------------------------------------

export async function processJob(
  jobId: string,
  type: string,
  params: Record<string, unknown>,
  files?: Array<{ name: string; content: string; fileType: string }>,
  stepLabel?: string,
): Promise<void> {
  try {
    // Update status to running
    await db.job.update({
      where: { id: jobId },
      data: { status: 'running', progress: 5 },
    })

    const labels = STEP_LABELS[type] || STEP_LABELS.proteinmpnn
    const totalSteps = labels.length
    const stepTime = 800

    for (let i = 1; i <= totalSteps; i++) {
      // ---- Cancellation check ----
      const current = await db.job.findUnique({ where: { id: jobId } })
      if (!current || current.status === 'failed') return

      await new Promise((resolve) => setTimeout(resolve, stepTime))

      const label = stepLabel
        ? `${stepLabel} – step ${i}/${totalSteps}`
        : `${labels[i - 1]} (${i}/${totalSteps})`

      const progress = Math.round((i / totalSteps) * 90)
      await db.job.update({
        where: { id: jobId },
        data: { progress },
      })

      // Log contextual step info (visible in server console)
      console.log(`[Job ${jobId.slice(0, 8)}] ${label} – ${progress}%`)
    }

    // Generate mock results based on tool type
    let result: Record<string, unknown>

    // Try to use pipeline source PDB if available
    const pipelineSourceJobId = params.pipelineSourceJobId as string | undefined
    let inputPdbContent: string | null = null

    if (pipelineSourceJobId) {
      try {
        const sourceJob = await db.job.findUnique({
          where: { id: pipelineSourceJobId },
          select: { result: true },
        })
        if (sourceJob?.result) {
          const sourceResult = JSON.parse(sourceJob.result)
          if (sourceResult.pdbContent) {
            inputPdbContent = sourceResult.pdbContent as string
          }
        }
      } catch {
        // Ignore - use generated PDB
      }
    }

    // Try to use uploaded file content if available
    if (!inputPdbContent && files && files.length > 0) {
      for (const file of files) {
        if (file.content) {
          try {
            const decoded = atob(file.content)
            if (decoded.includes('ATOM')) {
              inputPdbContent = decoded
              break
            }
          } catch {
            // Not base64
          }
        }
      }
    }

    // Use deterministic seed based on jobId + type for reproducible results
    const seed = jobSeed(jobId, type)

    if (type === 'rfdiffusion') {
      result = generateRFDiffusionResult(params, inputPdbContent, seed)
    } else if (type === 'rfantibody') {
      result = generateRFantibodyResult(params, inputPdbContent, seed)
    } else if (type === 'proteinmpnn') {
      result = generateProteinMPNNResult(params, inputPdbContent, seed)
    } else {
      result = { message: 'Unknown tool type' }
    }

    // Create mock output files
    const outputPdb = result.pdbContent as string
    if (outputPdb) {
      await db.file.create({
        data: {
          jobId,
          name: `design_${jobId.slice(0, 8)}.pdb`,
          content: Buffer.from(outputPdb).toString('base64'),
          fileType: 'pdb_output',
          size: outputPdb.length,
        },
      })
    }

    // Create FASTA output for ProteinMPNN
    if (type === 'proteinmpnn' && result.sequences) {
      const sequences = result.sequences as Array<{ id: number; sequence: string }>
      const fasta = sequences.map((s) => `>design_${s.id}\n${s.sequence}`).join('\n\n')
      await db.file.create({
        data: {
          jobId,
          name: `sequences_${jobId.slice(0, 8)}.fasta`,
          content: Buffer.from(fasta).toString('base64'),
          fileType: 'fasta_output',
          size: fasta.length,
        },
      })
    }

    // Create TRB output for RFdiffusion (use seeded rng for determinism)
    if (type === 'rfdiffusion') {
      const trbRng = createSeededRng(seed + 999)
      const trbData = JSON.stringify({
        scaffold_mask: Array.from({ length: 100 }, () => trbRng() > 0.3),
        contig_mask: Array.from({ length: 100 }, () => trbRng() > 0.5),
        plddt: Array.from({ length: 100 }, () => 75 + trbRng() * 20),
      }, null, 2)
      await db.file.create({
        data: {
          jobId,
          name: `design_${jobId.slice(0, 8)}.trb`,
          content: Buffer.from(trbData).toString('base64'),
          fileType: 'trb_output',
          size: trbData.length,
        },
      })
    }

    // Update job as completed
    await db.job.update({
      where: { id: jobId },
      data: {
        status: 'completed',
        progress: 100,
        result: JSON.stringify(result),
      },
    })
  } catch (error) {
    console.error('Job processing failed:', error)
    try {
      await db.job.update({
        where: { id: jobId },
        data: {
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
          progress: 0,
        },
      })
    } catch {
      // If even the error update fails, nothing more we can do
    }
  }
}

// ---------------------------------------------------------------------------
// Mock result generators – with improved PDB generation
// ---------------------------------------------------------------------------

const AMINO_ACIDS = [
  { code3: 'ALA', code1: 'A' },
  { code3: 'CYS', code1: 'C' },
  { code3: 'ASP', code1: 'D' },
  { code3: 'GLU', code1: 'E' },
  { code3: 'PHE', code1: 'F' },
  { code3: 'GLY', code1: 'G' },
  { code3: 'HIS', code1: 'H' },
  { code3: 'ILE', code1: 'I' },
  { code3: 'LYS', code1: 'K' },
  { code3: 'LEU', code1: 'L' },
  { code3: 'MET', code1: 'M' },
  { code3: 'ASN', code1: 'N' },
  { code3: 'PRO', code1: 'P' },
  { code3: 'GLN', code1: 'Q' },
  { code3: 'ARG', code1: 'R' },
  { code3: 'SER', code1: 'S' },
  { code3: 'THR', code1: 'T' },
  { code3: 'VAL', code1: 'V' },
  { code3: 'TRP', code1: 'W' },
  { code3: 'TYR', code1: 'Y' },
]

/** Simple seeded PRNG (mulberry32) for deterministic mock output */
function createSeededRng(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Generate a stable seed from jobId + type */
function jobSeed(jobId: string, type: string): number {
  let hash = 0
  const str = `${jobId}:${type}`
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

function randomAA(rng: () => number): { code3: string; code1: string } {
  // Weight towards hydrophobic residues for more realistic proteins
  const weights = [8, 2, 5, 6, 4, 7, 2, 5, 5, 9, 2, 4, 5, 4, 5, 6, 6, 7, 1, 3]
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rng() * total
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]
    if (r <= 0) return AMINO_ACIDS[i]
  }
  return AMINO_ACIDS[0]
}

export function generateRFDiffusionResult(params: Record<string, unknown>, inputPdb?: string | null, seed?: number): Record<string, unknown> {
  const numDesigns = (params.numDesigns as number) || 10
  const mode = (params.mode as string) || 'unconditional'
  const rng = createSeededRng(seed ?? 42)

  // Generate different PDB structures based on mode
  let pdbContent: string
  if (mode === 'binder_design') {
    pdbContent = inputPdb
      ? appendBinderChain(inputPdb, 60 + Math.floor(rng() * 30), rng)
      : generateComplexPDB('RFdiffusion_binder_design', 80, 60, rng)
  } else if (mode === 'symmetric_oligomer') {
    const sym = (params.symmetry as string) || 'c2'
    const nChains = sym.startsWith('d') ? parseInt(sym[1]) * 2 : parseInt(sym[1]) || 2
    pdbContent = generateSymmetricPDB('RFdiffusion_symmetric', nChains, 50, rng)
  } else {
    pdbContent = inputPdb || generateMultiChainPDB('RFdiffusion_design', mode === 'unconditional' ? 100 : 80, 1, rng)
  }

  return {
    tool: 'rfdiffusion',
    mode,
    designsGenerated: numDesigns,
    pdbContent,
    summary: {
      totalDesigns: numDesigns,
      avgPLDDT: 85 + rng() * 10,
      avgRMSD: 0.5 + rng() * 1.5,
      timePerDesign: '12.3s',
      totalTime: `${(numDesigns * 12.3 / 60).toFixed(1)} min`,
      checkpointUsed: mode === 'binder_design' ? 'Complex_base_ckpt.pt' : 'Base_ckpt.pt',
    },
    designs: Array.from({ length: Math.min(numDesigns, 5) }, (_, i) => ({
      id: i + 1,
      pLDDT: 82 + rng() * 15,
      length: 80 + Math.floor(rng() * 40),
      score: -0.5 + rng() * 2,
    })),
  }
}

export function generateRFantibodyResult(params: Record<string, unknown>, inputPdb?: string | null, seed?: number): Record<string, unknown> {
  const numDesigns = (params.numDesigns as number) || 20
  const rng = createSeededRng(seed ?? 42)
  // Antibody design produces H+L chain structures
  const pdbContent = inputPdb || generateAntibodyPDB('RFantibody_design', 120, 100, rng)

  return {
    tool: 'rfantibody',
    pipeline: 'RFdiffusion → ProteinMPNN → RF2',
    designsGenerated: numDesigns,
    pdbContent,
    summary: {
      backboneDesigns: numDesigns,
      sequencesPerBackbone: (params.seqsPerStruct as number) || 5,
      totalSequences: numDesigns * ((params.seqsPerStruct as number) || 5),
      passingFilter: Math.floor(numDesigns * 0.3),
      filterCriteria: 'pAE < 10, RMSD < 2Å',
    },
    steps: [
      { name: 'Backbone Design (RFdiffusion)', status: 'completed', designs: numDesigns },
      { name: 'Sequence Design (ProteinMPNN)', status: 'completed', designs: numDesigns * ((params.seqsPerStruct as number) || 5) },
      { name: 'Structure Validation (RF2)', status: 'completed', passing: Math.floor(numDesigns * 0.3) },
    ],
    topDesigns: Array.from({ length: Math.min(5, numDesigns) }, (_, i) => ({
      id: i + 1,
      pLDDT: 88 + rng() * 8,
      pAE: 3 + rng() * 5,
      RMSD: 0.3 + rng() * 1.2,
      ddG: -25 - rng() * 15,
    })),
  }
}

export function generateProteinMPNNResult(params: Record<string, unknown>, inputPdb?: string | null, seed?: number): Record<string, unknown> {
  const numSeq = (params.numSeqPerTarget as number) || 8
  const rng = createSeededRng(seed ?? 42)
  const pdbContent = inputPdb || generateMultiChainPDB('ProteinMPNN_design', 100, 1, rng)

  return {
    tool: 'proteinmpnn',
    mode: (params.mode as string) || 'sequence_design',
    sequencesGenerated: numSeq,
    pdbContent,
    summary: {
      inputChains: (params.pdbPathChains as string) || 'A',
      temperature: (params.samplingTemp as string) || '0.1',
      modelUsed: (params.modelName as string) || 'v_48_020',
      avgSeqRecovery: 0.45 + rng() * 0.15,
      avgScore: -1.2 + rng() * 0.5,
      avgGlobalScore: -0.8 + rng() * 0.3,
    },
    sequences: Array.from({ length: numSeq }, (_, i) => ({
      id: i + 1,
      score: -1.5 + rng() * 1.0,
      globalScore: -1.0 + rng() * 0.8,
      seqRecovery: 0.40 + rng() * 0.20,
      temperature: parseFloat((params.samplingTemp as string) || '0.1'),
      sequence: generateMockSequence(80 + Math.floor(rng() * 40), rng),
    })),
  }
}

export function generateMockSequence(length: number, rng: () => number = Math.random): string {
  return Array.from({ length }, () => randomAA(rng).code1).join('')
}

// ---------------------------------------------------------------------------
// Improved PDB generators
// ---------------------------------------------------------------------------

function formatAtomLine(
  atomNum: number,
  atomName: string,
  resName: string,
  chainId: string,
  resSeq: number,
  x: number,
  y: number,
  z: number,
  element: string,
  bFactor?: number,
  rng: () => number = Math.random,
): string {
  const bf = (bFactor ?? (70 + rng() * 25)).toFixed(2)
  // PDB format: columns are fixed-width
  return (
    `ATOM  ${atomNum.toString().padStart(5)} ${atomName.padEnd(4)}${resName} ${chainId}` +
    `${resSeq.toString().padStart(4)}    ` +
    `${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}` +
    `  1.00 ${bf}           ${element}`
  )
}

/** Generate an alpha-helix backbone for one chain */
function generateHelixChain(
  chainId: string,
  startResNum: number,
  numResidues: number,
  startX: number,
  startY: number,
  startZ: number,
  helixPhase: number,
  rng: () => number = Math.random,
): string {
  const lines: string[] = []
  let atomNum = 1

  for (let i = 0; i < numResidues; i++) {
    const resNum = startResNum + i
    const aa = randomAA(rng)
    const resName = aa.code3

    // Alpha helix: 3.6 residues per turn, 1.5Å rise per residue, 2.3Å radius
    const angle = (i * 100 * Math.PI / 180) + helixPhase
    const r = 2.3
    const caX = startX + r * Math.cos(angle)
    const caY = startY + r * Math.sin(angle)
    const caZ = startZ + i * 1.5

    const bFactor = 75 + rng() * 20

    // N atom
    lines.push(formatAtomLine(atomNum++, 'N  ', resName, chainId, resNum,
      caX + 0.5 * Math.cos(angle + 1.0),
      caY + 0.5 * Math.sin(angle + 1.0),
      caZ - 0.5, 'N', bFactor - 5, rng))

    // CA atom
    lines.push(formatAtomLine(atomNum++, 'CA ', resName, chainId, resNum, caX, caY, caZ, 'C', bFactor, rng))

    // C atom
    lines.push(formatAtomLine(atomNum++, 'C  ', resName, chainId, resNum,
      caX - 0.5 * Math.cos(angle - 0.8),
      caY - 0.5 * Math.sin(angle - 0.8),
      caZ + 0.5, 'C', bFactor + 2, rng))

    // O atom
    lines.push(formatAtomLine(atomNum++, 'O  ', resName, chainId, resNum,
      caX - 0.3 * Math.cos(angle - 0.8) - 0.5,
      caY - 0.3 * Math.sin(angle - 0.8) + 0.3,
      caZ + 0.8, 'O', bFactor - 2, rng))

    // CB atom (not for GLY)
    if (aa.code1 !== 'G') {
      lines.push(formatAtomLine(atomNum++, 'CB ', resName, chainId, resNum,
        caX + 0.8 * Math.cos(angle + 2.0),
        caY + 0.8 * Math.sin(angle + 2.0),
        caZ - 0.3, 'C', bFactor - 3, rng))
    }
  }

  return lines.join('\n')
}

/** Generate a multi-chain PDB with alpha-helical structure */
export function generateMultiChainPDB(name: string, residuesPerChain: number, numChains: number, rng: () => number = Math.random): string {
  const lines: string[] = []
  lines.push(`HEADER    ${name}`)
  lines.push(`TITLE     ${name} - Generated by ProteinDesign Studio`)

  for (let c = 0; c < numChains; c++) {
    const chainId = String.fromCharCode(65 + c) // A, B, C, ...
    const offsetX = c * 12
    const offsetZ = c * 5
    lines.push(generateHelixChain(chainId, 1, residuesPerChain, offsetX, 0, offsetZ, c * 1.5, rng))
  }

  lines.push('END')
  return lines.join('\n')
}

/** Generate a complex PDB (receptor + binder) */
export function generateComplexPDB(name: string, receptorResidues: number, binderResidues: number, rng: () => number = Math.random): string {
  const lines: string[] = []
  lines.push(`HEADER    ${name}`)
  lines.push(`TITLE     ${name} - Generated by ProteinDesign Studio`)
  lines.push('REMARK    Chain A = receptor, Chain B = binder')

  // Receptor (Chain A) - larger structure
  lines.push(generateHelixChain('A', 1, receptorResidues, 0, 0, 0, 0, rng))

  // Binder (Chain B) - smaller, offset to be near receptor
  lines.push(generateHelixChain('B', 1, binderResidues, 8, 5, 10, 2.0, rng))

  lines.push('END')
  return lines.join('\n')
}

/** Generate a symmetric oligomer PDB */
export function generateSymmetricPDB(name: string, nChains: number, residuesPerChain: number, rng: () => number = Math.random): string {
  const lines: string[] = []
  lines.push(`HEADER    ${name}`)
  lines.push(`TITLE     ${name} - Symmetric ${nChains}-mer`)
  lines.push(`REMARK    Symmetry: C${nChains}`)

  const radius = 10 + nChains * 2
  for (let c = 0; c < nChains; c++) {
    const angle = (c * 2 * Math.PI) / nChains
    const centerX = radius * Math.cos(angle)
    const centerY = radius * Math.sin(angle)
    const chainId = String.fromCharCode(65 + c)
    lines.push(generateHelixChain(chainId, 1, residuesPerChain, centerX, centerY, 0, angle, rng))
  }

  lines.push('END')
  return lines.join('\n')
}

/** Generate antibody PDB with H and L chains */
export function generateAntibodyPDB(name: string, hResidues: number, lResidues: number, rng: () => number = Math.random): string {
  const lines: string[] = []
  lines.push(`HEADER    ${name}`)
  lines.push(`TITLE     ${name} - Generated by ProteinDesign Studio`)
  lines.push('REMARK    Chain H = heavy chain, Chain L = light chain')

  // Heavy chain
  lines.push(generateHelixChain('H', 1, hResidues, 0, 0, 0, 0, rng))

  // Light chain - offset to be adjacent
  lines.push(generateHelixChain('L', 1, lResidues, 12, 5, 5, 1.5, rng))

  lines.push('END')
  return lines.join('\n')
}

/** Append a binder chain to an existing PDB structure */
function appendBinderChain(pdbContent: string, binderResidues: number, rng: () => number = Math.random): string {
  // Find the last chain ID used
  const atomLines = pdbContent.split('\n').filter(l => l.startsWith('ATOM'))
  let maxChain = 'A'
  for (const line of atomLines) {
    const chain = line.substring(21, 22)
    if (chain > maxChain) maxChain = chain
  }
  const newChainId = String.fromCharCode(maxChain.charCodeAt(0) + 1)

  // Insert binder chain before END
  const binderPdb = generateHelixChain(newChainId, 1, binderResidues, 12, 5, 10, 2.0, rng)

  return pdbContent.replace('END', binderPdb + '\nEND')
}

/** Legacy single-chain generator for backwards compatibility */
export function generateMockPDB(name: string, numResidues: number): string {
  return generateMultiChainPDB(name, numResidues, 1)
}

// ---------------------------------------------------------------------------
// serializeJob – convert a DB job record into a JSON-safe plain object
// ---------------------------------------------------------------------------

export function serializeJob(job: {
  id: string
  type: string
  status: string
  name: string | null
  params: string
  result: string | null
  error: string | null
  progress: number
  createdAt: Date
  updatedAt: Date
  files: Array<{ id: string; name: string; fileType: string; size: number; createdAt: Date }>
}) {
  let parsedParams = {}
  let parsedResult = null
  try {
    parsedParams = JSON.parse(job.params)
  } catch {
    /* ignore corrupted data */
  }
  try {
    parsedResult = job.result ? JSON.parse(job.result) : null
  } catch {
    /* ignore corrupted data */
  }

  return {
    id: job.id,
    type: job.type,
    status: job.status,
    name: job.name,
    params: parsedParams,
    result: parsedResult,
    error: job.error,
    progress: job.progress,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
    files: job.files.map((f) => ({
      id: f.id,
      name: f.name,
      fileType: f.fileType,
      size: f.size,
      createdAt: f.createdAt.toISOString(),
    })),
  }
}
