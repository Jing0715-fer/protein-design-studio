'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAppStore, type ToolType } from '@/lib/store'
import { DEMO_STRUCTURES } from '@/lib/demo-structures'
import { toast } from 'sonner'
import { Beaker, ChevronDown } from 'lucide-react'

interface DemoSelectorProps {
  tool: ToolType
  slot?: string
}

export function DemoSelector({ tool, slot }: DemoSelectorProps) {
  const { addUploadedFile } = useAppStore()

  const demoOptions = Object.entries(DEMO_STRUCTURES).filter(
    ([_, struct]) => {
      if (struct.tool !== tool) return false
      // If a slot is specified, only show demos matching that slot (or demos without a slot)
      if (slot && struct.slot && struct.slot !== slot) return false
      return true
    }
  )

  if (demoOptions.length === 0) return null

  const handleLoadDemo = (key: string) => {
    const struct = DEMO_STRUCTURES[key]
    if (!struct) return

    // Convert PDB content to base64 safely (handles non-ASCII characters)
    const base64 = btoa(unescape(encodeURIComponent(struct.pdbContent)))

    addUploadedFile(tool, {
      name: struct.name,
      content: base64,
      size: struct.pdbContent.length,
      slot,
    })

    toast.success('Demo structure loaded', {
      description: `${struct.name} — ${struct.description}`,
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
          <Beaker className="w-3.5 h-3.5" />
          Load Demo
          <ChevronDown className="w-3 h-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {demoOptions.map(([key, struct]) => (
          <DropdownMenuItem
            key={key}
            onClick={() => handleLoadDemo(key)}
            className="flex flex-col items-start gap-0.5 py-2"
          >
            <span className="text-sm font-medium">{struct.name}</span>
            <span className="text-xs text-muted-foreground">{struct.description}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
