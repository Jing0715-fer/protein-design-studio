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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { FileUpload } from './file-upload'
import { OnboardingEmptyState } from './onboarding-empty-state'
import { CommandPreview } from './command-preview'
import { ProteinMPNNPipeline } from './pipeline-flow-diagram'
import { useAppStore } from '@/lib/store'
import { useJobSubmit, validateNumberRange, validateSamplingTemp } from '@/hooks/use-job-submit'
import { useConnections } from '@/hooks/use-connections'
import { ConnectionStatusBadge } from '@/components/connection-status-badge'
import {
  FlaskConical,
  Play,
  RotateCcw,
  Settings2,
  FileText,
  Target,
  Link2,
  Shield,
  BarChart3,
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

export type ProteinMPNNMode =
  | 'sequence_design'
  | 'score_only'
  | 'conditional_probs'
  | 'unconditional_probs'

interface ProteinMPNNParams {
  mode: ProteinMPNNMode
  // Input
  pdbPath: string
  pdbPathChains: string
  // Model
  modelName: string
  caOnly: boolean
  useSolubleModel: boolean
  // Generation
  numSeqPerTarget: number
  samplingTemp: string
  backboneNoise: number
  batchSize: number
  // Chain control
  fixedChains: string
  designedChains: string
  fixedPositions: string
  tiedPositions: string
  // AA constraints
  omitAAs: string
  biasAAs: string
  biasByRes: string
  // PSSM
  pssmJsonl: string
  pssmMulti: number
  pssmBiasFlag: boolean
  // Score mode
  pathToFasta: string
  // Output
  saveScore: boolean
  saveProbs: boolean
  // Advanced
  seed: number
  suppressPrint: boolean
}

const defaultParams: ProteinMPNNParams = {
  mode: 'sequence_design',
  pdbPath: '',
  pdbPathChains: 'A',
  modelName: 'v_48_020',
  caOnly: false,
  useSolubleModel: false,
  numSeqPerTarget: 8,
  samplingTemp: '0.1',
  backboneNoise: 0.0,
  batchSize: 1,
  fixedChains: '',
  designedChains: '',
  fixedPositions: '',
  tiedPositions: '',
  omitAAs: 'X',
  biasAAs: '',
  biasByRes: '',
  pssmJsonl: '',
  pssmMulti: 0.0,
  pssmBiasFlag: false,
  pathToFasta: '',
  saveScore: false,
  saveProbs: false,
  seed: 0,
  suppressPrint: false,
}

const modeInfo: Record<ProteinMPNNMode, { label: string; icon: React.ReactNode; desc: string; color: string }> = {
  sequence_design: {
    label: 'Sequence Design',
    icon: <FlaskConical className="w-4 h-4" />,
    desc: 'Generate novel sequences for the given backbone',
    color: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  },
  score_only: {
    label: 'Score Only',
    icon: <BarChart3 className="w-4 h-4" />,
    desc: 'Score existing backbone-sequence pairs',
    color: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  },
  conditional_probs: {
    label: 'Conditional Probabilities',
    icon: <Target className="w-4 h-4" />,
    desc: 'Output p(s_i | rest of sequence + backbone)',
    color: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  },
  unconditional_probs: {
    label: 'Unconditional Probabilities',
    icon: <Shield className="w-4 h-4" />,
    desc: 'Output p(s_i | backbone) in a single forward pass (PSSM-like)',
    color: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  },
}

export function ProteinMPNNPanel() {
  const { uploadedFiles, isSubmitting, pipelineLink, setPipelineLink, jobs } = useAppStore()
  const { getConnectionStatus } = useConnections()
  const activeConnection = getConnectionStatus('proteinmpnn')
  const [params, setParams] = useState<ProteinMPNNParams>(defaultParams)
  const [detectedModels, setDetectedModels] = useState<DetectedModel[]>([])
  const [modelsLoading, setModelsLoading] = useState(false)

  // Check if onboarding should be shown (no files uploaded and no jobs for this tool)
  const hasFiles = uploadedFiles.proteinmpnn.length > 0
  const hasJobs = jobs.some((j) => j.type === 'proteinmpnn')
  const showOnboarding = !hasFiles && !hasJobs

  // Fetch detected models from the API
  const fetchModels = async () => {
    setModelsLoading(true)
    try {
      const res = await fetch('/api/models?type=proteinmpnn')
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

  // Handle pipeline link from previous tool
  React.useEffect(() => {
    if (pipelineLink && pipelineLink.sourceType === 'rfdiffusion') {
      // Auto-populate from RFdiffusion output
      setParams((prev) => ({
        ...prev,
        pdbPath: `pipeline:${pipelineLink.sourceJobId}`,
        // Auto-set chains based on common RFdiffusion output
        pdbPathChains: prev.pdbPathChains || 'A',
      }))
    }
  }, [pipelineLink])

  // Clear pipeline pdbPath when link is removed
  React.useEffect(() => {
    if (!pipelineLink && params.pdbPath.startsWith('pipeline:')) {
      setParams((prev) => ({ ...prev, pdbPath: '' }))
    }
  }, [pipelineLink, params.pdbPath])

  const updateParam = <K extends keyof ProteinMPNNParams>(
    key: K,
    value: ProteinMPNNParams[K]
  ) => {
    setParams((prev) => ({ ...prev, [key]: value }))
  }

  const { submit } = useJobSubmit({
    tool: 'proteinmpnn',
    getParams: () => {
      const files = uploadedFiles.proteinmpnn
      const inputFile = files.find((f) => f.slot === 'input') || files[0]
      return {
        ...params,
        pdbPathName: inputFile?.name || null,
        pipelineSourceJobId: pipelineLink?.sourceJobId || null,
      }
    },
    getFiles: () => uploadedFiles.proteinmpnn.map((f) => ({ name: f.name, content: f.content, fileType: f.slot || 'pdb_input' })),
    jobName: `ProteinMPNN - ${modeInfo[params.mode].label}`,
    validate: () => {
      // Validate numSeqPerTarget
      const numErr = validateNumberRange(params.numSeqPerTarget, 1, 1000, 'Sequences per Target')
      if (numErr) return numErr
      // Validate batchSize
      const batchErr = validateNumberRange(params.batchSize, 1, 64, 'Batch Size')
      if (batchErr) return batchErr
      // Validate sampling temperature
      const tempErr = validateSamplingTemp(params.samplingTemp)
      if (tempErr) return tempErr
      // For score_only mode, pathToFasta is needed
      if (params.mode === 'score_only' && !params.pathToFasta.trim()) {
        return 'FASTA sequence is required for score-only mode'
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
      <ProteinMPNNPipeline />

      {/* First-time user onboarding */}
      {showOnboarding && (
        <OnboardingEmptyState
          tool="proteinmpnn"
          title="Welcome to ProteinMPNN"
          description="Upload a backbone structure PDB to design sequences"
          steps={[
            {
              text: 'Upload a PDB file containing the backbone structure you want to design sequences for',
              icon: <Upload className="w-4 h-4 text-amber-500" />,
            },
            {
              text: 'Select which chains to design and which to keep fixed as context',
              icon: <Target className="w-4 h-4 text-muted-foreground" />,
            },
            {
              text: 'Configure generation settings and click "Run ProteinMPNN" to generate sequences',
              icon: <Play className="w-4 h-4 text-muted-foreground" />,
            },
          ]}
          demoKeys={['proteinmpnn_monomer', 'proteinmpnn_complex']}
        />
      )}

      {/* Mode Selection */}
      <Card className="section-accent-teal">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FlaskConical className="w-5 h-5 text-primary" />
            ProteinMPNN
            <ConnectionStatusBadge toolType="proteinmpnn" />
          </CardTitle>
          <CardDescription className="flex items-center gap-2">
            <span>Deep learning-based protein sequence design. Given a protein backbone structure, generates amino acid sequences likely to fold into that backbone.</span>
            {activeConnection && (
              <span className="text-[10px] text-muted-foreground/60 whitespace-nowrap">
                via {activeConnection.name}
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Label className="text-sm font-medium mb-3 block">Design Mode</Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(Object.entries(modeInfo) as [ProteinMPNNMode, typeof modeInfo[ProteinMPNNMode]][]).map(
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

      {/* Input Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Input Configuration
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <FileUpload
            tool="proteinmpnn"
            slot="input"
            label="PDB Structure File"
            description="Upload the backbone structure for sequence design"
          />

          <div className="space-y-2">
            <Label htmlFor="pdbPathChains">Chains to Design</Label>
            <Input
              id="pdbPathChains"
              value={params.pdbPathChains}
              onChange={(e) => updateParam('pdbPathChains', e.target.value)}
              placeholder="A B (space-separated chain IDs)"
            />
            <p className="text-xs text-muted-foreground">
              Space-separated chain IDs to design. Other chains will be used as context.
            </p>
          </div>

          {params.mode === 'score_only' && (
            <div className="space-y-2">
              <Label htmlFor="pathToFasta">FASTA Sequence (for scoring)</Label>
              <Input
                id="pathToFasta"
                value={params.pathToFasta}
                onChange={(e) => updateParam('pathToFasta', e.target.value)}
                placeholder="GGGGGG/PPPPS/WWW (chains sorted alphabetically, / separated)"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sequence Generation Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Settings2 className="w-4 h-4" />
            Generation Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="modelName">Model Checkpoint</Label>
              {modelsLoading && detectedModels.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Scanning for model checkpoints...
                </div>
              ) : detectedModels.length > 0 ? (
                <Select value={params.modelName} onValueChange={(v) => updateParam('modelName', v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {detectedModels.map((model) => (
                      <SelectItem key={model.filename} value={model.filename.replace('.pt', '')}>
                        <span className="flex items-center gap-2">
                          <HardDrive className="w-3 h-3 shrink-0" />
                          <span className="truncate">{model.name}</span>
                          <span className="text-muted-foreground text-[10px] shrink-0">
                            ({model.size} MB)
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                    <SelectItem value="v_48_002">v_48_002 (noise=0.02Å - precise)</SelectItem>
                    <SelectItem value="v_48_010">v_48_010 (noise=0.10Å)</SelectItem>
                    <SelectItem value="v_48_020">v_48_020 (noise=0.20Å - default)</SelectItem>
                    <SelectItem value="v_48_030">v_48_030 (noise=0.30Å - robust)</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <>
                  <Select value={params.modelName} onValueChange={(v) => updateParam('modelName', v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="v_48_002">v_48_002 (noise=0.02Å - precise)</SelectItem>
                      <SelectItem value="v_48_010">v_48_010 (noise=0.10Å)</SelectItem>
                      <SelectItem value="v_48_020">v_48_020 (noise=0.20Å - default)</SelectItem>
                      <SelectItem value="v_48_030">v_48_030 (noise=0.30Å - robust)</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-2 p-2 rounded-md bg-amber-500/5 border border-amber-500/10 text-[10px] text-amber-600">
                    <FolderOpen className="w-3 h-3 shrink-0" />
                    <span>No model files in models/proteinmpnn/models/. Using built-in names.</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 text-[10px] px-1 ml-auto"
                      onClick={fetchModels}
                      disabled={modelsLoading}
                    >
                      <RefreshCw className={`w-3 h-3 ${modelsLoading ? 'animate-spin' : ''}`} />
                    </Button>
                  </div>
                </>
              )}
              <p className="text-xs text-muted-foreground">
                Higher noise = more robust to imprecise backbones
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="numSeqPerTarget">Sequences per Target</Label>
              <Input
                id="numSeqPerTarget"
                type="number"
                min={1}
                max={1000}
                value={params.numSeqPerTarget}
                onChange={(e) => updateParam('numSeqPerTarget', parseInt(e.target.value) || 8)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="samplingTemp">Sampling Temperature(s)</Label>
              <Input
                id="samplingTemp"
                value={params.samplingTemp}
                onChange={(e) => updateParam('samplingTemp', e.target.value)}
                placeholder="0.1 or 0.1 0.2 0.3"
              />
              <p className="text-xs text-muted-foreground">
                Space-separated. 0.1=conservative, 0.3=diverse
              </p>
            </div>
            <div className="space-y-2">
              <Label>Backbone Noise: {params.backboneNoise.toFixed(2)}Å</Label>
              <Slider
                value={[params.backboneNoise]}
                onValueChange={([v]) => updateParam('backboneNoise', v)}
                min={0}
                max={0.1}
                step={0.005}
              />
              <p className="text-xs text-muted-foreground">
                Helps with imprecise backbones (e.g. AF2 predictions)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center gap-2">
              <Switch
                id="caOnly"
                checked={params.caOnly}
                onCheckedChange={(v) => updateParam('caOnly', v)}
              />
              <Label htmlFor="caOnly">CA-only Mode</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="useSolubleModel"
                checked={params.useSolubleModel}
                onCheckedChange={(v) => updateParam('useSolubleModel', v)}
              />
              <Label htmlFor="useSolubleModel">Soluble Model</Label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="batchSize">Batch Size</Label>
              <Input
                id="batchSize"
                type="number"
                min={1}
                max={64}
                value={params.batchSize}
                onChange={(e) => updateParam('batchSize', parseInt(e.target.value) || 1)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="seed">Random Seed</Label>
              <Input
                id="seed"
                type="number"
                min={0}
                value={params.seed}
                onChange={(e) => updateParam('seed', parseInt(e.target.value) || 0)}
              />
              <p className="text-xs text-muted-foreground">0 = random seed</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Advanced Constraints */}
      <Accordion type="multiple" defaultValue={[]} className="space-y-2">
        <AccordionItem value="chain-control">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <Link2 className="w-4 h-4" />
                Chain & Position Control
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="designedChains">Designed Chains</Label>
                  <Input
                    id="designedChains"
                    value={params.designedChains}
                    onChange={(e) => updateParam('designedChains', e.target.value)}
                    placeholder="A C"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fixedChains">Fixed Chains (context)</Label>
                  <Input
                    id="fixedChains"
                    value={params.fixedChains}
                    onChange={(e) => updateParam('fixedChains', e.target.value)}
                    placeholder="B"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fixedPositions">Fixed Positions (JSONL)</Label>
                <Textarea
                  id="fixedPositions"
                  value={params.fixedPositions}
                  onChange={(e) => updateParam('fixedPositions', e.target.value)}
                  placeholder='{"protein_name": {"A": [1,2,3], "B": [5,6]}}'
                  rows={2}
                />
                <p className="text-xs text-muted-foreground">
                  Residue positions to keep at their native amino acids
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="tiedPositions">Tied Positions (JSONL)</Label>
                <Textarea
                  id="tiedPositions"
                  value={params.tiedPositions}
                  onChange={(e) => updateParam('tiedPositions', e.target.value)}
                  placeholder='{"protein_name": [[1,2,3], [1,2,3]]}'
                  rows={2}
                />
                <p className="text-xs text-muted-foreground">
                  Enforce symmetry - tied residues are sampled identically
                </p>
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>

        <AccordionItem value="aa-constraints">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <Target className="w-4 h-4" />
                Amino Acid Constraints
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="omitAAs">Omit Amino Acids</Label>
                <Input
                  id="omitAAs"
                  value={params.omitAAs}
                  onChange={(e) => updateParam('omitAAs', e.target.value)}
                  placeholder="AC (omits Ala and Cys)"
                />
                <p className="text-xs text-muted-foreground">
                  Single-letter codes of AAs to globally prevent
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="biasAAs">AA Composition Bias (JSONL)</Label>
                <Textarea
                  id="biasAAs"
                  value={params.biasAAs}
                  onChange={(e) => updateParam('biasAAs', e.target.value)}
                  placeholder='{"A": -1.1, "F": 0.7}'
                  rows={2}
                />
                <p className="text-xs text-muted-foreground">
                  Negative = less likely, Positive = more likely
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="biasByRes">Per-Position AA Bias (JSONL)</Label>
                <Textarea
                  id="biasByRes"
                  value={params.biasByRes}
                  onChange={(e) => updateParam('biasByRes', e.target.value)}
                  placeholder='Position-specific amino acid bias dictionary'
                  rows={2}
                />
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>

        <AccordionItem value="pssm">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <BarChart3 className="w-4 h-4" />
                PSSM Integration
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pssmJsonl">PSSM JSONL Path</Label>
                <Input
                  id="pssmJsonl"
                  value={params.pssmJsonl}
                  onChange={(e) => updateParam('pssmJsonl', e.target.value)}
                  placeholder="Path to PSSM data JSONL"
                />
              </div>

              <div className="space-y-2">
                <Label>PSSM Interpolation Weight: {params.pssmMulti.toFixed(2)}</Label>
                <Slider
                  value={[params.pssmMulti]}
                  onValueChange={([v]) => updateParam('pssmMulti', v)}
                  min={0}
                  max={1}
                  step={0.05}
                />
                <p className="text-xs text-muted-foreground">
                  0.0 = pure MPNN, 1.0 = pure PSSM
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  id="pssmBiasFlag"
                  checked={params.pssmBiasFlag}
                  onCheckedChange={(v) => updateParam('pssmBiasFlag', v)}
                />
                <Label htmlFor="pssmBiasFlag">Enable PSSM Bias Mode</Label>
              </div>
            </AccordionContent>
          </Card>
        </AccordionItem>

        <AccordionItem value="output-opts">
          <Card>
            <AccordionTrigger className="px-6 py-4 hover:no-underline">
              <span className="flex items-center gap-2 font-medium">
                <FileText className="w-4 h-4" />
                Output Options
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-6 pb-4 space-y-4">
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Switch
                    id="saveScore"
                    checked={params.saveScore}
                    onCheckedChange={(v) => updateParam('saveScore', v)}
                  />
                  <Label htmlFor="saveScore">Save Scores</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="saveProbs"
                    checked={params.saveProbs}
                    onCheckedChange={(v) => updateParam('saveProbs', v)}
                  />
                  <Label htmlFor="saveProbs">Save Probabilities</Label>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="suppressPrint"
                  checked={params.suppressPrint}
                  onCheckedChange={(v) => updateParam('suppressPrint', v)}
                />
                <Label htmlFor="suppressPrint">Suppress Console Output</Label>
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
          {isSubmitting ? 'Submitting...' : 'Run ProteinMPNN'}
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
            comment: 'ProteinMPNN sequence design',
            command: generateCommand(params),
          },
        ]}
      />
    </div>
  )
}

function generateCommand(params: ProteinMPNNParams): string {
  const parts = ['python protein_mpnn_run.py']

  if (params.pdbPath) {
    parts.push(`--pdb_path ${params.pdbPath}`)
    parts.push(`--pdb_path_chains "${params.pdbPathChains}"`)
  } else {
    parts.push('--jsonl_path <parsed>.jsonl')
  }

  parts.push('--out_folder <output_dir>')
  parts.push(`--num_seq_per_target ${params.numSeqPerTarget}`)
  parts.push(`--sampling_temp "${params.samplingTemp}"`)
  parts.push(`--model_name ${params.modelName}`)

  if (params.backboneNoise > 0) parts.push(`--backbone_noise ${params.backboneNoise}`)
  if (params.caOnly) parts.push('--ca_only')
  if (params.useSolubleModel) parts.push('--use_soluble_model')
  if (params.batchSize > 1) parts.push(`--batch_size ${params.batchSize}`)
  if (params.seed > 0) parts.push(`--seed ${params.seed}`)

  if (params.mode === 'score_only') {
    parts.push('--score_only 1')
    if (params.pathToFasta) parts.push(`--path_to_fasta "${params.pathToFasta}"`)
  }
  if (params.mode === 'conditional_probs') parts.push('--conditional_probs_only 1')
  if (params.mode === 'unconditional_probs') parts.push('--unconditional_probs_only 1')

  if (params.fixedChains) parts.push(`--chain_id_jsonl <chains.jsonl>`)
  if (params.fixedPositions) parts.push(`--fixed_positions_jsonl <fixed.jsonl>`)
  if (params.tiedPositions) parts.push(`--tied_positions_jsonl <tied.jsonl>`)
  if (params.omitAAs !== 'X') parts.push(`--omit_AAs "${params.omitAAs}"`)
  if (params.biasAAs) parts.push(`--bias_AA_jsonl <bias.jsonl>`)
  if (params.saveScore) parts.push('--save_score 1')
  if (params.saveProbs) parts.push('--save_probs 1')

  return parts.join(' \\\n  ')
}
