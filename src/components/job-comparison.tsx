'use client'

import React, { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  AlertTriangle,
  GitCompareArrows,
} from 'lucide-react'
import type {
  Job,
  ToolResult,
  ToolType,
  RFDiffusionResult,
  RFantibodyResult,
  ProteinMPNNResult,
} from '@/lib/store'

// ── helpers ──────────────────────────────────────────────────────────────────

function isRFDiffusionResult(r: ToolResult): r is RFDiffusionResult {
  return r.tool === 'rfdiffusion'
}
function isRFantibodyResult(r: ToolResult): r is RFantibodyResult {
  return r.tool === 'rfantibody'
}
function isProteinMPNNResult(r: ToolResult): r is ProteinMPNNResult {
  return r.tool === 'proteinmpnn'
}

const toolLabels: Record<ToolType, string> = {
  rfdiffusion: 'RFdiffusion',
  rfantibody: 'RFantibody',
  proteinmpnn: 'ProteinMPNN',
}

interface MetricDiff {
  label: string
  a: string
  b: string
  direction: 'better' | 'worse' | 'same' | 'neutral'
  delta?: string
}

// For "higher is better" metrics: pLDDT, seqRecovery, score, passingFilter
// For "lower is better" metrics: pAE, RMSD, ddG, avgRMSD
const higherIsBetter = new Set([
  'avg pLDDT', 'pLDDT', 'avg seq recovery', 'avg score', 'avg global score',
  'total designs', 'backbone designs', 'sequences per backbone', 'total sequences',
  'passing filter', 'designs generated', 'sequences generated',
])

function computeDirection(label: string, valA: number, valB: number): 'better' | 'worse' | 'same' {
  if (valA === valB) return 'same'
  const better = higherIsBetter.has(label.toLowerCase()) ? valB > valA : valB < valA
  return better ? 'better' : 'worse'
}

function diffIcon(direction: 'better' | 'worse' | 'same' | 'neutral') {
  if (direction === 'better')
    return <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500" />
  if (direction === 'worse')
    return <ArrowDownRight className="w-3.5 h-3.5 text-red-500" />
  if (direction === 'same')
    return <Minus className="w-3.5 h-3.5 text-muted-foreground" />
  return null
}

// ── extract comparable metrics per tool type ─────────────────────────────────

function extractMetrics(result: ToolResult): MetricDiff[] {
  const metrics: MetricDiff[] = []
  const summary = result.summary as Record<string, unknown>

  Object.entries(summary).forEach(([key, val]) => {
    const label = key.replace(/([A-Z])/g, ' $1').trim()
    const numVal = typeof val === 'number' ? val : NaN
    metrics.push({
      label,
      a: typeof val === 'number' ? val.toFixed(4) : String(val),
      b: '', // filled later
      direction: 'neutral',
      delta: undefined,
    })
    // store numeric value temporarily for diff computation
    ;(metrics[metrics.length - 1] as MetricDiff & { _numA?: number })._numA = numVal
  })

  return metrics
}

function computeDiffs(
  metricsA: (MetricDiff & { _numA?: number })[],
  resultB: ToolResult,
): MetricDiff[] {
  const summaryB = resultB.summary as Record<string, unknown>
  const bMap: Record<string, { val: string; num: number }> = {}
  Object.entries(summaryB).forEach(([key, val]) => {
    const label = key.replace(/([A-Z])/g, ' $1').trim()
    bMap[label] = {
      val: typeof val === 'number' ? val.toFixed(4) : String(val),
      num: typeof val === 'number' ? val : NaN,
    }
  })

  return metricsA.map((m) => {
    const bEntry = bMap[m.label]
    if (!bEntry) {
      return { ...m, b: '—', direction: 'neutral' as const }
    }
    const numA = m._numA
    const numB = bEntry.num
    let direction: 'better' | 'worse' | 'same' | 'neutral' = 'neutral'
    let delta: string | undefined
    if (!isNaN(numA) && !isNaN(numB)) {
      direction = computeDirection(m.label, numA, numB)
      const diff = numB - numA
      delta = diff >= 0 ? `+${diff.toFixed(4)}` : diff.toFixed(4)
    }
    return { label: m.label, a: m.a, b: bEntry.val, direction, delta }
  })
}

// ── key differences computation ──────────────────────────────────────────────

function computeKeyDifferences(
  jobA: Job,
  jobB: Job,
  resultA: ToolResult,
  resultB: ToolResult,
): string[] {
  const diffs: string[] = []

  // Different tool types
  if (resultA.tool !== resultB.tool) {
    diffs.push(`Different tool types: ${toolLabels[resultA.tool]} vs ${toolLabels[resultB.tool]}`)
  }

  // Compare params
  const paramsA = jobA.params as Record<string, unknown>
  const paramsB = jobB.params as Record<string, unknown>
  const allParamKeys = new Set([...Object.keys(paramsA), ...Object.keys(paramsB)])
  for (const key of allParamKeys) {
    if (key === 'inputFile' || key === 'targetFile') continue // skip file refs
    const valA = JSON.stringify(paramsA[key])
    const valB = JSON.stringify(paramsB[key])
    if (valA !== valB) {
      const label = key.replace(/([A-Z])/g, ' $1').trim()
      diffs.push(`Parameter "${label}" differs: ${valA ?? '(not set)'} → ${valB ?? '(not set)'}`)
    }
  }

  // Compare summary metrics with significant differences
  const summaryA = resultA.summary as Record<string, unknown>
  const summaryB = resultB.summary as Record<string, unknown>
  const commonKeys = Object.keys(summaryA).filter((k) => k in summaryB)
  for (const key of commonKeys) {
    const vA = summaryA[key]
    const vB = summaryB[key]
    if (typeof vA === 'number' && typeof vB === 'number') {
      const pctChange = vA !== 0 ? Math.abs(((vB - vA) / vA) * 100) : 0
      if (pctChange > 10) {
        const label = key.replace(/([A-Z])/g, ' $1').trim()
        const direction = computeDirection(label, vA, vB)
        diffs.push(`${label}: ${vA.toFixed(2)} → ${vB.toFixed(2)} (${direction === 'better' ? 'improved' : direction === 'worse' ? 'worse' : 'changed'} ${pctChange.toFixed(0)}%)`)
      }
    }
  }

  return diffs.slice(0, 8) // cap at 8 items
}

// ── parameter diff table ─────────────────────────────────────────────────────

function paramsDiffRows(
  paramsA: Record<string, unknown>,
  paramsB: Record<string, unknown>,
): Array<{ key: string; valA: string; valB: string; differs: boolean }> {
  const allKeys = Array.from(new Set([...Object.keys(paramsA), ...Object.keys(paramsB)]))
    .filter((k) => k !== 'inputFile' && k !== 'targetFile')
  return allKeys.map((key) => {
    const vA = paramsA[key] !== undefined ? JSON.stringify(paramsA[key]) : '—'
    const vB = paramsB[key] !== undefined ? JSON.stringify(paramsB[key]) : '—'
    return { key: key.replace(/([A-Z])/g, ' $1').trim(), valA: vA, valB: vB, differs: vA !== vB }
  })
}

// ── component ────────────────────────────────────────────────────────────────

interface JobComparisonProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sourceJob: Job
  jobs: Job[]
}

export function JobComparison({ open, onOpenChange, sourceJob, jobs }: JobComparisonProps) {
  const [selectedJobId, setSelectedJobId] = useState<string>('')

  const completedJobs = useMemo(
    () => jobs.filter((j) => j.status === 'completed' && j.id !== sourceJob.id),
    [jobs, sourceJob.id],
  )

  const secondJob = completedJobs.find((j) => j.id === selectedJobId)
  const resultA = sourceJob.result as ToolResult | null | undefined
  const resultB = secondJob?.result as ToolResult | null | undefined

  // Metric diffs
  const metricDiffs = useMemo(() => {
    if (!resultA || !resultB) return []
    const metricsA = extractMetrics(resultA) as (MetricDiff & { _numA?: number })[]
    return computeDiffs(metricsA, resultB)
  }, [resultA, resultB])

  // Parameter diffs
  const paramDiffs = useMemo(() => {
    if (!secondJob) return []
    return paramsDiffRows(
      sourceJob.params as Record<string, unknown>,
      secondJob.params as Record<string, unknown>,
    )
  }, [sourceJob, secondJob])

  // Key differences
  const keyDiffs = useMemo(() => {
    if (!resultA || !resultB || !secondJob) return []
    return computeKeyDifferences(sourceJob, secondJob, resultA, resultB)
  }, [sourceJob, secondJob, resultA, resultB])

  // Same tool type?
  const sameTool = resultA && resultB && resultA.tool === resultB.tool

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitCompareArrows className="w-5 h-5 text-emerald-500" />
            Compare Jobs
          </DialogTitle>
          <DialogDescription>
            Compare the selected job with another completed job side by side.
          </DialogDescription>
        </DialogHeader>

        {/* Job selector */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Source:</span>
            <Badge variant="secondary" className="text-xs bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400">
              {sourceJob.name || sourceJob.type}
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {toolLabels[sourceJob.type as ToolType]}
            </Badge>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Compare with:</span>
            <Select value={selectedJobId} onValueChange={setSelectedJobId}>
              <SelectTrigger className="w-56 h-8 text-xs">
                <SelectValue placeholder="Select a job..." />
              </SelectTrigger>
              <SelectContent>
                {completedJobs.length === 0 ? (
                  <SelectItem value="__none" disabled>
                    No completed jobs
                  </SelectItem>
                ) : (
                  completedJobs.map((j) => (
                    <SelectItem key={j.id} value={j.id}>
                      {j.name || j.type} ({toolLabels[j.type as ToolType]})
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Cross-type warning */}
        {resultA && resultB && !sameTool && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
            <div className="text-xs text-amber-700 dark:text-amber-400">
              <span className="font-medium">Different tool types:</span>{' '}
              Comparing {toolLabels[resultA.tool]} with {toolLabels[resultB.tool]}. Metrics may not be directly comparable.
            </div>
          </div>
        )}

        {/* Key Differences */}
        {keyDiffs.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium flex items-center gap-1.5">
              Key Differences
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                {keyDiffs.length}
              </Badge>
            </h4>
            <div className="p-3 rounded-lg bg-muted/30 border space-y-1.5">
              {keyDiffs.map((diff, i) => (
                <div key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <span className="text-emerald-500 mt-0.5 shrink-0">•</span>
                  <span>{diff}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Metrics Comparison Table */}
        {metricDiffs.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Result Metrics Comparison</h4>
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs h-8">Metric</TableHead>
                    <TableHead className="text-xs h-8 text-right">
                      {sourceJob.name || 'Job A'}
                    </TableHead>
                    <TableHead className="text-xs h-8 text-right">
                      {secondJob?.name || 'Job B'}
                    </TableHead>
                    <TableHead className="text-xs h-8 text-right">Delta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metricDiffs.map((m) => (
                    <TableRow key={m.label}>
                      <TableCell className="text-xs capitalize font-medium py-1.5">
                        {m.label}
                      </TableCell>
                      <TableCell className="text-xs text-right py-1.5 font-mono">
                        {m.a}
                      </TableCell>
                      <TableCell
                        className={`text-xs text-right py-1.5 font-mono ${
                          m.direction === 'better'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.direction === 'worse'
                              ? 'text-red-600 dark:text-red-400'
                              : ''
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {m.b}
                          {diffIcon(m.direction)}
                        </span>
                      </TableCell>
                      <TableCell
                        className={`text-xs text-right py-1.5 font-mono ${
                          m.direction === 'better'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : m.direction === 'worse'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-muted-foreground'
                        }`}
                      >
                        {m.delta ?? '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* Tool-specific comparison */}
        {resultA && resultB && sameTool && (
          <ToolSpecificComparison resultA={resultA} resultB={resultB} />
        )}

        {/* Parameters Comparison */}
        {paramDiffs.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Parameters Comparison</h4>
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs h-8">Parameter</TableHead>
                    <TableHead className="text-xs h-8 text-right">
                      {sourceJob.name || 'Job A'}
                    </TableHead>
                    <TableHead className="text-xs h-8 text-right">
                      {secondJob?.name || 'Job B'}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paramDiffs.map((p) => (
                    <TableRow key={p.key} className={p.differs ? 'bg-amber-500/5' : ''}>
                      <TableCell className="text-xs capitalize font-medium py-1.5">
                        {p.key}
                        {p.differs && (
                          <Badge variant="outline" className="ml-1.5 text-[9px] px-1 py-0 border-amber-500/30 text-amber-600">
                            differs
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-right py-1.5 font-mono max-w-[180px] truncate">
                        {p.valA}
                      </TableCell>
                      <TableCell
                        className={`text-xs text-right py-1.5 font-mono max-w-[180px] truncate ${
                          p.differs ? 'text-amber-600 dark:text-amber-400' : ''
                        }`}
                      >
                        {p.valB}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* Summary Stats */}
        {resultA && resultB && (
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Summary Statistics</h4>
            <div className="grid grid-cols-2 gap-3">
              <SummaryCard
                label={sourceJob.name || 'Job A'}
                tool={resultA.tool}
                result={resultA}
              />
              <SummaryCard
                label={secondJob?.name || 'Job B'}
                tool={resultB.tool}
                result={resultB}
              />
            </div>
          </div>
        )}

        {/* No second job selected */}
        {!secondJob && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <GitCompareArrows className="w-8 h-8 text-muted-foreground/30 mb-2" />
            <p className="text-sm text-muted-foreground">
              Select a completed job above to start comparing
            </p>
          </div>
        )}

        {/* No completed jobs available */}
        {completedJobs.length === 0 && (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-500/50 mb-2" />
            <p className="text-sm text-muted-foreground">
              No other completed jobs available for comparison
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── tool-specific comparison sub-component ───────────────────────────────────

function ToolSpecificComparison({
  resultA,
  resultB,
}: {
  resultA: ToolResult
  resultB: ToolResult
}) {
  if (resultA.tool === 'proteinmpnn' && resultB.tool === 'proteinmpnn') {
    const a = resultA as ProteinMPNNResult
    const b = resultB as ProteinMPNNResult
    return (
      <div className="space-y-2">
        <h4 className="text-sm font-medium">ProteinMPNN Sequence Comparison</h4>
        <div className="grid grid-cols-2 gap-3">
          <MetricCard label="Avg Sequence Recovery" valA={a.summary.avgSeqRecovery} valB={b.summary.avgSeqRecovery} format="pct" />
          <MetricCard label="Avg Score" valA={a.summary.avgScore} valB={b.summary.avgScore} format="num" />
          <MetricCard label="Avg Global Score" valA={a.summary.avgGlobalScore} valB={b.summary.avgGlobalScore} format="num" />
          <MetricCard label="Sequences Generated" valA={a.sequencesGenerated} valB={b.sequencesGenerated} format="int" />
        </div>
      </div>
    )
  }

  if (resultA.tool === 'rfdiffusion' && resultB.tool === 'rfdiffusion') {
    const a = resultA as RFDiffusionResult
    const b = resultB as RFDiffusionResult
    return (
      <div className="space-y-2">
        <h4 className="text-sm font-medium">RFdiffusion Design Comparison</h4>
        <div className="grid grid-cols-2 gap-3">
          <MetricCard label="Avg pLDDT" valA={a.summary.avgPLDDT} valB={b.summary.avgPLDDT} format="num" />
          <MetricCard label="Designs Generated" valA={a.designsGenerated} valB={b.designsGenerated} format="int" />
          <MetricCard label="Design Count" valA={a.designs.length} valB={b.designs.length} format="int" />
          <MetricCard label="Avg Design Length" valA={a.designs.length > 0 ? a.designs.reduce((s, d) => s + d.length, 0) / a.designs.length : 0} valB={b.designs.length > 0 ? b.designs.reduce((s, d) => s + d.length, 0) / b.designs.length : 0} format="int" />
        </div>
      </div>
    )
  }

  if (resultA.tool === 'rfantibody' && resultB.tool === 'rfantibody') {
    const a = resultA as RFantibodyResult
    const b = resultB as RFantibodyResult
    return (
      <div className="space-y-2">
        <h4 className="text-sm font-medium">RFantibody Design Comparison</h4>
        <div className="grid grid-cols-2 gap-3">
          <MetricCard label="Avg pLDDT" valA={a.topDesigns.length > 0 ? a.topDesigns.reduce((s, d) => s + d.pLDDT, 0) / a.topDesigns.length : 0} valB={b.topDesigns.length > 0 ? b.topDesigns.reduce((s, d) => s + d.pLDDT, 0) / b.topDesigns.length : 0} format="num" />
          <MetricCard label="Avg pAE" valA={a.topDesigns.length > 0 ? a.topDesigns.reduce((s, d) => s + d.pAE, 0) / a.topDesigns.length : 0} valB={b.topDesigns.length > 0 ? b.topDesigns.reduce((s, d) => s + d.pAE, 0) / b.topDesigns.length : 0} format="num" lowerIsBetter />
          <MetricCard label="Avg RMSD" valA={a.topDesigns.length > 0 ? a.topDesigns.reduce((s, d) => s + d.RMSD, 0) / a.topDesigns.length : 0} valB={b.topDesigns.length > 0 ? b.topDesigns.reduce((s, d) => s + d.RMSD, 0) / b.topDesigns.length : 0} format="num" lowerIsBetter />
          <MetricCard label="Avg ddG" valA={a.topDesigns.length > 0 ? a.topDesigns.reduce((s, d) => s + d.ddG, 0) / a.topDesigns.length : 0} valB={b.topDesigns.length > 0 ? b.topDesigns.reduce((s, d) => s + d.ddG, 0) / b.topDesigns.length : 0} format="num" lowerIsBetter />
        </div>
      </div>
    )
  }

  return null
}

// ── small helper sub-components ──────────────────────────────────────────────

function MetricCard({
  label,
  valA,
  valB,
  format,
  lowerIsBetter = false,
}: {
  label: string
  valA: number
  valB: number
  format: 'pct' | 'num' | 'int'
  lowerIsBetter?: boolean
}) {
  const direction: 'better' | 'worse' | 'same' =
    valA === valB
      ? 'same'
      : lowerIsBetter
        ? valB < valA ? 'better' : 'worse'
        : valB > valA ? 'better' : 'worse'

  const fmt = (v: number) => {
    if (format === 'pct') return `${(v * 100).toFixed(1)}%`
    if (format === 'int') return Math.round(v).toString()
    return v.toFixed(3)
  }

  return (
    <div className="p-3 rounded-lg border bg-background/50 space-y-1.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-mono">{fmt(valA)}</span>
        <span className="text-muted-foreground">→</span>
        <span
          className={`text-sm font-mono font-semibold flex items-center gap-1 ${
            direction === 'better'
              ? 'text-emerald-600 dark:text-emerald-400'
              : direction === 'worse'
                ? 'text-red-600 dark:text-red-400'
                : ''
          }`}
        >
          {fmt(valB)}
          {diffIcon(direction)}
        </span>
      </div>
    </div>
  )
}

function SummaryCard({
  label,
  tool,
  result,
}: {
  label: string
  tool: string
  result: ToolResult
}) {
  const summary = result.summary as Record<string, unknown>
  return (
    <div className="p-3 rounded-lg border bg-muted/10 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium truncate">{label}</span>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {toolLabels[tool as ToolType]}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {Object.entries(summary).slice(0, 6).map(([key, val]) => (
          <div key={key} className="text-xs">
            <span className="text-muted-foreground capitalize">
              {key.replace(/([A-Z])/g, ' $1').trim()}:
            </span>{' '}
            <span className="font-mono">
              {typeof val === 'number' ? val.toFixed(2) : String(val)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
