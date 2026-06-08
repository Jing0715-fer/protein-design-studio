'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAppStore, type ToolType } from '@/lib/store'
import { DEMO_STRUCTURES } from '@/lib/demo-structures'
import { toast } from 'sonner'
import {
  Dna,
  Syringe,
  FlaskConical,
  ArrowRight,
  Lightbulb,
  Upload,
  Beaker,
} from 'lucide-react'

interface OnboardingStep {
  text: string
  icon?: React.ReactNode
  action?: {
    label: string
    onClick: () => void
  }
}

interface OnboardingEmptyStateProps {
  tool: ToolType
  title: string
  description: string
  steps: OnboardingStep[]
  demoKeys?: string[]
}

const toolIcons: Record<ToolType, React.ReactNode> = {
  rfdiffusion: <Dna className="w-8 h-8" />,
  rfantibody: <Syringe className="w-8 h-8" />,
  proteinmpnn: <FlaskConical className="w-8 h-8" />,
}

const toolColors: Record<ToolType, string> = {
  rfdiffusion: 'text-emerald-500',
  rfantibody: 'text-primary',
  proteinmpnn: 'text-amber-500',
}

const toolBgColors: Record<ToolType, string> = {
  rfdiffusion: 'bg-emerald-500/10',
  rfantibody: 'bg-primary/10',
  proteinmpnn: 'bg-amber-500/10',
}

export function OnboardingEmptyState({
  tool,
  title,
  description,
  steps,
  demoKeys,
}: OnboardingEmptyStateProps) {
  const { addUploadedFile } = useAppStore()

  const handleLoadDemo = (key: string) => {
    const struct = DEMO_STRUCTURES[key]
    if (!struct) return

    const base64 = btoa(unescape(encodeURIComponent(struct.pdbContent)))
    addUploadedFile(tool, {
      name: struct.name,
      content: base64,
      size: struct.pdbContent.length,
      slot: struct.slot,
    })

    toast.success('Demo structure loaded', {
      description: `${struct.name} — ${struct.description}`,
    })
  }

  return (
    <Card className="border-dashed border-2">
      <CardContent className="p-6">
        <div className="flex flex-col items-center text-center space-y-4">
          {/* Tool icon */}
          <div className={`w-16 h-16 rounded-2xl ${toolBgColors[tool]} flex items-center justify-center ${toolColors[tool]}`}>
            {toolIcons[tool]}
          </div>

          {/* Title & description */}
          <div>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-md">{description}</p>
          </div>

          {/* Steps */}
          <div className="w-full max-w-sm space-y-2">
            {steps.map((step, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 text-left"
              >
                <div className="flex items-center justify-center w-6 h-6 rounded-full bg-background border text-xs font-bold text-muted-foreground shrink-0 mt-0.5">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm">{step.text}</p>
                  {step.action && (
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto p-0 mt-1 text-xs"
                      onClick={step.action.onClick}
                    >
                      {step.action.label}
                      <ArrowRight className="w-3 h-3 ml-1" />
                    </Button>
                  )}
                </div>
                {step.icon && (
                  <div className="text-muted-foreground shrink-0">
                    {step.icon}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Demo buttons */}
          {demoKeys && demoKeys.length > 0 && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Try with sample data</span>
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                {demoKeys.map((key) => {
                  const struct = DEMO_STRUCTURES[key]
                  if (!struct) return null
                  return (
                    <Button
                      key={key}
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      onClick={() => handleLoadDemo(key)}
                    >
                      <Beaker className="w-3.5 h-3.5" />
                      {struct.name.replace('demo_', '').replace('.pdb', '')}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
