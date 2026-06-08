'use client'

import React, { useState, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { toast } from 'sonner'
import { Terminal, Copy, Check, ChevronDown, ChevronRight } from 'lucide-react'

interface CommandPreviewProps {
  title?: string
  commands: Array<{
    label?: string
    comment?: string
    command: string
  }>
}

/**
 * Syntax-highlights a command string by coloring:
 * - Comments (# ...) in muted gray
 * - Flags (--flag, -f) in a distinct color
 * - Values (strings, numbers) in another color
 * - The command name itself
 */
function highlightCommand(command: string): React.ReactNode[] {
  const lines = command.split('\n')
  return lines.map((line, lineIdx) => {
    const parts: React.ReactNode[] = []
    let remaining = line
    let keyIdx = 0

    // Check if line is a comment
    const trimmed = remaining.trimStart()
    if (trimmed.startsWith('#')) {
      return (
        <span key={lineIdx} className="text-muted-foreground/60 italic">
          {line}
        </span>
      )
    }

    // Parse the line for flags and values
    // Pattern: match --flag=value or --flag value or -f value
    const flagPattern = /(--?[\w-]+)(=?)/
    let matchResult = remaining.match(flagPattern)

    while (matchResult && remaining) {
      const beforeFlag = remaining.substring(0, matchResult.index!)
      if (beforeFlag) {
        // Text before the flag (could be command name or continuation \)
        parts.push(
          <span key={`${lineIdx}-${keyIdx++}`} className="text-foreground/90">
            {beforeFlag}
          </span>
        )
      }

      // The flag itself
      parts.push(
        <span key={`${lineIdx}-${keyIdx++}`} className="text-emerald-500 dark:text-emerald-400 font-semibold">
          {matchResult[1]}
        </span>
      )

      // The = sign if present
      if (matchResult[2]) {
        parts.push(
          <span key={`${lineIdx}-${keyIdx++}`} className="text-foreground/70">
            {matchResult[2]}
          </span>
        )
      }

      remaining = remaining.substring((matchResult.index ?? 0) + matchResult[0].length)

      // Now try to capture the value after the flag
      // Value could be: quoted string, unquoted word, or nothing
      const valuePattern = /^(\s*"[^"]*"|\s*'[^']*'|\s*[^\s\\]+)/
      const valueMatch = remaining.match(valuePattern)

      if (valueMatch) {
        const valueText = valueMatch[1]
        parts.push(
          <span key={`${lineIdx}-${keyIdx++}`} className="text-amber-600 dark:text-amber-400">
            {valueText}
          </span>
        )
        remaining = remaining.substring(valueMatch[0].length)
      }

      // Try next flag
      matchResult = remaining.match(flagPattern)
    }

    // Remaining text
    if (remaining) {
      parts.push(
        <span key={`${lineIdx}-${keyIdx++}`} className="text-foreground/90">
          {remaining}
        </span>
      )
    }

    if (parts.length === 0) {
      return <span key={lineIdx}>{line}</span>
    }

    return <React.Fragment key={lineIdx}>{parts}</React.Fragment>
  })
}

export function CommandPreview({
  title = 'Command Preview',
  commands,
}: CommandPreviewProps) {
  const [isOpen, setIsOpen] = useState(true)
  const [copied, setCopied] = useState(false)

  // Combine all commands into a single string for copying
  const fullCommand = commands
    .map((c) => {
      const commentLine = c.comment ? `# ${c.comment}\n` : ''
      return `${commentLine}${c.command}`
    })
    .join('\n\n')

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(fullCommand)
      setCopied(true)
      toast.success('Copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Failed to copy')
    }
  }, [fullCommand])

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <Card className="overflow-hidden">
        <CollapsibleTrigger asChild>
          <CardHeader className="pb-2 cursor-pointer hover:bg-muted/30 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-muted-foreground" />
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
                {isOpen ? (
                  <ChevronDown className="w-4 h-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                )}
              </div>
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 text-xs"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0">
            <div className="rounded-lg bg-[#1e1e2e] dark:bg-[#0d0d14] border border-border/50 overflow-hidden">
              {/* Terminal header bar */}
              <div className="flex items-center gap-1.5 px-3 py-2 bg-[#2a2a3e] dark:bg-[#15151f] border-b border-border/30">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
                <span className="text-[10px] text-white/30 ml-2 font-mono">terminal</span>
              </div>
              {/* Terminal content */}
              <div className="p-4 overflow-x-auto">
                <pre className="text-xs font-mono leading-relaxed space-y-4">
                  {commands.map((cmd, idx) => (
                    <div key={idx}>
                      {cmd.comment && (
                        <div className="text-muted-foreground/50 italic text-[11px]">
                          # {cmd.comment}
                        </div>
                      )}
                      {cmd.label && !cmd.comment && (
                        <div className="text-muted-foreground/50 text-[11px] mb-0.5">
                          # {cmd.label}
                        </div>
                      )}
                      <div className="text-emerald-400/80">
                        {highlightCommand(cmd.command)}
                      </div>
                    </div>
                  ))}
                </pre>
              </div>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
