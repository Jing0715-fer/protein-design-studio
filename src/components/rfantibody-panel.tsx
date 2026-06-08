'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FileUpload } from './file-upload'
import { OnboardingEmptyState } from './onboarding-empty-state'
import { CommandPreview } from './command-preview'
import { RFantibodyPipeline } from './pipeline-flow-diagram'
import { useAppStore } from '@/lib/store'
import { useJobSubmit, validateNumberRange } from '@/hooks/use-job-submit'
import { useConnections } from '@/hooks/use-connections'
import { ConnectionStatusBadge } from '@/components/connection-status-badge'
import {
  Syringe,
  Play,
  RotateCcw,
  Dna,
  FlaskConical,
  ShieldCheck,
  CircleDot,
  CheckCircle2,
  Upload,
} from 'lucide-react'

export type RFantibodyStep = 'backbone' | 'sequence' | 'validation'
export type RFantibodyMode = 'antibody' | 'nanobody'

interface CDRLoopConfig {
  H1: string
  H2: string
  H3: string
  L1: string
  L2: string
  L3: string
}

interface RFantibodyParams {
  // Mode
  designMode: RFantibodyMode

  // Step 1: Backbone Design (RFdiffusion)
  targetPdb: string
  frameworkPdb: string
  numDesigns: number
  designLoops: CDRLoopConfig
  hotspots: string
  deterministic: boolean

  // Step 2: Sequence Design (ProteinMPNN)
  designLoopsMpnn: string // which CDR loops to design
  seqsPerStruct: number
  temperature: number
  deterministicMpnn: boolean

  // Step 3: Structure Prediction (RF2)
  numRecycles: number
  seed: number
  hotspotShowProp: number

  // Pipeline control
  runFullPipeline: boolean
  stopAfterStep: RFantibodyStep
}

const defaultParams: RFantibodyParams = {
  designMode: 'antibody',
  targetPdb: '',
  frameworkPdb: '',
  numDesigns: 20,
  designLoops: {
    H1: '7',
    H2: '6',
    H3: '5-13',
    L1: '8-13',
    L2: '7',
    L3: '9-11',
  },
  hotspots: '',
  deterministic: false,

  designLoopsMpnn: 'H1,H2,H3,L1,L2,L3',
  seqsPerStruct: 5,
  temperature: 0.1,
  deterministicMpnn: false,

  numRecycles: 10,
  seed: 0,
  hotspotShowProp: 0.1,

  runFullPipeline: true,
  stopAfterStep: 'validation',
}

const cdrLoopDescriptions: Record<string, string> = {
  H1: 'CDR H1 (Heavy Chain)',
  H2: 'CDR H2 (Heavy Chain)',
  H3: 'CDR H3 (Heavy Chain - most variable)',
  L1: 'CDR L1 (Light Chain)',
  L2: 'CDR L2 (Light Chain)',
  L3: 'CDR L3 (Light Chain)',
}

const pipelineSteps = [
  {
    id: 'backbone' as const,
    label: 'Backbone Design',
    stepNumber: 1,
    icon: Dna,
    tool: 'RFdiffusion (antibody-finetuned)',
    desc: 'Design antibody/nanobody backbone structures docked to target antigen',
  },
  {
    id: 'sequence' as const,
    label: 'Sequence Design',
    stepNumber: 2,
    icon: FlaskConical,
    tool: 'ProteinMPNN',
    desc: 'Assign amino acid sequences to CDR loops',
  },
  {
    id: 'validation' as const,
    label: 'Structure Validation',
    stepNumber: 3,
    icon: ShieldCheck,
    tool: 'RoseTTAFold2 (antibody-finetuned)',
    desc: 'Predict structure and score confidence for filtering',
  },
]

export function RFantibodyPanel() {
  const { uploadedFiles, isSubmitting, jobs } = useAppStore()
  const { getConnectionStatus } = useConnections()
  const activeConnection = getConnectionStatus('rfantibody')
  const [params, setParams] = useState<RFantibodyParams>(defaultParams)
  const [activeStep, setActiveStep] = useState<RFantibodyStep>('backbone')
  const [stepTransitionKey, setStepTransitionKey] = useState(0)

  // Check if onboarding should be shown (no files uploaded and no jobs for this tool)
  const hasFiles = uploadedFiles.rfantibody.length > 0
  const hasJobs = jobs.some((j) => j.type === 'rfantibody')
  const showOnboarding = !hasFiles && !hasJobs

  // Check if there are any completed RFantibody jobs (for step completion indicators)
  const hasCompletedPipeline = jobs.some(
    (j) => j.type === 'rfantibody' && j.status === 'completed'
  )

  // Determine which steps are completed based on required inputs
  const stepCompleted: Record<RFantibodyStep, boolean> = {
    backbone: !!uploadedFiles.rfantibody.find((f) => f.slot === 'target'),
    sequence: !!uploadedFiles.rfantibody.find((f) => f.slot === 'target'),
    validation: hasCompletedPipeline,
  }

  const handleStepChange = (step: RFantibodyStep) => {
    if (activeStep !== step) {
      setActiveStep(step)
      setStepTransitionKey((k) => k + 1)
    }
  }

  const updateParam = <K extends keyof RFantibodyParams>(
    key: K,
    value: RFantibodyParams[K]
  ) => {
    setParams((prev) => ({ ...prev, [key]: value }))
  }

  const updateCDRLoop = (loop: keyof CDRLoopConfig, value: string) => {
    setParams((prev) => ({
      ...prev,
      designLoops: { ...prev.designLoops, [loop]: value },
    }))
  }

  const { submit } = useJobSubmit({
    tool: 'rfantibody',
    getParams: () => {
      const files = uploadedFiles.rfantibody
      const targetFile = files.find((f) => f.slot === 'target')
      const frameworkFile = files.find((f) => f.slot === 'framework')
      return {
        ...params,
        targetPdbName: targetFile?.name || null,
        frameworkPdbName: frameworkFile?.name || null,
      }
    },
    getFiles: () => uploadedFiles.rfantibody.map((f) => ({ name: f.name, content: f.content, fileType: f.slot || 'pdb_input' })),
    jobName: `RFantibody ${params.designMode === 'nanobody' ? 'Nanobody' : 'Antibody'} Pipeline`,
    validate: () => {
      // Validate numDesigns
      const numErr = validateNumberRange(params.numDesigns, 1, 10000, 'Number of Designs')
      if (numErr) return numErr
      // Validate seqsPerStruct
      const seqErr = validateNumberRange(params.seqsPerStruct, 1, 100, 'Sequences per Structure')
      if (seqErr) return seqErr
      // Need at least target PDB (in the 'target' slot)
      const targetFile = uploadedFiles.rfantibody.find((f) => f.slot === 'target')
      if (!targetFile) {
        return 'Target antigen PDB file is required'
      }
      // For antibody mode, need framework too (in the 'framework' slot)
      if (params.designMode === 'antibody') {
        const frameworkFile = uploadedFiles.rfantibody.find((f) => f.slot === 'framework')
        if (!frameworkFile) {
          return 'Antibody framework PDB file is required for antibody mode'
        }
      }
      return null
    },
  })

  const handleReset = () => {
    setParams(defaultParams)
  }

  // Calculate progress percentage for the connecting line
  const progressPercent = activeStep === 'backbone' ? 0 : activeStep === 'sequence' ? 50 : 100

  return (
    <div className="space-y-6">
      {/* Pipeline Flow Diagram */}
      <RFantibodyPipeline />

      {/* First-time user onboarding */}
      {showOnboarding && (
        <OnboardingEmptyState
          tool="rfantibody"
          title="Welcome to RFantibody"
          description="Upload a target antigen PDB to begin antibody design"
          steps={[
            {
              text: 'Upload a target antigen PDB file — the protein your antibody should bind to',
              icon: <Upload className="w-4 h-4 text-primary" />,
            },
            {
              text: 'Optionally upload an antibody framework PDB (required for Antibody mode)',
              icon: <Syringe className="w-4 h-4 text-muted-foreground" />,
            },
            {
              text: 'Configure CDR loops and run the 3-step pipeline: Backbone → Sequence → Validation',
              icon: <Play className="w-4 h-4 text-muted-foreground" />,
            },
          ]}
          demoKeys={['rfantibody_target', 'rfantibody_framework']}
        />
      )}

      {/* Pipeline Overview */}
      <Card className="section-accent-cyan">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Syringe className="w-5 h-5 text-primary" />
            RFantibody
            <ConnectionStatusBadge toolType="rfantibody" />
          </CardTitle>
          <CardDescription className="flex items-center gap-2">
            <span>Structure-based de novo antibody and nanobody design pipeline. Three sequential methods: RFdiffusion → ProteinMPNN → RoseTTAFold2.</span>
            {activeConnection && (
              <span className="text-[10px] text-muted-foreground/60 whitespace-nowrap">
                via {activeConnection.name}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Design Mode Selection */}
          <div className="flex items-center gap-4 mb-4">
            <Label className="text-sm font-medium">Design Mode:</Label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateParam('designMode', 'antibody')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                  params.designMode === 'antibody'
                    ? 'bg-primary/10 text-primary border-primary/30'
                    : 'border-border hover:border-primary/30'
                }`}
              >
                <Syringe className="w-4 h-4" />
                Antibody (H+L)
              </button>
              <button
                type="button"
                onClick={() => updateParam('designMode', 'nanobody')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all ${
                  params.designMode === 'nanobody'
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                    : 'border-border hover:border-primary/30'
                }`}
              >
                <CircleDot className="w-4 h-4" />
                Nanobody (H only)
              </button>
            </div>
          </div>

          {/* Pipeline Visualization - Enhanced with step numbers, progress bar, glow, completion */}
          <div className="p-6 bg-muted/30 rounded-lg">
            <div className="flex items-start justify-between relative">
              {/* Background progress line */}
              <div className="absolute top-5 left-[calc(16.67%)] right-[calc(16.67%)] h-0.5 bg-border z-0" />
              {/* Active progress line */}
              <div
                className="absolute top-5 left-[calc(16.67%)] h-0.5 bg-primary z-0 transition-all duration-500 ease-in-out"
                style={{ width: `${progressPercent}%`, maxWidth: 'calc(66.67%)' }}
              />

              {pipelineSteps.map((step, idx) => {
                const isActive = activeStep === step.id
                const isCompleted = stepCompleted[step.id]
                const StepIcon = step.icon
                return (
                  <button
                    key={step.id}
                    onClick={() => handleStepChange(step.id)}
                    className="flex flex-col items-center gap-2 z-10 cursor-pointer group flex-1"
                  >
                    {/* Step circle with number + icon badge */}
                    <div className="relative">
                      <div
                        className={`rounded-full flex items-center justify-center transition-all duration-300 ${
                          isActive
                            ? 'w-12 h-12 bg-primary text-primary-foreground shadow-lg shadow-primary/25 ring-4 ring-primary/10 scale-110'
                            : isCompleted
                              ? 'w-10 h-10 bg-emerald-500 text-white shadow-md'
                              : 'w-10 h-10 bg-muted text-muted-foreground group-hover:bg-muted/80 group-hover:scale-105'
                        }`}
                      >
                        {isCompleted && !isActive ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <span className={`font-bold ${isActive ? 'text-base' : 'text-sm'}`}>
                            {step.stepNumber}
                          </span>
                        )}
                      </div>
                      {/* Small icon badge */}
                      <div
                        className={`absolute -bottom-1 -right-1 rounded-full flex items-center justify-center bg-background border-2 transition-colors ${
                          isActive ? 'border-primary w-5 h-5' : 'border-border w-4 h-4'
                        }`}
                      >
                        <StepIcon className={isActive ? 'w-3 h-3 text-primary' : 'w-2.5 h-2.5 text-muted-foreground'} />
                      </div>
                    </div>
                    <span className={`text-sm font-medium transition-colors ${
                      isActive ? 'text-primary' : isCompleted ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'
                    }`}>
                      {step.label}
                    </span>
                    <span className="text-[11px] text-muted-foreground leading-tight text-center">
                      {step.tool}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Pipeline Control */}
          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <Switch
                id="fullPipeline"
                checked={params.runFullPipeline}
                onCheckedChange={(v) => updateParam('runFullPipeline', v)}
              />
              <Label htmlFor="fullPipeline">Run Full Pipeline</Label>
            </div>
            {!params.runFullPipeline && (
              <div className="flex items-center gap-2">
                <Label className="text-sm">Stop after:</Label>
                <Select
                  value={params.stopAfterStep}
                  onValueChange={(v) => updateParam('stopAfterStep', v as RFantibodyStep)}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="backbone">Step 1: Backbone</SelectItem>
                    <SelectItem value="sequence">Step 2: Sequence</SelectItem>
                    <SelectItem value="validation">Step 3: Validation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Step Details - with fade transition via key-based remount */}
      <div key={stepTransitionKey} className="animate-in fade-in duration-300">
        {activeStep === 'backbone' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Dna className="w-4 h-4" />
                Step 1: Backbone Design (RFdiffusion)
              </CardTitle>
              <CardDescription>
                Generates antibody/nanobody backbone structures docked to the target antigen. Only CDR loops are designed; framework regions remain fixed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FileUpload
                  tool="rfantibody"
                  slot="target"
                  label="Target PDB (Antigen)"
                  description="Upload the target antigen structure"
                />
                {params.designMode === 'antibody' && (
                  <FileUpload
                    tool="rfantibody"
                    slot="framework"
                    label="Framework PDB (Antibody)"
                    description="Upload HLT-formatted framework scaffold"
                  />
                )}
                {params.designMode === 'nanobody' && (
                  <FileUpload
                    tool="rfantibody"
                    slot="framework"
                    label="Framework PDB (Nanobody)"
                    description="Upload H-formatted nanobody framework scaffold"
                  />
                )}
              </div>

              <div className="space-y-2">
                <Label>Hotspot Residues on Target</Label>
                <Input
                  value={params.hotspots}
                  onChange={(e) => updateParam('hotspots', e.target.value)}
                  placeholder="T305,T456 or B146,B170,B177"
                />
                <p className="text-xs text-muted-foreground">
                  Target residues defining the epitope. 3-6 hydrophobic residues recommended.
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium">CDR Loop Design Configuration</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Specify allowed length ranges for each CDR loop. Single value = fixed length, range = uniform sampling.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(Object.keys(cdrLoopDescriptions) as Array<keyof CDRLoopConfig>)
                    .filter((loop) => params.designMode === 'antibody' || loop.startsWith('H'))
                    .map((loop) => (
                    <div key={loop} className="space-y-1">
                      <Label htmlFor={`cdr-${loop}`} className="text-xs font-medium">
                        {loop} - {cdrLoopDescriptions[loop].split(' ')[1]}
                      </Label>
                      <Input
                        id={`cdr-${loop}`}
                        value={params.designLoops[loop]}
                        onChange={(e) => updateCDRLoop(loop, e.target.value)}
                        placeholder="e.g. 5-13"
                        className="text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="numDesignsRfAb">Number of Designs</Label>
                  <Input
                    id="numDesignsRfAb"
                    type="number"
                    min={1}
                    max={10000}
                    value={params.numDesigns}
                    onChange={(e) => updateParam('numDesigns', parseInt(e.target.value) || 20)}
                  />
                </div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch
                    id="deterministicRfAb"
                    checked={params.deterministic}
                    onCheckedChange={(v) => updateParam('deterministic', v)}
                  />
                  <Label htmlFor="deterministicRfAb">Deterministic</Label>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {activeStep === 'sequence' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FlaskConical className="w-4 h-4" />
                Step 2: Sequence Design (ProteinMPNN)
              </CardTitle>
              <CardDescription>
                Assigns amino acid sequences to the CDR loops on the designed backbones using ProteinMPNN.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="designLoopsMpnn">CDR Loops to Design</Label>
                <Input
                  id="designLoopsMpnn"
                  value={params.designLoopsMpnn}
                  onChange={(e) => updateParam('designLoopsMpnn', e.target.value)}
                  placeholder="H1,H2,H3,L1,L2,L3"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="seqsPerStruct">Sequences per Structure</Label>
                  <Input
                    id="seqsPerStruct"
                    type="number"
                    min={1}
                    max={100}
                    value={params.seqsPerStruct}
                    onChange={(e) => updateParam('seqsPerStruct', parseInt(e.target.value) || 5)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Temperature: {params.temperature.toFixed(2)}</Label>
                  <Slider
                    value={[params.temperature]}
                    onValueChange={([v]) => updateParam('temperature', v)}
                    min={0.01}
                    max={0.5}
                    step={0.01}
                  />
                  <p className="text-xs text-muted-foreground">
                    0.1 = conservative, 0.2 = more diverse
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="deterministicMpnn"
                  checked={params.deterministicMpnn}
                  onCheckedChange={(v) => updateParam('deterministicMpnn', v)}
                />
                <Label htmlFor="deterministicMpnn">Deterministic</Label>
              </div>
            </CardContent>
          </Card>
        )}

        {activeStep === 'validation' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                Step 3: Structure Prediction (RoseTTAFold2)
              </CardTitle>
              <CardDescription>
                Predicts the structure of designed sequences in silico and provides confidence scores for filtering.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="numRecycles">Recycling Iterations</Label>
                  <Input
                    id="numRecycles"
                    type="number"
                    min={1}
                    max={30}
                    value={params.numRecycles}
                    onChange={(e) => updateParam('numRecycles', parseInt(e.target.value) || 10)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seedRf2">Random Seed</Label>
                  <Input
                    id="seedRf2"
                    type="number"
                    min={0}
                    value={params.seed}
                    onChange={(e) => updateParam('seed', parseInt(e.target.value) || 0)}
                  />
                  <p className="text-xs text-muted-foreground">0 = random</p>
                </div>
                <div className="space-y-2">
                  <Label>Hotspot Show Proportion: {params.hotspotShowProp.toFixed(1)}</Label>
                  <Slider
                    value={[params.hotspotShowProp]}
                    onValueChange={([v]) => updateParam('hotspotShowProp', v)}
                    min={0}
                    max={1}
                    step={0.1}
                  />
                  <p className="text-xs text-muted-foreground">
                    Proportion of hotspot residues shown to model
                  </p>
                </div>
              </div>

              <div className="p-3 bg-muted/30 rounded-lg">
                <p className="text-sm font-medium mb-2">Recommended Filtering Criteria</p>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="text-xs">RF2 pAE &lt; 10</Badge>
                  <Badge variant="outline" className="text-xs">RMSD &lt; 2Å</Badge>
                  <Badge variant="outline" className="text-xs">Rosetta ddG &lt; -20</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <Button
          onClick={submit}
          disabled={isSubmitting}
          className="flex items-center gap-2"
        >
          <Play className="w-4 h-4" />
          {isSubmitting ? 'Submitting...' : 'Run RFantibody Pipeline'}
        </Button>
        <Button variant="outline" onClick={handleReset} className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4" />
          Reset Parameters
        </Button>
      </div>

      {/* Command Preview */}
      <CommandPreview
        title="Pipeline Commands Preview"
        commands={[
          {
            comment: 'Step 1: Backbone Design',
            command: `rfdiffusion \\
  --target ${params.targetPdb || '<target.pdb>'} \\
  --framework ${params.frameworkPdb || '<framework.pdb>'} \\
  --num-designs ${params.numDesigns} \\
  --design-loops "H1:${params.designLoops.H1},H2:${params.designLoops.H2},H3:${params.designLoops.H3},L1:${params.designLoops.L1},L2:${params.designLoops.L2},L3:${params.designLoops.L3}"${params.hotspots ? ` \\\n  --hotspots "${params.hotspots}"` : ''}`,
          },
          {
            comment: 'Step 2: Sequence Design',
            command: `proteinmpnn \\
  --input-dir <backbone_output>/ \\
  --loops ${params.designLoopsMpnn} \\
  --seqs-per-struct ${params.seqsPerStruct} \\
  --temperature ${params.temperature}`,
          },
          {
            comment: 'Step 3: Structure Prediction',
            command: `rf2 \\
  --input-dir <sequence_output>/ \\
  --num-recycles ${params.numRecycles}${params.seed ? ` \\\n  --seed ${params.seed}` : ''} \\
  --hotspot-show-prop ${params.hotspotShowProp}`,
          },
        ]}
      />
    </div>
  )
}
