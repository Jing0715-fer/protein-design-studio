'use client'

import React, { useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Badge } from '@/components/ui/badge'
import { Copy } from 'lucide-react'
import { toast } from 'sonner'

// Amino acid property categories and their colors
const AA_CATEGORIES: Record<string, { category: string; colorClass: string; bgClass: string; label: string }> = {
  // Hydrophobic
  A: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Alanine (Hydrophobic)' },
  V: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Valine (Hydrophobic)' },
  I: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Isoleucine (Hydrophobic)' },
  L: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Leucine (Hydrophobic)' },
  M: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Methionine (Hydrophobic)' },
  F: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Phenylalanine (Hydrophobic)' },
  W: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Tryptophan (Hydrophobic)' },
  P: { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10 hover:bg-emerald-500/20', label: 'Proline (Hydrophobic)' },
  // Polar
  S: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Serine (Polar)' },
  T: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Threonine (Polar)' },
  N: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Asparagine (Polar)' },
  Q: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Glutamine (Polar)' },
  Y: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Tyrosine (Polar)' },
  C: { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/20', label: 'Cysteine (Polar)' },
  // Positive
  K: { category: 'positive', colorClass: 'text-blue-700 dark:text-blue-400', bgClass: 'bg-blue-500/10 hover:bg-blue-500/20', label: 'Lysine (Positive)' },
  R: { category: 'positive', colorClass: 'text-blue-700 dark:text-blue-400', bgClass: 'bg-blue-500/10 hover:bg-blue-500/20', label: 'Arginine (Positive)' },
  H: { category: 'positive', colorClass: 'text-blue-700 dark:text-blue-400', bgClass: 'bg-blue-500/10 hover:bg-blue-500/20', label: 'Histidine (Positive)' },
  // Negative
  D: { category: 'negative', colorClass: 'text-red-700 dark:text-red-400', bgClass: 'bg-red-500/10 hover:bg-red-500/20', label: 'Aspartate (Negative)' },
  E: { category: 'negative', colorClass: 'text-red-700 dark:text-red-400', bgClass: 'bg-red-500/10 hover:bg-red-500/20', label: 'Glutamate (Negative)' },
  // Special
  G: { category: 'special', colorClass: 'text-amber-700 dark:text-amber-400', bgClass: 'bg-amber-500/10 hover:bg-amber-500/20', label: 'Glycine (Special)' },
}

// Unknown / non-standard residue
const UNKNOWN_AA = { category: 'unknown', colorClass: 'text-muted-foreground', bgClass: 'bg-muted/20 hover:bg-muted/30', label: 'Unknown' }

function getAACategory(aa: string) {
  return AA_CATEGORIES[aa.toUpperCase()] || { ...UNKNOWN_AA, label: `${aa} (Unknown)` }
}

const LEGEND_ITEMS = [
  { category: 'hydrophobic', colorClass: 'text-emerald-700 dark:text-emerald-400', bgClass: 'bg-emerald-500/10', label: 'Hydrophobic', residues: 'A V I L M F W P' },
  { category: 'polar', colorClass: 'text-cyan-700 dark:text-cyan-400', bgClass: 'bg-cyan-500/10', label: 'Polar', residues: 'S T N Q Y C' },
  { category: 'positive', colorClass: 'text-blue-700 dark:text-blue-400', bgClass: 'bg-blue-500/10', label: 'Positive', residues: 'K R H' },
  { category: 'negative', colorClass: 'text-red-700 dark:text-red-400', bgClass: 'bg-red-500/10', label: 'Negative', residues: 'D E' },
  { category: 'special', colorClass: 'text-amber-700 dark:text-amber-400', bgClass: 'bg-amber-500/10', label: 'Special', residues: 'G' },
]

const RESIDUES_PER_LINE = 10

interface SequenceDisplayProps {
  sequence: string
  /** Optional highlight ranges for CDR loops: array of [start, end] (1-based, inclusive) */
  highlightRanges?: Array<[number, number]>
  /** Optional labels for highlight ranges */
  highlightLabels?: string[]
  /** Max number of sequences to show initially (for multiple sequences) */
  maxInitialDisplay?: number
  /** Sequence label (e.g. "Design #1") */
  label?: string
  /** Show the legend */
  showLegend?: boolean
  /** Compact mode (no legend, smaller font) */
  compact?: boolean
}

export function SequenceDisplay({
  sequence,
  highlightRanges,
  highlightLabels,
  label,
  showLegend = true,
  compact = false,
}: SequenceDisplayProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(sequence)
    setCopied(true)
    toast.success('Sequence copied to clipboard')
    setTimeout(() => setCopied(false), 2000)
  }

  // Split sequence into lines of RESIDUES_PER_LINE
  const lines: Array<{ posStart: number; residues: string[] }> = []
  for (let i = 0; i < sequence.length; i += RESIDUES_PER_LINE) {
    const chunk = sequence.slice(i, i + RESIDUES_PER_LINE)
    lines.push({
      posStart: i + 1,
      residues: chunk.split(''),
    })
  }

  // Check if a position is within a highlight range (1-based)
  const isHighlighted = (pos: number): { highlighted: boolean; label?: string } => {
    if (!highlightRanges) return { highlighted: false }
    for (let i = 0; i < highlightRanges.length; i++) {
      const [start, end] = highlightRanges[i]
      if (pos >= start && pos <= end) {
        return { highlighted: true, label: highlightLabels?.[i] }
      }
    }
    return { highlighted: false }
  }

  if (!sequence || sequence.length === 0) return null

  return (
    <div className={`space-y-2 ${compact ? 'text-xs' : 'text-sm'}`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {label && <span className="font-medium text-xs text-muted-foreground">{label}</span>}
          <span className="text-[10px] text-muted-foreground">{sequence.length} residues</span>
        </div>
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-muted"
          title="Copy sequence"
        >
          <Copy className="w-3 h-3" />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      {/* Sequence lines */}
      <div className="font-mono bg-background/50 border rounded-md p-2 overflow-x-auto">
        {lines.map((line, lineIdx) => (
          <div key={lineIdx} className="flex items-start gap-2 leading-relaxed">
            {/* Position number */}
            <span className="text-[10px] text-muted-foreground/60 w-7 text-right shrink-0 select-none pt-0.5">
              {line.posStart}
            </span>
            {/* Residues */}
            <div className="flex flex-wrap gap-px">
              {line.residues.map((aa, i) => {
                const pos = line.posStart + i
                const info = getAACategory(aa)
                const hl = isHighlighted(pos)
                return (
                  <Tooltip key={i}>
                    <TooltipTrigger asChild>
                      <span
                        className={`
                          inline-flex items-center justify-center
                          ${compact ? 'w-5 h-5 text-[11px]' : 'w-6 h-6 text-xs'}
                          font-bold rounded-sm transition-colors cursor-default
                          ${info.colorClass}
                          ${hl.highlighted ? 'ring-1 ring-emerald-500/50 bg-emerald-500/15' : info.bgClass}
                        `}
                      >
                        {aa}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="text-xs">
                      <span className="font-mono font-bold">{aa}</span> — Position {pos}: {info.label}
                      {hl.highlighted && hl.label && <span className="ml-1 text-emerald-500">({hl.label})</span>}
                    </TooltipContent>
                  </Tooltip>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      {showLegend && (
        <div className="flex flex-wrap gap-2 mt-1">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.category} className="flex items-center gap-1">
              <span className={`inline-block w-2.5 h-2.5 rounded-sm ${item.bgClass} ${item.colorClass}`} />
              <span className="text-[10px] text-muted-foreground">
                {item.label} <span className="font-mono opacity-60">({item.residues})</span>
              </span>
            </div>
          ))}
          {highlightRanges && highlightRanges.length > 0 && (
            <div className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-sm ring-1 ring-emerald-500/50 bg-emerald-500/15" />
              <span className="text-[10px] text-muted-foreground">Highlighted region</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Multi-sequence display for ProteinMPNN results
 * Shows multiple designed sequences with expandable details
 */
interface MultiSequenceDisplayProps {
  sequences: Array<{
    id: number
    sequence: string
    score: number
    globalScore: number
    seqRecovery: number
  }>
  maxInitialDisplay?: number
}

export function MultiSequenceDisplay({ sequences, maxInitialDisplay = 3 }: MultiSequenceDisplayProps) {
  const [showAll, setShowAll] = useState(false)
  const displaySequences = showAll ? sequences : sequences.slice(0, maxInitialDisplay)
  const hasMore = sequences.length > maxInitialDisplay

  return (
    <div className="space-y-3">
      {displaySequences.map((seq) => (
        <SequenceDisplay
          key={seq.id}
          sequence={seq.sequence}
          label={`Design #${seq.id}`}
          showLegend={seq.id === displaySequences[0]?.id}
          compact
        />
      ))}
      {hasMore && !showAll && (
        <button
          onClick={() => setShowAll(true)}
          className="text-xs text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 transition-colors"
        >
          Show all {sequences.length} sequences...
        </button>
      )}
      {showAll && hasMore && (
        <button
          onClick={() => setShowAll(false)}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          Show fewer
        </button>
      )}
    </div>
  )
}

/**
 * CDR loop sequence display for RFantibody results
 * Extracts CDR regions from PDB or sequence data and highlights them
 */
interface CDRSequenceDisplayProps {
  sequence: string
  cdrRanges?: Array<{ name: string; start: number; end: number }>
}

// Standard CDR loop definitions (Chothia numbering, approximate positions)
// These are typical ranges; in a real app they'd come from annotation
const DEFAULT_CDR_RANGES: Array<{ name: string; start: number; end: number }> = [
  { name: 'CDR-H1', start: 26, end: 35 },
  { name: 'CDR-H2', start: 50, end: 65 },
  { name: 'CDR-H3', start: 95, end: 102 },
]

export function CDRSequenceDisplay({ sequence, cdrRanges }: CDRSequenceDisplayProps) {
  const ranges = cdrRanges || DEFAULT_CDR_RANGES
  const highlightRanges: Array<[number, number]> = ranges.map((r) => [r.start, r.end])
  const highlightLabels = ranges.map((r) => r.name)

  // Count residues in CDR regions
  const cdrResidueCount = ranges.reduce((sum, r) => sum + (r.end - r.start + 1), 0)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-[10px] gap-1 border-emerald-500/30 text-emerald-600">
          CDR Loops
        </Badge>
        <span className="text-[10px] text-muted-foreground">
          {ranges.length} CDR regions, {cdrResidueCount} residues highlighted
        </span>
      </div>
      <SequenceDisplay
        sequence={sequence}
        highlightRanges={highlightRanges}
        highlightLabels={highlightLabels}
        showLegend
        compact
      />
    </div>
  )
}
