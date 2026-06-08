'use client'

import React, { useState, useCallback, useEffect } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { RFDiffusionPanel } from '@/components/rfdiffusion-panel'
import { RFantibodyPanel } from '@/components/rfantibody-panel'
import { ProteinMPNNPanel } from '@/components/proteinmpnn-panel'
import { ProteinViewer } from '@/components/protein-viewer'
import { JobHistory } from '@/components/job-history'
import { ThemeToggle } from '@/components/theme-toggle'
import { SortableTable } from '@/components/sortable-table'
import { ErrorBoundary } from '@/components/error-boundary'
import { Progress } from '@/components/ui/progress'
import { MultiSequenceDisplay, CDRSequenceDisplay, SequenceDisplay } from '@/components/sequence-display'
import { useSSEProgress } from '@/hooks/use-sse-progress'
import { useKeyboardShortcuts, getShortcutList } from '@/hooks/use-keyboard-shortcuts'
import { useAppStore, type ToolType, type ToolResult, type RFDiffusionResult, type RFantibodyResult, type ProteinMPNNResult } from '@/lib/store'
import { toast } from 'sonner'
import {
  Dna,
  Syringe,
  FlaskConical,
  RotateCw,
  History,
  Beaker,
  ArrowRight,
  Download,
  Copy,
  X,
  FileDown,
  Info,
  Sparkles,
  ChevronDown,
  ChevronUp,
  PanelRightOpen,
  PanelRightClose,
  Eye,
  Activity,
  CheckCircle2,
  Layers,
  MousePointerClick,
  Keyboard,
  Circle,
  Hash,
  Cpu,
  FileJson,
  FileSpreadsheet,
  FileText,
  ClipboardList,
  GitCompareArrows,
  Settings2,
} from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel } from '@/components/ui/dropdown-menu'
import { JobComparison } from '@/components/job-comparison'
import { SoftwareConnectionPanel } from '@/components/software-connection-panel'
import { ConnectionSummaryBadge } from '@/components/connection-status-badge'

const tabConfig: Record<ToolType, { label: string; icon: React.ReactNode; description: string }> = {
  rfdiffusion: {
    label: 'RFdiffusion',
    icon: <Dna className="w-4 h-4" />,
    description: 'De novo protein backbone generation using diffusion models',
  },
  rfantibody: {
    label: 'RFantibody',
    icon: <Syringe className="w-4 h-4" />,
    description: 'Antibody/nanobody design pipeline',
  },
  proteinmpnn: {
    label: 'ProteinMPNN',
    icon: <FlaskConical className="w-4 h-4" />,
    description: 'Protein sequence design from backbone structures',
  },
}

function isRFDiffusionResult(result: ToolResult): result is RFDiffusionResult {
  return result.tool === 'rfdiffusion'
}

function isRFantibodyResult(result: ToolResult): result is RFantibodyResult {
  return result.tool === 'rfantibody'
}

function isProteinMPNNResult(result: ToolResult): result is ProteinMPNNResult {
  return result.tool === 'proteinmpnn'
}

export default function HomePage() {
  const { activeTab, setActiveTab, selectedJobId, setSelectedJobId, jobs, setJobs, updateJob, sendToTool, pipelineLink, setPipelineLink } = useAppStore()
  const [showJobPanel, setShowJobPanel] = useState(true)
  const [viewerStyle, setViewerStyle] = useState<string>('cartoon')
  const [viewerColor, setViewerColor] = useState<string>('chain')
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false)
  // Bug Fix 1: Track which specific job the viewer was collapsed for.
  // When a different job is selected, the viewer automatically expands
  // because collapsedForJobId won't match the new selectedJobId.
  const [collapsedForJobId, setCollapsedForJobId] = useState<string | null>(null)
  const [compareOpen, setCompareOpen] = useState(false)
  const [connectionsSheetOpen, setConnectionsSheetOpen] = useState(false)

  // Viewer is expanded when a job is selected and not collapsed for this specific job
  const viewerExpanded = !!selectedJobId && collapsedForJobId !== selectedJobId

  // Listen for job-selected events from JobHistory to close mobile sheet
  useEffect(() => {
    const handler = () => setMobileSheetOpen(false)
    window.addEventListener('job-selected', handler)
    return () => window.removeEventListener('job-selected', handler)
  }, [])

  // Fetch full job details (including result) when a completed job is selected but result not loaded
  useEffect(() => {
    if (!selectedJobId) return
    const job = jobs.find((j) => j.id === selectedJobId)
    if (job && !job.result && job.status === 'completed') {
      fetch(`/api/jobs/${selectedJobId}`)
        .then((res) => res.ok ? res.json() : null)
        .then((fullJob) => {
          if (fullJob?.result) {
            updateJob(selectedJobId, { result: fullJob.result })
          }
        })
        .catch(() => { /* silently fail */ })
    }
  }, [selectedJobId, jobs, updateJob])

  // SSE progress tracking
  useSSEProgress()

  const selectedJob = jobs.find((j) => j.id === selectedJobId)
  const selectedResult = selectedJob?.result as ToolResult | null | undefined

  // Compute job statistics
  const activeJobCount = jobs.filter((j) => j.status === 'running' || j.status === 'pending').length
  const completedJobCount = jobs.filter((j) => j.status === 'completed').length
  const failedJobCount = jobs.filter((j) => j.status === 'failed').length

  // Compute aggregate stats for footer
  const totalDesigns = jobs.reduce((sum, j) => {
    const r = j.result as ToolResult | null | undefined
    if (!r) return sum
    if (r.tool === 'rfdiffusion') return sum + (r.designs?.length || 0)
    if (r.tool === 'rfantibody') return sum + (r.topDesigns?.length || 0)
    return sum
  }, 0)
  const totalSequences = jobs.reduce((sum, j) => {
    const r = j.result as ToolResult | null | undefined
    if (r && r.tool === 'proteinmpnn') return sum + (r.sequences?.length || 0)
    return sum
  }, 0)

  // Determine system status for the footer dot
  const systemStatus: 'ok' | 'processing' | 'error' = activeJobCount > 0
    ? 'processing'
    : failedJobCount > 0
      ? 'error'
      : 'ok'

  // Get the current model checkpoint from the selected job's result
  const currentCheckpoint = selectedResult?.summary
    ? (selectedResult.summary as Record<string, unknown>).checkpointUsed ||
      (selectedResult.summary as Record<string, unknown>).modelUsed || null
    : null

  const handleRefresh = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs')
      if (res.ok) {
        const data = await res.json()
        setJobs(data)
        toast.success('Refreshed', { description: 'Job list updated' })
      }
    } catch {
      toast.error('Refresh failed', { description: 'Could not fetch jobs' })
    }
  }, [setJobs])

  const handleCopySequence = useCallback((seq: string) => {
    navigator.clipboard.writeText(seq)
    toast.success('Copied to clipboard')
  }, [])

  const handleDownloadFASTA = useCallback((sequences: Array<{ sequence: string; id: number }>, name: string) => {
    const fasta = sequences.map((s) => `>design_${s.id}\n${s.sequence}`).join('\n\n')
    const blob = new Blob([fasta], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.fasta`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('FASTA downloaded')
  }, [])

  const handleDownloadPDB = useCallback((pdbContent: string, name: string) => {
    const blob = new Blob([pdbContent], { type: 'chemical/x-pdb' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.pdb`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('PDB downloaded')
  }, [])

  const handleDeselectJob = useCallback(() => {
    setSelectedJobId(null)
    setCollapsedForJobId(null)
  }, [setSelectedJobId])

  // Export helpers
  const handleExportJSON = useCallback((result: ToolResult, name: string) => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}_result.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('JSON exported')
  }, [])

  const handleExportCSV = useCallback((result: ProteinMPNNResult, name: string) => {
    const headers = ['id', 'score', 'globalScore', 'seqRecovery', 'temperature', 'sequence']
    const rows = result.sequences.map((s) =>
      [s.id, s.score, s.globalScore, s.seqRecovery, s.temperature, s.sequence].join(',')
    )
    const csv = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}_sequences.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('CSV exported')
  }, [])

  const handleExportParameters = useCallback((params: Record<string, unknown>, name: string) => {
    const blob = new Blob([JSON.stringify(params, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}_parameters.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Parameters exported')
  }, [])

  const handleExportSummary = useCallback((result: ToolResult, name: string) => {
    const lines: string[] = []
    lines.push(`ProteinDesign Studio - Result Summary`)
    lines.push(`${'='.repeat(40)}`)
    lines.push(``)
    lines.push(`Tool: ${result.tool}`)
    if ('mode' in result && result.mode) lines.push(`Mode: ${result.mode}`)
    if ('pipeline' in result && result.pipeline) lines.push(`Pipeline: ${result.pipeline}`)
    lines.push(``)
    lines.push(`Summary Metrics:`)
    lines.push(`${'-'.repeat(20)}`)
    if (result.summary) {
      Object.entries(result.summary).forEach(([key, val]) => {
        const label = key.replace(/([A-Z])/g, ' $1').trim()
        const value = typeof val === 'number' ? val.toFixed(4) : String(val)
        lines.push(`  ${label}: ${value}`)
      })
    }
    lines.push(``)
    if (result.tool === 'proteinmpnn' && 'sequences' in result) {
      const mpnnResult = result as ProteinMPNNResult
      lines.push(`Designed Sequences (${mpnnResult.sequences.length}):`)
      lines.push(`${'-'.repeat(20)}`)
      mpnnResult.sequences.forEach((s) => {
        lines.push(`  #${s.id}: score=${s.score.toFixed(3)}, globalScore=${s.globalScore.toFixed(3)}, seqRecovery=${(s.seqRecovery * 100).toFixed(1)}%, temp=${s.temperature}`)
      })
    } else if (result.tool === 'rfdiffusion' && 'designs' in result) {
      const rfdResult = result as RFDiffusionResult
      lines.push(`Generated Designs (${rfdResult.designs.length}):`)
      lines.push(`${'-'.repeat(20)}`)
      rfdResult.designs.forEach((d) => {
        lines.push(`  #${d.id}: pLDDT=${d.pLDDT.toFixed(1)}, length=${d.length}, score=${d.score.toFixed(3)}`)
      })
    } else if (result.tool === 'rfantibody' && 'topDesigns' in result) {
      const rfAbResult = result as RFantibodyResult
      lines.push(`Top Designs (${rfAbResult.topDesigns.length}):`)
      lines.push(`${'-'.repeat(20)}`)
      rfAbResult.topDesigns.forEach((d) => {
        lines.push(`  #${d.id}: pLDDT=${d.pLDDT.toFixed(1)}, pAE=${d.pAE.toFixed(1)}, RMSD=${d.RMSD.toFixed(2)}, ddG=${d.ddG.toFixed(1)}`)
      })
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}_summary.txt`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Summary exported')
  }, [])

  // Keyboard shortcuts
  useKeyboardShortcuts({
    toggleJobPanel: () => setShowJobPanel((prev) => !prev),
    deselectJob: handleDeselectJob,
    switchTab: setActiveTab,
    refreshJobs: handleRefresh,
  })

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shrink-0 z-50 header-gradient-border">
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center relative">
              <Beaker className="w-5 h-5 text-white" />
              <div className="absolute -top-1 -right-1">
                <Dna className="w-3 h-3 text-emerald-300 animate-helix-slow" />
              </div>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight gradient-text-emerald">ProteinDesign Studio</h1>
              <p className="text-[11px] text-muted-foreground leading-tight hidden sm:block">
                Integrated RFdiffusion · RFantibody · ProteinMPNN
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Pipeline Link Indicator */}
            {pipelineLink && (
              <Badge variant="secondary" className="text-xs gap-1 px-2 py-1 bg-emerald-500/10 text-emerald-600 border-emerald-500/20 animate-subtle-pulse">
                <Sparkles className="w-3 h-3" />
                <span className="hidden sm:inline">{pipelineLink.sourceJobName} → {tabConfig[activeTab].label}</span>
                <span className="sm:hidden">Pipeline</span>
                <button onClick={() => setPipelineLink(null)} className="ml-1 hover:text-destructive" title="Dismiss pipeline link">
                  <X className="w-3 h-3" />
                </button>
              </Badge>
            )}
            {/* Active jobs indicator */}
            {activeJobCount > 0 && (
              <Badge variant="default" className="text-[10px] gap-1 px-2 py-0.5 animate-pulse">
                {activeJobCount} running
              </Badge>
            )}
            {/* Connection Status Summary */}
            <ConnectionSummaryBadge />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={() => setConnectionsSheetOpen(true)} className="gap-1.5 h-8">
                  <Settings2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Connections</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Manage software connections</TooltipContent>
            </Tooltip>
            <ThemeToggle />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-1.5 h-8">
                  <RotateCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Refresh</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh job list</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant={showJobPanel ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => setShowJobPanel(!showJobPanel)}
                  className="gap-1.5 h-8"
                >
                  {showJobPanel ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">Jobs</span>
                  {jobs.length > 0 && (
                    <Badge variant="outline" className="text-[10px] px-1 py-0 ml-0.5">
                      {jobs.length}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Toggle job history panel</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        <ErrorBoundary>
          <div className="h-full flex">
            {/* Left: Main content area */}
            <div className="flex-1 min-w-0 flex flex-col">
              {/* Tool Configuration - takes remaining space */}
              <div className="flex-1 overflow-auto min-h-0">
                <div className="p-4 md:p-6">
                  <Tabs
                    value={activeTab}
                    onValueChange={(v) => setActiveTab(v as ToolType)}
                    className="space-y-4"
                  >
                    <div className="flex items-center justify-between flex-wrap gap-3">
                      <TabsList className="grid w-auto grid-cols-3 h-11 bg-muted/50 p-1 rounded-lg gap-0.5">
                        {(Object.entries(tabConfig) as [ToolType, typeof tabConfig[ToolType]][]).map(
                          ([key, config]) => (
                            <TabsTrigger
                              key={key}
                              value={key}
                              className="tab-underline flex items-center gap-1.5 px-3 sm:px-5 h-9 rounded-md text-sm data-[state=active]:bg-background data-[state=active]:shadow-sm data-[state=active]:text-emerald-700 dark:data-[state=active]:text-emerald-400 transition-all duration-250 ease-out"
                            >
                              {config.icon}
                              <span className="hidden sm:inline">{config.label}</span>
                            </TabsTrigger>
                          )
                        )}
                      </TabsList>
                      <div className="text-sm text-muted-foreground/80 hidden md:flex items-center gap-2 bg-muted/40 px-3 py-1.5 rounded-md border border-border/50">
                        {tabConfig[activeTab].icon}
                        <span>{tabConfig[activeTab].description}</span>
                      </div>
                    </div>

                    <TabsContent value="rfdiffusion" className="mt-4 tab-content-enter">
                      <RFDiffusionPanel />
                    </TabsContent>
                    <TabsContent value="rfantibody" className="mt-4 tab-content-enter">
                      <RFantibodyPanel />
                    </TabsContent>
                    <TabsContent value="proteinmpnn" className="mt-4 tab-content-enter">
                      <ProteinMPNNPanel />
                    </TabsContent>
                  </Tabs>

                  {/* Welcome / First-time user content when no jobs exist */}
                  {jobs.length === 0 && (
                    <div className="mt-6 p-6 rounded-xl border border-dashed border-muted-foreground/20 bg-gradient-to-br from-muted/30 to-muted/10">
                      <div className="flex items-start gap-4">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div className="space-y-2">
                          <h3 className="text-base font-semibold">Welcome to ProteinDesign Studio</h3>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            Get started by configuring a tool above and submitting your first job. Each tool generates protein structures that can be viewed in the Structure Viewer below.
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                            <div className="p-3 rounded-lg bg-background/60 border border-border/50 transition-all duration-200 hover:border-emerald-500/30 hover:bg-emerald-500/5">
                              <div className="flex items-center gap-2 mb-1.5">
                                <Dna className="w-4 h-4 text-emerald-600" />
                                <span className="text-sm font-medium">RFdiffusion</span>
                              </div>
                              <p className="text-xs text-muted-foreground">Generate novel protein backbones using diffusion models</p>
                            </div>
                            <div className="p-3 rounded-lg bg-background/60 border border-border/50 transition-all duration-200 hover:border-teal-500/30 hover:bg-teal-500/5">
                              <div className="flex items-center gap-2 mb-1.5">
                                <Syringe className="w-4 h-4 text-teal-600" />
                                <span className="text-sm font-medium">RFantibody</span>
                              </div>
                              <p className="text-xs text-muted-foreground">Design antibodies and nanobodies with AI</p>
                            </div>
                            <div className="p-3 rounded-lg bg-background/60 border border-border/50 transition-all duration-200 hover:border-cyan-500/30 hover:bg-cyan-500/5">
                              <div className="flex items-center gap-2 mb-1.5">
                                <FlaskConical className="w-4 h-4 text-cyan-600" />
                                <span className="text-sm font-medium">ProteinMPNN</span>
                              </div>
                              <p className="text-xs text-muted-foreground">Design sequences for protein backbones</p>
                            </div>
                          </div>
                          <p className="text-xs text-muted-foreground/70 pt-1 flex items-center gap-1.5">
                            <MousePointerClick className="w-3 h-3" />
                            Tip: You can pipeline results between tools — e.g., send RFdiffusion output to ProteinMPNN for sequence design
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Collapsible Viewer Panel - at the bottom */}
              {/* Hide the viewer bar entirely when no job is selected and viewer is not expanded */}
              {(selectedJobId || viewerExpanded) && (
              <div className={`border-t shrink-0 transition-all duration-300 ease-in-out overflow-hidden ${viewerExpanded ? 'h-[45vh]' : 'h-10'}`}>
                {/* Viewer Header Bar - enhanced visual treatment */}
                <div
                  className="viewer-header-bar flex items-center justify-between px-4 h-10 bg-gradient-to-r from-muted/50 to-muted/20 border-b border-border/30 cursor-pointer select-none hover:from-muted/60 hover:to-muted/30 transition-all duration-200"
                  onClick={() => {
                    if (viewerExpanded) {
                      setCollapsedForJobId(selectedJobId)
                    } else {
                      setCollapsedForJobId(null)
                    }
                  }}
                >
                  <div className="flex items-center gap-2">
                    {viewerExpanded ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground transition-transform duration-200" />
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <ChevronUp className="w-4 h-4 text-muted-foreground transition-transform duration-200" />
                        <Layers className="w-3.5 h-3.5 text-emerald-500/70" />
                      </div>
                    )}
                    <span className="text-sm font-medium">Structure Viewer</span>
                    {selectedJob && (
                      <>
                        <Badge variant="secondary" className="text-[10px] gap-1 bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400">
                          {selectedJob.name}
                        </Badge>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeselectJob()
                          }}
                          className="inline-flex items-center justify-center h-4 w-4 rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground transition-all duration-200"
                          title="Close / Deselect job"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    )}
                    {selectedJob && (selectedJob.status === 'running' || selectedJob.status === 'pending') && (
                      <Badge variant="outline" className="text-[10px] animate-pulse border-emerald-500/30 text-emerald-600">
                        Processing... {selectedJob.progress}%
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {viewerExpanded && (
                      <>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-muted-foreground">Style:</span>
                          <Select value={viewerStyle} onValueChange={setViewerStyle}>
                            <SelectTrigger className="h-6 text-xs w-24">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="cartoon">Cartoon</SelectItem>
                              <SelectItem value="stick">Stick</SelectItem>
                              <SelectItem value="sphere">Sphere</SelectItem>
                              <SelectItem value="line">Line</SelectItem>
                              <SelectItem value="mixed">Mixed</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-muted-foreground">Color:</span>
                          <Select value={viewerColor} onValueChange={setViewerColor}>
                            <SelectTrigger className="h-6 text-xs w-28">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="chain">Chain</SelectItem>
                              <SelectItem value="ss">Sec. Structure</SelectItem>
                              <SelectItem value="spectrum">Spectrum</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Viewer Content - only when expanded */}
                {viewerExpanded && (
                  <div className="h-[calc(45vh-2.5rem)] overflow-auto">
                    {/* 3D Viewer */}
                    <div className="px-4 py-2">
                      {selectedJob && selectedJob.status === 'completed' && selectedResult?.pdbContent ? (
                        <ProteinViewer
                          pdbData={selectedResult.pdbContent}
                          title={selectedJob.name || 'Design Result'}
                          height="280px"
                          style={viewerStyle}
                          colorScheme={viewerColor}
                        />
                      ) : selectedJob && selectedJob.status === 'failed' ? (
                        <div className="flex flex-col items-center justify-center h-[160px] border-2 border-dashed rounded-lg bg-destructive/5">
                          <X className="w-8 h-8 text-destructive/50 mb-2" />
                          <p className="text-sm text-destructive font-medium">Job Failed</p>
                          <p className="text-xs text-muted-foreground mt-1">{selectedJob.error || 'Unknown error'}</p>
                          <Button
                            variant="outline"
                            size="sm"
                            className="mt-2 h-7 text-xs"
                            onClick={handleDeselectJob}
                          >
                            Close
                          </Button>
                        </div>
                      ) : selectedJob && (selectedJob.status === 'running' || selectedJob.status === 'pending') ? (
                        <div className="flex flex-col items-center justify-center h-[160px] border-2 border-dashed rounded-lg bg-emerald-500/5">
                          <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center mb-2">
                            {tabConfig[selectedJob.type as ToolType]?.icon || <Dna className="w-5 h-5 text-emerald-500/60" />}
                          </div>
                          <p className="text-sm font-medium mb-2">
                            {selectedJob.status === 'pending' ? 'Queuing...' : 'Processing...'}
                          </p>
                          <div className="w-48">
                            <Progress value={selectedJob.progress} className="h-2" />
                          </div>
                          <p className="text-xs text-muted-foreground mt-2">{selectedJob.progress}% complete</p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-[80px] border-2 border-dashed rounded-lg bg-muted/10">
                          <Dna className="w-6 h-6 text-muted-foreground/30 mb-1" />
                          <p className="text-xs text-muted-foreground">No structure to display</p>
                        </div>
                      )}
                    </div>

                    {/* Results Detail */}
                    {selectedJob && selectedJob.status === 'completed' && selectedResult?.summary && (
                      <div className="px-4 pb-4">
                        <div className="p-4 border rounded-lg space-y-3 transition-all duration-200 results-summary-card">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-medium">Results Summary</h4>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* PDB Download */}
                              {selectedResult.pdbContent && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => handleDownloadPDB(selectedResult.pdbContent, selectedJob.name || 'design')}
                                    >
                                      <FileDown className="w-3 h-3" />
                                      PDB
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Download structure as PDB</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: Send to ProteinMPNN */}
                              {isRFDiffusionResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="default"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'proteinmpnn')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Design Sequences (MPNN)
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Use this backbone for sequence design with ProteinMPNN</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: Send to RFantibody */}
                              {isRFDiffusionResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'rfantibody')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Design Antibody
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Use this structure as target for antibody design</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: RFantibody → ProteinMPNN */}
                              {isRFantibodyResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="default"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'proteinmpnn')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Optimize Sequences (MPNN)
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Redesign CDR sequences with ProteinMPNN</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: RFantibody → RFdiffusion */}
                              {isRFantibodyResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'rfdiffusion')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Partial Diffusion
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Partially noise and re-denoise for diverse variants</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: ProteinMPNN → RFantibody */}
                              {isProteinMPNNResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'rfantibody')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Validate (RFantibody)
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Use this designed sequence for antibody validation</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Pipeline Action: ProteinMPNN → RFdiffusion */}
                              {isProteinMPNNResult(selectedResult) && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => sendToTool(selectedJob, 'rfdiffusion')}
                                    >
                                      <ArrowRight className="w-3 h-3" />
                                      Partial Diffusion
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Refine structure with partial diffusion</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Download FASTA */}
                              {isProteinMPNNResult(selectedResult) && selectedResult.sequences.length > 0 && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1"
                                      onClick={() => handleDownloadFASTA(selectedResult.sequences, selectedJob.name || 'designs')}
                                    >
                                      <Download className="w-3 h-3" />
                                      FASTA
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Download sequences as FASTA</TooltipContent>
                                </Tooltip>
                              )}
                              {/* Export Dropdown */}
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                                    <FileDown className="w-3 h-3" />
                                    Export
                                    <ChevronDown className="w-3 h-3" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-52">
                                  <DropdownMenuLabel className="text-xs text-muted-foreground">Export Options</DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => handleExportJSON(selectedResult, selectedJob.name || 'design')}>
                                    <FileJson className="w-4 h-4 text-emerald-500" />
                                    Export as JSON
                                  </DropdownMenuItem>
                                  {isProteinMPNNResult(selectedResult) && (
                                    <DropdownMenuItem onClick={() => handleExportCSV(selectedResult, selectedJob.name || 'design')}>
                                      <FileSpreadsheet className="w-4 h-4 text-teal-500" />
                                      Export as CSV
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem onClick={() => handleExportParameters(selectedJob.params, selectedJob.name || 'design')}>
                                    <ClipboardList className="w-4 h-4 text-amber-500" />
                                    Export Parameters
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleExportSummary(selectedResult, selectedJob.name || 'design')}>
                                    <FileText className="w-4 h-4 text-cyan-500" />
                                    Export Summary
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                              {/* Compare Button */}
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs gap-1"
                                    onClick={() => setCompareOpen(true)}
                                  >
                                    <GitCompareArrows className="w-3 h-3" />
                                    Compare
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Compare with another job</TooltipContent>
                              </Tooltip>
                            </div>
                          </div>

                          {/* Summary Metrics */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                            {Object.entries(selectedResult.summary).map(([key, val], idx) => {
                              const numericVal = typeof val === 'number' ? val : null
                              // Determine quality level for accent color
                              const getMetricAccent = (k: string, v: number | null) => {
                                if (v === null) return 'metric-accent-neutral'
                                const kLower = k.toLowerCase()
                                // Higher is better metrics
                                if (kLower.includes('plddt') || kLower.includes('recovery') || kLower.includes('score') || kLower.includes('confidence')) {
                                  if (v >= 80 || v >= 0.8) return 'metric-accent-good'
                                  if (v >= 50 || v >= 0.5) return 'metric-accent-medium'
                                  return 'metric-accent-poor'
                                }
                                // Lower is better metrics
                                if (kLower.includes('pae') || kLower.includes('rmsd') || kLower.includes('ddg') || kLower.includes('error')) {
                                  if (v <= 5) return 'metric-accent-good'
                                  if (v <= 15) return 'metric-accent-medium'
                                  return 'metric-accent-poor'
                                }
                                return 'metric-accent-neutral'
                              }
                              // Determine icon for metric type
                              const getMetricIcon = (k: string) => {
                                const kLower = k.toLowerCase()
                                if (kLower.includes('plddt') || kLower.includes('confidence')) return <Activity className="w-3 h-3 text-emerald-500" />
                                if (kLower.includes('score')) return <Hash className="w-3 h-3 text-teal-500" />
                                if (kLower.includes('pae') || kLower.includes('error')) return <Eye className="w-3 h-3 text-amber-500" />
                                if (kLower.includes('rmsd')) return <GitCompareArrows className="w-3 h-3 text-cyan-500" />
                                if (kLower.includes('ddg') || kLower.includes('energy')) return <Cpu className="w-3 h-3 text-rose-500" />
                                if (kLower.includes('recovery')) return <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                if (kLower.includes('length') || kLower.includes('count') || kLower.includes('num')) return <Hash className="w-3 h-3 text-muted-foreground" />
                                if (kLower.includes('checkpoint') || kLower.includes('model')) return <Layers className="w-3 h-3 text-muted-foreground" />
                                return <Circle className="w-2.5 h-2.5 text-muted-foreground/50" />
                              }
                              return (
                              <div
                                key={key}
                                className={`p-2 bg-background rounded border transition-all duration-200 hover:border-emerald-500/20 hover:bg-emerald-500/5 animate-metric-entrance ${getMetricAccent(key, numericVal)} ${idx < 8 ? `metric-stagger-${idx + 1}` : ''}`}
                              >
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground capitalize truncate">
                                  {getMetricIcon(key)}
                                  <span>{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                                </div>
                                <div className="text-sm font-semibold mt-0.5">
                                  {typeof val === 'number' ? val.toFixed(2) : String(val)}
                                </div>
                              </div>
                              )
                            })}
                          </div>

                          {/* Sequences table for ProteinMPNN */}
                          {isProteinMPNNResult(selectedResult) && selectedResult.sequences.length > 0 && (
                            <div>
                              <h5 className="text-sm font-medium mb-2">Designed Sequences</h5>
                              <SortableTable
                                data={selectedResult.sequences}
                                columns={[
                                  { key: 'id', label: '#', render: (s) => s.id, sortValue: (s) => s.id },
                                  { key: 'score', label: 'Score', render: (s) => s.score.toFixed(3), sortValue: (s) => s.score },
                                  { key: 'globalScore', label: 'Global Score', render: (s) => s.globalScore.toFixed(3), sortValue: (s) => s.globalScore },
                                  { key: 'seqRecovery', label: 'Recovery', render: (s) => `${(s.seqRecovery * 100).toFixed(1)}%`, sortValue: (s) => s.seqRecovery },
                                  { key: 'temperature', label: 'Temp', render: (s) => s.temperature, sortValue: (s) => s.temperature },
                                  { key: 'sequence', label: 'Sequence', className: 'max-w-[180px]', render: (s) => (
                                    <div className="flex items-center gap-1">
                                      <span className="font-mono text-[10px] truncate" title={s.sequence}>{s.sequence}</span>
                                      <button
                                        onClick={() => handleCopySequence(s.sequence)}
                                        className="text-muted-foreground hover:text-primary transition-colors shrink-0"
                                        title="Copy sequence"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )},
                                ]}
                              />
                              {/* Color-coded sequence display */}
                              <div className="mt-3">
                                <h5 className="text-sm font-medium mb-2">Color-Coded Sequences</h5>
                                <MultiSequenceDisplay sequences={selectedResult.sequences} />
                              </div>
                            </div>
                          )}

                          {/* Designs table for RFdiffusion */}
                          {isRFDiffusionResult(selectedResult) && selectedResult.designs.length > 0 && (
                            <div>
                              <h5 className="text-sm font-medium mb-2">Generated Designs</h5>
                              <SortableTable
                                data={selectedResult.designs}
                                columns={[
                                  { key: 'id', label: '#', render: (d) => d.id, sortValue: (d) => d.id },
                                  { key: 'pLDDT', label: 'pLDDT', render: (d) => d.pLDDT.toFixed(1), sortValue: (d) => d.pLDDT },
                                  { key: 'length', label: 'Length', render: (d) => d.length, sortValue: (d) => d.length },
                                  { key: 'score', label: 'Score', render: (d) => d.score.toFixed(3), sortValue: (d) => d.score },
                                ]}
                              />
                              {/* Sequence summary for RFdiffusion - extract from PDB if available */}
                              {selectedResult.pdbContent && (() => {
                                // Extract amino acid sequence from PDB ATOM records
                                const seqLines: string[] = []
                                let lastResNum = -1
                                let lastChain = ''
                                const resMap: Record<string, string> = {
                                  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C',
                                  GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I',
                                  LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P',
                                  SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
                                }
                                const lines = selectedResult.pdbContent.split('\n')
                                for (const line of lines) {
                                  if (line.startsWith('ATOM') || line.startsWith('HETATM')) {
                                    const resName = line.substring(17, 20).trim()
                                    const chainId = line.substring(21, 22)
                                    const resNum = parseInt(line.substring(22, 26).trim(), 10)
                                    if (chainId !== lastChain || resNum !== lastResNum) {
                                      const aa = resMap[resName]
                                      if (aa) seqLines.push(aa)
                                      lastResNum = resNum
                                      lastChain = chainId
                                    }
                                  }
                                }
                                const extractedSeq = seqLines.join('')
                                if (extractedSeq.length > 0) {
                                  return (
                                    <div className="mt-3">
                                      <h5 className="text-sm font-medium mb-2">Extracted Sequence</h5>
                                      <SequenceDisplay
                                        sequence={extractedSeq}
                                        label="Backbone sequence"
                                        showLegend
                                        compact
                                      />
                                    </div>
                                  )
                                }
                                return null
                              })()}
                            </div>
                          )}

                          {/* Top designs for RFantibody */}
                          {isRFantibodyResult(selectedResult) && selectedResult.topDesigns.length > 0 && (
                            <div>
                              <h5 className="text-sm font-medium mb-2">Top Designs</h5>
                              <SortableTable
                                data={selectedResult.topDesigns}
                                columns={[
                                  { key: 'id', label: '#', render: (d) => d.id, sortValue: (d) => d.id },
                                  { key: 'pLDDT', label: 'pLDDT', render: (d) => d.pLDDT.toFixed(1), sortValue: (d) => d.pLDDT },
                                  { key: 'pAE', label: 'pAE', render: (d) => d.pAE.toFixed(1), sortValue: (d) => d.pAE },
                                  { key: 'RMSD', label: 'RMSD (\u00C5)', render: (d) => d.RMSD.toFixed(2), sortValue: (d) => d.RMSD },
                                  { key: 'ddG', label: 'ddG', render: (d) => d.ddG.toFixed(1), sortValue: (d) => d.ddG },
                                ]}
                              />
                              {selectedResult.steps.length > 0 && (
                                <div className="mt-2 flex gap-2 flex-wrap">
                                  {selectedResult.steps.map((step, i) => (
                                    <Badge key={i} variant="outline" className={`text-[10px] gap-1 ${step.status === 'completed' ? 'border-emerald-500/30 text-emerald-600' : 'text-muted-foreground'}`}>
                                      {step.status === 'completed' ? '\u2713' : '\u25CB'} {step.name}
                                      {step.designs != null && ` (${step.designs})`}
                                      {step.passing != null && ` \u2192 ${step.passing} passing`}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {/* CDR loop sequence display for RFantibody */}
                              {selectedResult.pdbContent && (() => {
                                // Extract amino acid sequence from PDB ATOM records
                                const seqLines: string[] = []
                                let lastResNum = -1
                                let lastChain = ''
                                const resMap: Record<string, string> = {
                                  ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C',
                                  GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I',
                                  LEU: 'L', LYS: 'K', MET: 'M', PHE: 'F', PRO: 'P',
                                  SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V',
                                }
                                const lines = selectedResult.pdbContent.split('\n')
                                for (const line of lines) {
                                  if (line.startsWith('ATOM') || line.startsWith('HETATM')) {
                                    const resName = line.substring(17, 20).trim()
                                    const chainId = line.substring(21, 22)
                                    const resNum = parseInt(line.substring(22, 26).trim(), 10)
                                    if (chainId !== lastChain || resNum !== lastResNum) {
                                      const aa = resMap[resName]
                                      if (aa) seqLines.push(aa)
                                      lastResNum = resNum
                                      lastChain = chainId
                                    }
                                  }
                                }
                                const extractedSeq = seqLines.join('')
                                if (extractedSeq.length > 0) {
                                  return (
                                    <div className="mt-3">
                                      <CDRSequenceDisplay sequence={extractedSeq} />
                                    </div>
                                  )
                                }
                                return null
                              })()}
                            </div>
                          )}

                          {/* Job Parameters Summary */}
                          {selectedJob.params && Object.keys(selectedJob.params).length > 0 && (
                            <details className="group">
                              <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1">
                                <Info className="w-3 h-3" />
                                View job parameters
                                <ChevronDown className="w-3 h-3 transition-transform group-open:rotate-180" />
                              </summary>
                              <div className="mt-2 p-2 bg-background rounded border overflow-x-auto">
                                <pre className="text-[10px] font-mono text-muted-foreground whitespace-pre-wrap">
                                  {JSON.stringify(selectedJob.params, null, 2)}
                                </pre>
                              </div>
                            </details>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Right: Job History Sidebar */}
            {showJobPanel && (
              <div className="w-80 shrink-0 border-l overflow-hidden hidden md:flex md:flex-col">
                <JobHistory />
              </div>
            )}
          </div>
        </ErrorBoundary>
      </main>

      {/* Footer - Enhanced with system info, status dot, and quick stats */}
      <footer className="border-t bg-gradient-to-r from-background/95 to-muted/30 py-1.5 px-4 shrink-0">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            {/* Status dot */}
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex items-center gap-1.5">
                  <Circle
                    className={`w-2 h-2 fill-current ${
                      systemStatus === 'ok'
                        ? 'text-emerald-500'
                        : systemStatus === 'processing'
                          ? 'text-amber-500 animate-pulse'
                          : 'text-red-500'
                    }`}
                  />
                  <span className="font-medium text-foreground/70">ProteinDesign Studio</span>
                  <span className="text-[9px] text-muted-foreground/50 hidden sm:inline">v1.0</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {systemStatus === 'ok' ? 'All systems operational' : systemStatus === 'processing' ? 'Jobs processing...' : 'Errors detected'}
              </TooltipContent>
            </Tooltip>
            <div className="hidden sm:flex items-center gap-1.5">
              {activeJobCount > 0 && (
                <Badge variant="default" className="text-[9px] gap-1 px-1.5 py-0 bg-emerald-500/80 text-white footer-badge">
                  <Activity className="w-2.5 h-2.5" />
                  {activeJobCount} active
                </Badge>
              )}
              {completedJobCount > 0 && (
                <Badge variant="outline" className="text-[9px] gap-1 px-1.5 py-0 border-emerald-500/20 text-emerald-600 footer-badge">
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  {completedJobCount} done
                </Badge>
              )}
              {failedJobCount > 0 && (
                <Badge variant="outline" className="text-[9px] gap-1 px-1.5 py-0 border-destructive/20 text-destructive footer-badge">
                  {failedJobCount} failed
                </Badge>
              )}
              {jobs.length === 0 && (
                <span className="text-[10px] text-muted-foreground/60">No jobs yet</span>
              )}
            </div>
            {/* Quick stats */}
            <div className="hidden md:flex items-center gap-2 ml-1 pl-2 border-l border-border/40">
              {totalDesigns > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-[10px] text-muted-foreground/70 flex items-center gap-0.5 footer-badge cursor-default">
                      <Layers className="w-2.5 h-2.5 text-emerald-500/60" />
                      {totalDesigns} designs
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Total protein designs generated</TooltipContent>
                </Tooltip>
              )}
              {totalSequences > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-[10px] text-muted-foreground/70 flex items-center gap-0.5 footer-badge cursor-default">
                      <Hash className="w-2.5 h-2.5 text-emerald-500/60" />
                      {totalSequences} sequences
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>Total sequences designed</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Current model checkpoint */}
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="hidden lg:inline-flex items-center gap-1 text-[10px] text-muted-foreground/60 max-w-[180px]">
                  <Cpu className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">{currentCheckpoint || 'No model selected'}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>Current model checkpoint</TooltipContent>
            </Tooltip>
            {/* Currently selected job */}
            {selectedJob && (
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-muted-foreground/70">
                Viewing: <Badge variant="secondary" className="text-[9px] gap-1 px-1.5 py-0 bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400 footer-badge">{selectedJob.name || selectedJob.type}</Badge>
              </span>
            )}
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 footer-badge">
              <Dna className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">RFdiffusion</span>
            </Badge>
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 footer-badge">
              <Syringe className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">RFantibody</span>
            </Badge>
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 footer-badge">
              <FlaskConical className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">ProteinMPNN</span>
            </Badge>
            {/* Keyboard shortcuts hint */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 cursor-help footer-badge">
                  <Keyboard className="w-2.5 h-2.5" />
                  <span className="hidden lg:inline">Shortcuts</span>
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs p-2">
                <div className="space-y-1">
                  {getShortcutList().map((s) => (
                    <div key={s.keys} className="flex items-center justify-between gap-4">
                      <kbd className="px-1.5 py-0.5 bg-muted rounded text-[10px] font-mono">{s.keys}</kbd>
                      <span className="text-muted-foreground">{s.description}</span>
                    </div>
                  ))}
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </footer>

      {/* Job Comparison Dialog */}
      {selectedJob && selectedJob.status === 'completed' && selectedResult && (
        <JobComparison
          open={compareOpen}
          onOpenChange={setCompareOpen}
          sourceJob={selectedJob}
          jobs={jobs}
        />
      )}

      {/* Mobile Job History Sheet */}
      <div className="md:hidden fixed bottom-14 right-4 z-40">
        <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
          <SheetTrigger asChild>
            <Button size="sm" variant="secondary" className="gap-1.5 shadow-lg" onClick={() => setMobileSheetOpen(true)}>
              <History className="w-3.5 h-3.5" />
              Jobs
              {jobs.length > 0 && (
                <Badge variant="default" className="text-[10px] px-1 py-0 ml-1">
                  {jobs.length}
                </Badge>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="w-80 p-0">
            <SheetHeader className="p-4 pb-2">
              <SheetTitle className="text-sm">Job History</SheetTitle>
            </SheetHeader>
            <JobHistory />
          </SheetContent>
        </Sheet>

        {/* Software Connections Sheet */}
        <Sheet open={connectionsSheetOpen} onOpenChange={setConnectionsSheetOpen}>
          <SheetContent side="right" className="w-[420px] p-0 overflow-y-auto">
            <SheetHeader className="p-4 pb-2">
              <SheetTitle className="text-sm flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-emerald-600" />
                Software Connections
              </SheetTitle>
            </SheetHeader>
            <div className="p-4 pt-0">
              <SoftwareConnectionPanel />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  )
}
