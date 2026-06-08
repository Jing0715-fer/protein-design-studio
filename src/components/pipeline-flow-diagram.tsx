'use client'

import React from 'react'
import { Upload, Cpu, ArrowRight, FileOutput } from 'lucide-react'

interface PipelineFlowStep {
  label: string
  icon: React.ReactNode
}

interface PipelineFlowDiagramProps {
  steps: PipelineFlowStep[]
  accentColor?: 'emerald' | 'teal' | 'cyan'
}

const accentColors = {
  emerald: {
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    text: 'text-emerald-600 dark:text-emerald-400',
    arrow: 'text-emerald-400',
    dotBg: 'bg-emerald-500/20',
  },
  teal: {
    bg: 'bg-teal-500/10',
    border: 'border-teal-500/20',
    text: 'text-teal-600 dark:text-teal-400',
    arrow: 'text-teal-400',
    dotBg: 'bg-teal-500/20',
  },
  cyan: {
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
    text: 'text-cyan-600 dark:text-cyan-400',
    arrow: 'text-cyan-400',
    dotBg: 'bg-cyan-500/20',
  },
}

export function PipelineFlowDiagram({ steps, accentColor = 'emerald' }: PipelineFlowDiagramProps) {
  const colors = accentColors[accentColor]

  return (
    <div className="flex items-center gap-2 py-2 px-3 bg-muted/30 rounded-lg border border-border/50 mb-4">
      {steps.map((step, idx) => (
        <React.Fragment key={idx}>
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-md border ${colors.border} ${colors.bg} transition-all duration-200`}>
            <div className={`${colors.text}`}>{step.icon}</div>
            <span className={`text-xs font-medium ${colors.text} hidden sm:inline`}>{step.label}</span>
            <span className={`text-xs font-medium ${colors.text} sm:hidden`}>{step.label.split(' ')[0]}</span>
          </div>
          {idx < steps.length - 1 && (
            <div className="flex items-center gap-0.5 shrink-0">
              <div className={`w-1 h-0.5 rounded-full ${colors.dotBg} animate-flow-pulse`} />
              <ArrowRight className={`w-3.5 h-3.5 ${colors.arrow}`} />
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  )
}

// Pre-built pipeline diagrams for each tool
export function RFDiffusionPipeline() {
  return (
    <PipelineFlowDiagram
      accentColor="emerald"
      steps={[
        { label: 'Input PDB', icon: <Upload className="w-3.5 h-3.5" /> },
        { label: 'RFdiffusion', icon: <Cpu className="w-3.5 h-3.5" /> },
        { label: 'Backbone Design', icon: <FileOutput className="w-3.5 h-3.5" /> },
      ]}
    />
  )
}

export function ProteinMPNNPipeline() {
  return (
    <PipelineFlowDiagram
      accentColor="teal"
      steps={[
        { label: 'Backbone PDB', icon: <Upload className="w-3.5 h-3.5" /> },
        { label: 'ProteinMPNN', icon: <Cpu className="w-3.5 h-3.5" /> },
        { label: 'Sequences', icon: <FileOutput className="w-3.5 h-3.5" /> },
      ]}
    />
  )
}

export function RFantibodyPipeline() {
  return (
    <PipelineFlowDiagram
      accentColor="cyan"
      steps={[
        { label: 'Antigen PDB', icon: <Upload className="w-3.5 h-3.5" /> },
        { label: 'RFdiffusion', icon: <Cpu className="w-3.5 h-3.5" /> },
        { label: 'ProteinMPNN', icon: <Cpu className="w-3.5 h-3.5" /> },
        { label: 'Validation', icon: <FileOutput className="w-3.5 h-3.5" /> },
      ]}
    />
  )
}
