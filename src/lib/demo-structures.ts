// Demo PDB structures for users who don't have their own files
// These are simplified representative structures for each tool

export const DEMO_STRUCTURES: Record<string, {
  name: string
  description: string
  tool: string
  slot?: string // Optional slot to match FileUpload slot (e.g., 'target', 'framework')
  pdbContent: string
}> = {
  rfdiffusion_unconditional: {
    name: 'demo_unconditional.pdb',
    description: 'Small helical bundle (80 residues) — for unconditional generation',
    tool: 'rfdiffusion',
    pdbContent: generateHelixBundle(80),
  },
  rfdiffusion_motif: {
    name: 'demo_motif.pdb',
    description: 'Catalytic triad motif scaffold (60 residues) — for motif scaffolding',
    tool: 'rfdiffusion',
    slot: 'input',
    pdbContent: generateMotifScaffold(60),
  },
  rfdiffusion_binder: {
    name: 'demo_target.pdb',
    description: 'Target protein with exposed helix (100 residues) — for binder design',
    tool: 'rfdiffusion',
    slot: 'input',
    pdbContent: generateTargetProtein(100),
  },
  rfantibody_target: {
    name: 'demo_antigen.pdb',
    description: 'Antigen target protein (120 residues) — for antibody design',
    tool: 'rfantibody',
    slot: 'target',
    pdbContent: generateAntigen(120),
  },
  rfantibody_framework: {
    name: 'demo_framework.pdb',
    description: 'Antibody framework (HLT format, 200 residues) — for antibody design',
    tool: 'rfantibody',
    slot: 'framework',
    pdbContent: generateFramework(200),
  },
  proteinmpnn_monomer: {
    name: 'demo_monomer.pdb',
    description: 'Single-chain monomer (100 residues) — for sequence design',
    tool: 'proteinmpnn',
    pdbContent: generateHelixBundle(100),
  },
  proteinmpnn_complex: {
    name: 'demo_complex.pdb',
    description: 'Two-chain complex (A: 80, B: 60 residues) — for PPI sequence design',
    tool: 'proteinmpnn',
    pdbContent: generateComplex(),
  },
}

function generateHelixBundle(numResidues: number): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO HELICAL BUNDLE')
  lines.push('TITLE     Demo structure for ProteinDesign Studio')
  lines.push('REMARK    Generated demo structure - not a real protein')

  let atomNum = 1
  // Create a 3-helix bundle
  const helices = [
    { startX: 0, startZ: 0, phase: 0 },
    { startX: 10, startZ: 0, phase: 2.09 },
    { startX: 5, startZ: 8.66, phase: 4.19 },
  ]

  const residuesPerHelix = Math.floor(numResidues / 3)
  for (const helix of helices) {
    for (let i = 1; i <= residuesPerHelix; i++) {
      // Alpha helix parameters: rise 1.5A, 100° rotation per residue
      const angle = (i * 100 * Math.PI / 180) + helix.phase
      const r = 2.3
      const x = helix.startX + r * Math.cos(angle)
      const y = r * Math.sin(angle)
      const z = i * 1.5

      lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'A', i + (helices.indexOf(helix) * residuesPerHelix), x, y - 0.5, z, 'N'))
      lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'A', i + (helices.indexOf(helix) * residuesPerHelix), x, y, z, 'C'))
      lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'A', i + (helices.indexOf(helix) * residuesPerHelix), x + 0.5, y + 0.3, z + 0.5, 'C'))
      lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'A', i + (helices.indexOf(helix) * residuesPerHelix), x + 0.8, y - 0.2, z + 0.8, 'O'))
      lines.push(formatAtomLine(atomNum++, 'CB', 'ALA', 'A', i + (helices.indexOf(helix) * residuesPerHelix), x - 0.5, y + 0.5, z - 0.3, 'C'))
    }
  }

  lines.push('END')
  return lines.join('\n')
}

function generateMotifScaffold(numResidues: number): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO MOTIF SCAFFOLD')
  lines.push('TITLE     Demo catalytic triad motif for scaffolding')
  lines.push('REMARK    Generated demo structure - not a real protein')

  let atomNum = 1
  for (let i = 1; i <= numResidues; i++) {
    const x = Math.cos(i * 1.8) * 2.3
    const y = Math.sin(i * 1.8) * 2.3
    const z = i * 1.5

    // Use different residue types for the "motif" region (residues 25-35)
    let resName = 'ALA'
    if (i >= 25 && i <= 27) resName = 'SER'  // Catalytic Ser
    if (i >= 30 && i <= 32) resName = 'HIS'  // Catalytic His
    if (i >= 33 && i <= 35) resName = 'ASP'  // Catalytic Asp

    lines.push(formatAtomLine(atomNum++, 'N', resName, 'A', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', resName, 'A', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', resName, 'A', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', resName, 'A', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  lines.push('END')
  return lines.join('\n')
}

function generateTargetProtein(numResidues: number): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO TARGET PROTEIN')
  lines.push('TITLE     Demo target protein for binder design')
  lines.push('REMARK    Generated demo structure - not a real protein')

  let atomNum = 1
  for (let i = 1; i <= numResidues; i++) {
    // Create an elongated structure (like an exposed helix)
    const x = 5 * Math.cos(i * 100 * Math.PI / 180)
    const y = 5 * Math.sin(i * 100 * Math.PI / 180)
    const z = i * 1.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'A', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'A', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'A', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'A', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  lines.push('END')
  return lines.join('\n')
}

function generateAntigen(numResidues: number): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO ANTIGEN')
  lines.push('TITLE     Demo antigen for RFantibody')
  lines.push('REMARK    Generated demo structure - not a real protein')

  let atomNum = 1
  // Create a beta-sheet barrel structure (common antigen fold)
  for (let i = 1; i <= numResidues; i++) {
    const betaAngle = Math.floor((i - 1) / 5) * Math.PI / 6
    const x = 8 * Math.cos(betaAngle) + (i % 5) * 0.5
    const y = 8 * Math.sin(betaAngle) + (i % 3) * 0.3
    const z = (Math.floor((i - 1) / 5)) * 3.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'A', i, x + 0.3, y + 0.2, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'A', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'A', i, x - 0.3, y - 0.2, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'A', i, x - 0.6, y + 0.1, z + 0.8, 'O'))
  }

  lines.push('END')
  return lines.join('\n')
}

function generateFramework(numResidues: number): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO ANTIBODY FRAMEWORK')
  lines.push('TITLE     Demo antibody framework (HLT format)')
  lines.push('REMARK    Generated demo structure - not a real protein')
  lines.push('REMARK    Chain H = heavy, Chain L = light')

  let atomNum = 1
  // Chain H (heavy chain framework) - first 120 residues
  const hResidues = Math.min(120, Math.floor(numResidues * 0.6))
  for (let i = 1; i <= hResidues; i++) {
    const angle = i * 100 * Math.PI / 180
    const x = 3 * Math.cos(angle)
    const y = 3 * Math.sin(angle)
    const z = i * 1.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'H', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'H', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'H', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'H', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  // Chain L (light chain framework) - remaining residues
  const lResidues = numResidues - hResidues
  for (let i = 1; i <= lResidues; i++) {
    const angle = i * 100 * Math.PI / 180
    const x = 15 + 3 * Math.cos(angle)
    const y = 3 * Math.sin(angle)
    const z = i * 1.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'L', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'L', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'L', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'L', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  lines.push('END')
  return lines.join('\n')
}

function generateComplex(): string {
  const lines: string[] = []
  lines.push('HEADER    DEMO PROTEIN COMPLEX')
  lines.push('TITLE     Demo two-chain complex for ProteinMPNN')
  lines.push('REMARK    Generated demo structure - not a real protein')
  lines.push('REMARK    Chain A = receptor (80 residues), Chain B = binder (60 residues)')

  let atomNum = 1

  // Chain A - larger receptor
  for (let i = 1; i <= 80; i++) {
    const angle = i * 100 * Math.PI / 180
    const x = 6 * Math.cos(angle)
    const y = 6 * Math.sin(angle)
    const z = i * 1.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'A', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'A', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'A', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'A', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  // Chain B - smaller binder
  for (let i = 1; i <= 60; i++) {
    const angle = i * 100 * Math.PI / 180
    const x = 12 + 3 * Math.cos(angle)
    const y = 3 * Math.sin(angle)
    const z = i * 1.5

    lines.push(formatAtomLine(atomNum++, 'N', 'ALA', 'B', i, x + 0.5, y + 0.3, z - 0.5, 'N'))
    lines.push(formatAtomLine(atomNum++, 'CA', 'ALA', 'B', i, x, y, z, 'C'))
    lines.push(formatAtomLine(atomNum++, 'C', 'ALA', 'B', i, x - 0.5, y - 0.3, z + 0.5, 'C'))
    lines.push(formatAtomLine(atomNum++, 'O', 'ALA', 'B', i, x - 0.8, y + 0.2, z + 0.8, 'O'))
  }

  lines.push('END')
  return lines.join('\n')
}

function formatAtomLine(
  atomNum: number,
  atomName: string,
  resName: string,
  chainId: string,
  resSeq: number,
  x: number,
  y: number,
  z: number,
  element: string
): string {
  const bFactor = (70 + Math.random() * 25).toFixed(2)
  return (
    `ATOM  ${atomNum.toString().padStart(5)} ${atomName.padEnd(4)}${resName} ${chainId}` +
    `${resSeq.toString().padStart(4)}    ` +
    `${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}` +
    `  1.00 ${bFactor}           ${element}`
  )
}
