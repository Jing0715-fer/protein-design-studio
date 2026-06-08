'use client'

import React, { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { FileUpload } from './file-upload'
import { OnboardingEmptyState } from './onboarding-empty-state'
import { CommandPreview } from './command-preview'
import { RFDiffusionPipeline } from './pipeline-flow-diagram'
import { useAppStore } from '@/lib/store'
import { useJobSubmit, validateContigs, validateNumberRange } from '@/hooks/use-job-submit'
import { useConnections } from '@/hooks/use-connections'
import { ConnectionStatusBadge } from '@/components/connection-status-badge'
import { toast } from 'sonner'
import {
  Dna,
  Play,
  RotateCcw,
  Settings2,
  Atom,
  Hexagon,
  Layers,
  ArrowRightLeft,
  Target,
  Zap,
  HardDrive,
  RefreshCw,
  FolderOpen,
  Upload,
} from 'lucide-react'

// Model info interface for detected checkpoint files
interface DetectedModel {
  filename: string
  name: string
  path: string
  size: number
  type: string
}

export type RFDiffusionMode =
  | 'unconditional'
  | 'motif_scaffolding'
  | 'binder_design'
  | 'symmetric_oligomer'
  | 'fold_conditioning'
  | 'partial_diffusion'
  | 'sequence_inpainting'
  | 'macrocyclic_peptide'

interface RFDiffusionParams {
  mode: RFDiffusionMode
  // Core
  contigs: string
  inputPdb: string
  numDesigns: number
  outputPrefix: string
  // Diffusion
  T: number
  partialT: number
  // Denoiser
  noiseScaleCa: number
  noiseScaleFrame: number
  // PPI
  hotspotRes: string
  // Symmetry
  symmetry: string
  // Potentials
  guidingPotentials: string
  guideScale: number
  guideDecay: string
  // Fold conditioning
  scaffoldDir: string
  targetPdb: string
  maskLoops: boolean
  // Inpainting
  inpaintSeq: string
  inpaintStr: string
  inpaintStrHelix: string
  inpaintStrStrand: string
  // Macrocyclic
  cyclic: boolean
  cycChains: string
  // Advanced
  deterministic: boolean
  writeTrajectory: boolean
  ckptOverride: string
  finalStep: number
  length: string
}

const defaultParams: RFDiffusionParams = {
  mode: 'unconditional',
  contigs: '[150-150]',
  inputPdb: '',
  numDesigns: 10,
  outputPrefix: 'samples/design',
  T: 50,
  partialT: 0,
  noiseScaleCa: 1.0,
  noiseScaleFrame: 1.0,
  hotspotRes: '',
  symmetry: '',
  guidingPotentials: '',
  guideScale: 10,
  guideDecay: 'constant',
  scaffoldDir: '',
  targetPdb: '',
  maskLoops: true,
  inpaintSeq: '',
  inpaintStr: '',
  inpaintStrHelix: '',
  inpaintStrStrand: '',
  cyclic: false,
  cycChains: 'a',
  deterministic: false,
  writeTrajectory: true,
  ckptOverride: '',
  finalStep: 1,
  length: '',
}

const modeInfo: Record<RFDiffusionMode, { label: string; icon: React.ReactNode; desc: string; color: string }> = {
  unconditional: {
    label: 'Unconditional Monomer',
    icon: <Dna className="w-4 h-4" />,
    desc: 'Generate a protein from scratch at a specified length',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  },
  motif_scaffolding: {
    label: 'Motif Scaffolding',
    icon: <Target className="w-4 h-4" />,
    desc: 'Build a new scaffold around a known functional motif',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  },
  binder_design: {
    label: 'Binder Design (PPI)',
    icon: <Layers className="w-4 h-4" />,
    desc: 'Design a de novo protein binder to a target chain',
    color: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  },
  symmetric_oligomer: {
    label: 'Symmetric Oligomer',
    icon: <Hexagon className="w-4 h-4" />,
    desc: 'Generate symmetric oligomers (Cn, Dn, tetrahedral, etc.)',
    color: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  },
  fold_conditioning: {
    label: 'Fold Conditioning',
    icon: <Settings2 className="w-4 h-4" />,
    desc: 'Condition generation on secondary structure from scaffolds',
    color: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
  },
  partial_diffusion: {
    label: 'Partial Diffusion',
    icon: <ArrowRightLeft className="w-4 h-4" />,
    desc: 'Partially noise and re-denoise for diverse variants',
    color: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20',
  },
  sequence_inpainting: {
    label: 'Sequence Inpainting',
    icon: <Atom className="w-4 h-4" />,
    desc: 'Mask and re-design residue sequences at specified positions',
    color: 'bg-teal-500/10 text-teal-600 border-teal-500/20',
  },
  macrocyclic_peptide: {
    label: 'Macrocyclic Peptide (RFpeptides)',
    icon: <Zap className="w-4 h-4" />,
    desc: 'Design cyclic peptides (monomers or binders)',
    color: 'bg-pink-500/10 text-pink-600 border-pink-500/20',
  },
}

export function RFDiffusionPanel() {
  const { uploadedFiles, isSubmitting, jobs } = useAppStore()
  const { getConnectionStatus } = useConnections()
  const activeConnection = getConnectionStatus('rfdiffusion')

  // Check if onboarding should be shown (no files uploaded and no jobs for this tool)
  const hasFiles = uploadedFiles.rfdiffusion.length > 0
  const hasJobs = jobs.some((j) => j.type === 'rfdiffusion')
  const showOnboarding = !hasFiles && !hasJobs
  const [params, setParams] = useState<RFDiffusionParams>(defaultParams)
  const [detectedModels, setDetectedModels] = useState<DetectedModel[]>([])
  const [modelsLoading, setModelsLoading] = useState(false)

  // Fetch detected models from the API
  const fetchModels = async () => {
    setModelsLoading(true)
    try {
      const res = await fetch('/api/models?type=rfdiffusion')
      if (res.ok) {
        const data = await res.json()
        setDetectedModels(data.models || [])
      }
    } catch {
      // Silently fail - models are optional
    } finally {
      setModelsLoading(false)
    }
  }

  // Load models on mount
  useEffect(() => {
    fetchModels()
  }, [])

  const updateParam = <K extends keyof RFDiffusionParams>(
    key: K,
    value: RFDiffusionParams[K]
  ) => {
    setParams((prev) => ({ ...prev, [key]: value }))
  }

  const { submit } = useJobSubmit({
    tool: 'rfdiffusion',
    getParams: () => {
      const files = uploadedFiles.rfdiffusion
      const inputFile = files.find((f) => f.slot === 'input') || files[0]
      return {
        ...params,
        inputPdbName: inputFile?.name || null,
      }
    },
    getFiles: () => uploadedFiles.rfdiffusion.map((f) => ({ name: f.name, content: f.content, fileType: f.slot || 'pdb_input' })),
    jobName: `RFdiffusion - ${modeInfo[params.mode].label}`,
    validate: () => {
      // Validate contigs
      const contigsErr = validateContigs(params.contigs)
      if (contigsErr) return contigsErr
      // Validate numDesigns
      const numErr = validateNumberRange(params.numDesigns, 1, 1000, 'Number of Designs')
      if (numErr) return numErr
      // Validate T
      const tErr = validateNumberRange(params.T, 1, 500, 'Diffusion Steps')
      if (tErr) return tErr
      // For non-unconditional modes, an input file is required
      if (params.mode !== 'unconditional' && uploadedFiles.rfdiffusion.length === 0) {
        return 'An input PDB file is required for this mode'
      }
      // For binder design, hotspot residues should be specified
      if (params.mode === 'binder_design' && !params.hotspotRes.trim()) {
        return 'Hotspot residues are required for binder design'
      }
      return null
    },
  })

  const handleReset = () => {
    setParams(defaultParams)
  }

  return (
    <div className="space-y-6">
      {/* Pipeline Flow Diagram */}
      <RFDiffusionPipeline />

      {/* First-time user onboarding */}
      {showOnboarding && (
        <OnboardingEmptyState
          tool="rfdiffusion"
          title="Welcome to RFdiffusion"
          description="Start by selecting a design mode, then upload an input PDB or generate unconditionally"
          steps={[
            {
              text: 'Select a design mode below (e.g. Unconditional Monomer for de novo generation)',
              icon: <Dna className="w-4 h-4 text-emerald-500" />,
            },
            {
              text: 'Upload an input PDB file for conditional modes, or use Unconditional mode without a file',
              icon: <Upload className="w-4 h-4 text-muted-foreground" />,
            },
            {
              text: 'Configure parameters and click "Run RFdiffusion" to start',
              icon: <Play className="w-4 h-4 text-muted-foreground" />,
            },
          ]}
          demoKeys={['rfdiffusion_unconditional', 'rfdiffusion_motif', 'rfdiffusion_binder']}
        />
      )}

      {/* Mode Selection */}
      <Card className="section-accent-emerald">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Dna className="w-5 h-5 text-primary" />
            RFdiffusion
            <ConnectionStatusBadge toolType="rfdiffusion" />
          </CardTitle>
          <CardDescription className="flex items-center gap-2">
            <span>De novo protein structure generation using diffusion models. Generates protein backbones with or without conditional information.</span>
            {activeConnection && (
              <span className="text-[10px] text-muted-foreground/60 whitespace-nowrap">
                via {activeConnection.name}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Label className="text-sm font-medium mb-3 block">Design Mode</Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {(Object.entries(modeInfo) as [RFDiffusionMode, typeof modeInfo[RFDiffusionMode]][]).map(
              ([mode, info]) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() => updateParam('mode', mode)}
                  className={`flex items-start gap-2 p-3 rounded-lg border text-left transition-all ${
                    params.mode === mode
                      ? `${info.color} border-current`
                      : 'border-border hover:border-primary/30 bg-background'
                  }`}
                >
                  <div className="mt-0.5">{info.icon}</div>
                  <div>
                    <div className="text-sm font-medium">{info.label}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{info.desc}</div>
                  </div>
                </button>
              )
            )}
          </div>
        </CardContent>
      </Card>

      {/* Input & Contig */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Target className="w-4 h-4" />
            Input & Contig Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileUpload
            tool="rfdiffusion"
            slot="input"
            label="Input PDB File"
            description="Upload the input structure (motif, target, or scaffold)"
          />

          <div className="space-y-2">
            <Label htmlFor="contigs">Contig String</Label>
            <Input
              id="contigs"
              value={params.contigs}
              onChange={(e) => updateParam('contigs', e.target.value)}
              placeholder="[150-150]"
            />
            <p className="text-xs text-muted-foreground">
              Define protein layout. Letter-prefixed = motif residues (e.g. A10-25), numbers = residues to build, /0 = chain break
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="length">Length Constraint</Label>
              <Input
                id="length"
                value={params.length}
                onChange={(e) => updateParam('length', e.target.value)}
                placeholder="e.g. 55-55 or 100-200"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="numDesigns">Number of Designs</Label>
              <Input
                id="numDesigns"
                type="number"
                min={1}
                max={1000}
                value={params.numDesigns}
                onChange={(e) => updateParam('numDesigns', parseInt(e.target.value) || 10)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="outputPrefix">Output Prefix</Label>
            <Input
              id="outputPrefix"
              value={params.outputPrefix}
              onChange={(e) => updateParam('outputPrefix', e.target.value)}
              placeholder="samples/design"
            />
          </div>

          {/* Mode-specific fields */}
          {params.mode === 'binder_design' && (
            <div className="space-y-2">
              <Label htmlFor="hotspotRes">Hotspot Residues</Label>
              <Input
                id="hotspotRes"
                value={params.hotspotRes}
                onChange={(e) => updateParam('hotspotRes', e.target.value)}
                placeholder="A30,A33,A34"
              />
              <p className="text-xs text-muted-foreground">
                Target residues the binder must contact (3-6 recommended)
              </p>
            </div>
          )}

          {params.mode === 'symmetric_oligomer' && (
            <div className="space-y-2">
              <Label htmlFor="symmetry">Symmetry Type</Label>
              <Select value={params.symmetry} onValueChange={(v) => updateParam('symmetry', v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select symmetry" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="c2">C2 (2-fold cyclic)</SelectItem>
                  <SelectItem value="c3">C3 (3-fold cyclic)</SelectItem>
                  <SelectItem value="c4">C4 (4-fold cyclic)</SelectItem>
                  <SelectItem value="c5">C5 (5-fold cyclic)</SelectItem>
                  <SelectItem value="c6">C6 (6-fold cyclic)</SelectItem>
                  <SelectItem value="d2">D2 (2-fold dihedral)</SelectItem>
                  <SelectItem value="d3">D3 (3-fold dihedral)</SelectItem>
                  <SelectItem value="d4">D4 (4-fold dihedral)</SelectItem>
                  <SelectItem value="tetrahedral">Tetrahedral</SelectItem>
                  <SelectItem value="octahedral">Octahedral</SelectItem>
                  <SelectItem value="icosahedral">Icosahedral</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {(params.mode === 'sequence_inpainting' || params.mode === 'motif_scaffolding') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="inpaintSeq">Inpaint Sequence</Label>
                <Input
                  id="inpaintSeq"
                  value={params.inpaintSeq}
                  onChange={(e) => updateParam('inpaintSeq', e.target.value)}
                  placeholder="[A1/A30-40]"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="inpaintStr">Inpaint Structure</Label>
                <Input
                  id="inpaintStr"
                  value={params.inpaintStr}
                  onChange={(e) => updateParam('inpaintStr', e.target.value)}
                  placeholder="[B165-178]"
                />
              </div>
            </div>
          )}

          {params.mode === 'sequence_inpainting' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="inpaintStrHelix">Inpaint Str. (Helix)</Label>
                <Input
                  id="inpaintStrHelix"
                  value={params.inpaintStrHelix}
                  onChange={(e) => updateParam('inpaintStrHelix', e.target.value)}
                  placeholder="[B1-20]"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="inpaintStrStrand">Inpaint Str. (Strand)</Label>
                <Input
                  id="inpaintStrStrand"
                  value={params.inpaintStrStrand}
                  onChange={(e) => updateParam('inpaintStrStrand', e.target.value)}
                  placeholder="[B30-45]"
                />
              </div>
            </div>
          )}

          {params.mode === 'partial_diffusion' && (
            <div className="space-y-2">
              <Label>Partial T (Timestep to noise to): {params.partialT}</Label>
              <Slider
                value={[params.partialT]}
                onValueChange={([v]) => updateParam('partialT', v)}
                min={1}
                max={params.T}
                step={1}
              />
              <p className="text-xs text-muted-foreground">
                More = more diversity from original structure
              </p>
            </div>
          )}

          {params.mode === 'fold_conditioning' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="scaffoldDir">Scaffold Directory</Label>
                <Input
                  id="scaffoldDir"
                  value={params.scaffoldDir}
                  onChange={(e) => updateParam('scaffoldDir', e.target.value)}
                  placeholder="Path to scaffold .pt files"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="targetPdb">Target PDB (for scaffold-guided PPI)</Label>
                <Input
                  id="targetPdb"
                  value={params.targetPdb}
                  onChange={(e) => updateParam('targetPdb', e.target.value)}
                  placeholder="Path to target PDB"
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="maskLoops"
                  checked={params.maskLoops}
                  onCheckedChange={(v) => updateParam('maskLoops', v)}
                />
                <Label htmlFor="maskLoops">Mask Loops (allows length variation)</Label>
              </div>
            </div>
          )}

          {params.mode === 'macrocyclic_peptide' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Switch
                  id="cyclic"
                  checked={params.cyclic}
                  onCheckedChange={(v) => updateParam('cyclic', v)}
                />
                <Label htmlFor="cyclic">Enable Cyclic Peptide Design</Label>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cycChains">Cyclize Chains</Label>
                <Input
                  id="cycChains"
                  value={params.cycChains}
                  onChange={(e) => updateParam('cycChains', e.target.value)}
                  placeholder="a (or abcd for multi-chain)"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diffusion & Denoiser Settings */}
      <Accordion type="multiple" defaultValue={['diffusion']} className="space-y-2">
        <AccordionItem value="diffusion">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <Settings2 className="w-4 h-4" />
                Diffusion & Denoiser Settings
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Diffusion Steps (T): {params.T}</Label>
                  <Slider
                    value={[params.T]}
                    onValueChange={([v]) => updateParam('T', v)}
                    min={10}
                    max={200}
                    step={5}
                  />
                  <p className="text-xs text-muted-foreground">
                    Fewer steps = faster; ~20-50 works well
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>CA Noise Scale: {params.noiseScaleCa.toFixed(2)}</Label>
                  <Slider
                    value={[params.noiseScaleCa]}
                    onValueChange={([v]) => updateParam('noiseScaleCa', v)}
                    min={0}
                    max={1}
                    step={0.05}
                  />
                  <p className="text-xs text-muted-foreground">
                    Lower = higher quality, less diversity. 0.5 recommended for PPI
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Frame Noise Scale: {params.noiseScaleFrame.toFixed(2)}</Label>
                  <Slider
                    value={[params.noiseScaleFrame]}
                    onValueChange={([v]) => updateParam('noiseScaleFrame', v)}
                    min={0}
                    max={1}
                    step={0.05}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="finalStep">Final Step</Label>
                    <Input
                      id="finalStep"
                      type="number"
                      min={1}
                      max={params.T}
                      value={params.finalStep}
                      onChange={(e) => updateParam('finalStep', parseInt(e.target.value) || 1)}
                    />
                  </div>
                  <div className="flex items-center gap-4 pt-6">
                    <div className="flex items-center gap-2">
                      <Switch
                        id="deterministic"
                        checked={params.deterministic}
                        onCheckedChange={(v) => updateParam('deterministic', v)}
                      />
                      <Label htmlFor="deterministic">Deterministic</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        id="writeTrajectory"
                        checked={params.writeTrajectory}
                        onCheckedChange={(v) => updateParam('writeTrajectory', v)}
                      />
                      <Label htmlFor="writeTrajectory">Trajectory</Label>
                    </div>
                  </div>
                </div>
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>

        <AccordionItem value="potentials">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <Zap className="w-4 h-4" />
                Auxiliary Potentials
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="guidingPotentials">Guiding Potentials</Label>
                  <Textarea
                    id="guidingPotentials"
                    value={params.guidingPotentials}
                    onChange={(e) => updateParam('guidingPotentials', e.target.value)}
                    placeholder='["type:monomer_ROG,weight:1"] or ["type:olig_contacts,weight_intra:1,weight_inter:0.1"]'
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">
                    Available types: monomer_ROG, olig_contacts, substrate_contacts
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Guide Scale: {params.guideScale}</Label>
                    <Slider
                      value={[params.guideScale]}
                      onValueChange={([v]) => updateParam('guideScale', v)}
                      min={1}
                      max={100}
                      step={1}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="guideDecay">Guide Decay</Label>
                    <Select value={params.guideDecay} onValueChange={(v) => updateParam('guideDecay', v)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="constant">Constant</SelectItem>
                        <SelectItem value="linear">Linear</SelectItem>
                        <SelectItem value="quadratic">Quadratic</SelectItem>
                        <SelectItem value="cubic">Cubic</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>

        <AccordionItem value="checkpoint">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <Layers className="w-4 h-4" />
                Model Checkpoint
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4">
              <div className="space-y-4">
                {/* Detected Models */}
                {modelsLoading && detectedModels.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Scanning for model checkpoints...
                  </div>
                ) : detectedModels.length > 0 ? (
                  <div className="space-y-2">
                    <Label htmlFor="modelSelect">Select Model Checkpoint</Label>
                    <Select
                      value={params.ckptOverride || '_auto'}
                      onValueChange={(v) => updateParam('ckptOverride', v === '_auto' ? '' : v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Auto-select based on mode" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="_auto">
                          <span className="flex items-center gap-2">
                            <Zap className="w-3 h-3" />
                            Auto-select (based on design mode)
                          </span>
                        </SelectItem>
                        {detectedModels.map((model) => (
                          <SelectItem key={model.filename} value={model.path}>
                            <span className="flex items-center gap-2">
                              <HardDrive className="w-3 h-3 shrink-0" />
                              <span className="truncate">{model.name}</span>
                              <span className="text-muted-foreground text-[10px] shrink-0">
                                ({model.size} MB)
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Models are automatically detected from the <code className="text-[10px] bg-muted px-1 py-0.5 rounded">models/</code> directory.
                      {detectedModels.length} model(s) found.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 p-3 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs">
                      <FolderOpen className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="text-amber-700 dark:text-amber-400">
                        No model files detected in the <code className="text-[10px] bg-amber-500/10 px-1 py-0.5 rounded">models/</code> directory.
                        Download RFdiffusion checkpoints and place them there.
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={fetchModels}
                      disabled={modelsLoading}
                    >
                      <RefreshCw className={`w-3 h-3 ${modelsLoading ? 'animate-spin' : ''}`} />
                      Rescan Models
                    </Button>
                  </div>
                )}

                {/* Custom path override */}
                <div className="space-y-2">
                  <Label htmlFor="ckptOverride">Custom Checkpoint Path</Label>
                  <Input
                    id="ckptOverride"
                    value={params.ckptOverride}
                    onChange={(e) => updateParam('ckptOverride', e.target.value)}
                    placeholder="Leave empty for auto-selection"
                  />
                  <p className="text-xs text-muted-foreground">
                    Override with a custom path. Takes priority over selection above.
                  </p>
                </div>

                {/* Available model reference */}
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Available RFdiffusion Models</Label>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Base_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Complex_base_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Complex_Fold_base_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                      InpaintSeq_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                      InpaintSeq_Fold_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
                      ActiveSite_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Base_epoch8_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      Complex_beta_ckpt.pt
                    </Badge>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      RF_structure_prediction_weights.pt
                    </Badge>
                  </div>
                  {detectedModels.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {detectedModels.map((m) => (
                        <Badge key={m.filename} variant="secondary" className="text-[10px] gap-1 bg-emerald-500/10 text-emerald-600">
                          ✓ {m.filename} ({m.size} MB)
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>
      </Accordion>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <Button
          onClick={submit}
          disabled={isSubmitting}
          className="flex items-center gap-2"
        >
          <Play className="w-4 h-4" />
          {isSubmitting ? 'Submitting...' : 'Run RFdiffusion'}
        </Button>
        <Button variant="outline" onClick={handleReset} className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4" />
          Reset Parameters
        </Button>
      </div>

      {/* Command Preview */}
      <CommandPreview
        title="Command Preview"
        commands={[
          {
            comment: 'RFdiffusion inference',
            command: generateCommand(params),
          },
        ]}
      />
    </div>
  )
}

function generateCommand(params: RFDiffusionParams): string {
  const parts = ['./scripts/run_inference.py']

  if (params.mode === 'symmetric_oligomer') {
    parts.push('--config-name symmetry')
  }

  parts.push(`'contigmap.contigs=${params.contigs}'`)

  if (params.inputPdb) {
    parts.push(`inference.input_pdb=${params.inputPdb}`)
  }

  parts.push(`inference.num_designs=${params.numDesigns}`)
  parts.push(`inference.output_prefix=${params.outputPrefix}`)
  parts.push(`diffuser.T=${params.T}`)

  if (params.mode === 'binder_design' && params.hotspotRes) {
    parts.push(`'ppi.hotspot_res=[${params.hotspotRes}]'`)
  }

  if (params.mode === 'symmetric_oligomer' && params.symmetry) {
    parts.push(`inference.symmetry=${params.symmetry}`)
  }

  if (params.mode === 'partial_diffusion' && params.partialT > 0) {
    parts.push(`diffuser.partial_T=${params.partialT}`)
  }

  if (params.noiseScaleCa !== 1.0) {
    parts.push(`denoiser.noise_scale_ca=${params.noiseScaleCa}`)
  }

  if (params.noiseScaleFrame !== 1.0) {
    parts.push(`denoiser.noise_scale_frame=${params.noiseScaleFrame}`)
  }

  if (params.mode === 'fold_conditioning') {
    parts.push('scaffoldguided.scaffoldguided=True')
    if (params.scaffoldDir) parts.push(`scaffoldguided.scaffold_dir=${params.scaffoldDir}`)
    if (params.targetPdb) parts.push(`scaffoldguided.target_path=${params.targetPdb}`)
    if (!params.maskLoops) parts.push('scaffoldguided.mask_loops=False')
  }

  if (params.inpaintSeq) {
    parts.push(`'contigmap.inpaint_seq=${params.inpaintSeq}'`)
  }
  if (params.inpaintStr) {
    parts.push(`'contigmap.inpaint_str=${params.inpaintStr}'`)
  }

  if (params.mode === 'macrocyclic_peptide' && params.cyclic) {
    parts.push('inference.cyclic=True')
    parts.push(`inference.cyc_chains='${params.cycChains}'`)
  }

  if (params.guidingPotentials) {
    parts.push(`'potentials.guiding_potentials=${params.guidingPotentials}'`)
    parts.push(`potentials.guide_scale=${params.guideScale}`)
    parts.push(`potentials.guide_decay=${params.guideDecay}`)
  }

  if (params.deterministic) parts.push('inference.deterministic=True')
  if (!params.writeTrajectory) parts.push('inference.write_trajectory=False')
  if (params.ckptOverride) parts.push(`inference.ckpt_override_path=${params.ckptOverride}`)
  if (params.finalStep !== 1) parts.push(`inference.final_step=${params.finalStep}`)
  if (params.length) parts.push(`contigmap.length=${params.length}`)

  return parts.join(' \\\n  ')
}
