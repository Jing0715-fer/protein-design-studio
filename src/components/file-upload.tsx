'use client'

import React, { useCallback } from 'react'
import { useAppStore, type UploadedFile, type ToolType } from '@/lib/store'
import { DemoSelector } from '@/components/demo-selector'
import { validatePDBContent } from '@/hooks/use-job-submit'
import { toast } from 'sonner'
import { Upload, FileText, X, Beaker, AlertTriangle, CheckCircle2, History, ChevronDown, File } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'

interface FileUploadProps {
  tool: ToolType
  accept?: string
  label?: string
  description?: string
  multiple?: boolean
  slot?: string // Optional slot to differentiate files for the same tool (e.g., 'target', 'framework')
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function FileUpload({
  tool,
  accept = '.pdb,.pdb.gz',
  label = 'Upload PDB File',
  description = 'Drag & drop or click to upload',
  multiple = false,
  slot,
}: FileUploadProps) {
  const { uploadedFiles, addUploadedFile, removeUploadedFile, pipelineLink, jobs } = useAppStore()
  // Filter files by slot if provided, otherwise show all files for the tool
  const files = slot
    ? uploadedFiles[tool].filter((f) => f.slot === slot)
    : uploadedFiles[tool]
  const [isDragging, setIsDragging] = React.useState(false)
  const [dragCounter, setDragCounter] = React.useState(0)
  const [validationErrors, setValidationErrors] = React.useState<Record<string, string>>({})

  // Check if pipeline link provides a file for this tool
  const hasPipelineInput = pipelineLink && pipelineLink.sourceType !== tool

  // Get completed jobs with PDB results that can be used as input
  const completedJobsWithResults = jobs.filter((j) => {
    if (j.status !== 'completed') return false
    const result = j.result as Record<string, unknown> | null | undefined
    return result?.pdbContent
  })

  const handleFiles = useCallback(
    (fileList: FileList) => {
      Array.from(fileList).forEach((file) => {
        // Validate file size (max 50MB)
        if (file.size > 50 * 1024 * 1024) {
          toast.error('File too large', { description: `${file.name} exceeds 50MB limit` })
          return
        }
        // Validate file extension
        const ext = file.name.split('.').pop()?.toLowerCase()
        if (ext !== 'pdb' && ext !== 'gz') {
          toast.error('Invalid file type', { description: `Please upload a .pdb or .pdb.gz file, got .${ext}` })
          return
        }

        const reader = new FileReader()
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1]

          // Validate PDB content for .pdb files
          if (ext === 'pdb' && base64) {
            try {
              const decoded = atob(base64)
              const validationError = validatePDBContent(decoded)
              if (validationError) {
                setValidationErrors((prev) => ({ ...prev, [file.name]: validationError }))
                toast.error('Invalid PDB file', { description: `${file.name}: ${validationError}` })
              } else {
                setValidationErrors((prev) => {
                  const next = { ...prev }
                  delete next[file.name]
                  return next
                })
              }
            } catch {
              // Can't decode - still add it, might be valid
            }
          }

          addUploadedFile(tool, {
            name: file.name,
            content: base64,
            size: file.size,
            slot,
          })
        }
        reader.readAsDataURL(file)
      })
    },
    [tool, addUploadedFile, slot]
  )

  const handleUseJobResult = useCallback((jobId: string) => {
    const job = jobs.find((j) => j.id === jobId)
    if (!job) return

    const result = job.result as Record<string, unknown> | null | undefined
    if (!result?.pdbContent) return

    const pdbContent = result.pdbContent as string
    // Encode PDB content to base64
    const pdbBase64 = btoa(unescape(encodeURIComponent(pdbContent)))

    const fileName = `result_${job.name || job.type}_${job.id.slice(0, 8)}.pdb`

    addUploadedFile(tool, {
      name: fileName,
      content: pdbBase64,
      size: pdbContent.length,
      slot,
    })

    toast.success('Previous result loaded', {
      description: `Using output from "${job.name || job.type}" as input`,
    })
  }, [jobs, tool, addUploadedFile, slot])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)
      setDragCounter(0)
      handleFiles(e.dataTransfer.files)
    },
    [handleFiles]
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragCounter((c) => c + 1)
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragCounter((c) => {
      const next = c - 1
      if (next === 0) setIsDragging(false)
      return next
    })
  }, [])

  const toolIconMap: Record<string, React.ReactNode> = {
    rfdiffusion: '🧬',
    rfantibody: '💉',
    proteinmpnn: '🧪',
  }

  const hasError = Object.keys(validationErrors).length > 0

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground">{label}</label>
        <div className="flex items-center gap-1">
          {/* Previous Results Selector */}
          {completedJobsWithResults.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                  <History className="w-3.5 h-3.5" />
                  Use Previous
                  <ChevronDown className="w-3 h-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-80">
                <DropdownMenuLabel className="text-xs">
                  Use output from a previous job as input
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {completedJobsWithResults.map((job) => {
                  const result = job.result as Record<string, unknown> | null | undefined
                  const summary = result?.summary as Record<string, unknown> | undefined
                  return (
                    <DropdownMenuItem
                      key={job.id}
                      onClick={() => handleUseJobResult(job.id)}
                      className="flex flex-col items-start gap-0.5 py-2"
                    >
                      <div className="flex items-center gap-2 w-full">
                        <span className="text-base">{toolIconMap[job.type] || '📄'}</span>
                        <span className="text-sm font-medium truncate flex-1">
                          {job.name || job.type}
                        </span>
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {job.type}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground ml-7">
                        {new Date(job.createdAt).toLocaleDateString()} ·{' '}
                        {summary
                          ? Object.entries(summary).slice(0, 2).map(([k, v]) =>
                              `${k.replace(/([A-Z])/g, ' $1').trim()}: ${typeof v === 'number' ? v.toFixed(1) : String(v)}`
                            ).join(', ')
                          : 'Completed'
                        }
                      </div>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <DemoSelector tool={tool} slot={slot} />
        </div>
      </div>

      {/* Pipeline source indicator */}
      {hasPipelineInput && (
        <div className="flex items-center gap-2 p-2 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-xs">
          <Beaker className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="text-emerald-700 dark:text-emerald-400">
            Input from pipeline: <strong>{pipelineLink.sourceJobName}</strong>
          </span>
        </div>
      )}

      {/* Drop zone - enhanced visual feedback */}
      <div
        role="button"
        tabIndex={0}
        aria-label={label || 'Upload file'}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        className={`relative border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all duration-200 ${
          isDragging
            ? 'border-primary bg-primary/10 scale-[1.02] shadow-lg shadow-primary/10'
            : hasError
              ? 'border-destructive/50 bg-destructive/5'
              : 'border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/20'
        }`}
        onClick={() => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = accept
          input.multiple = multiple
          input.onchange = (e) => {
            const target = e.target as HTMLInputElement
            if (target.files) handleFiles(target.files)
          }
          input.click()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            const input = document.createElement('input')
            input.type = 'file'
            input.accept = accept
            input.multiple = multiple
            input.onchange = (ev) => {
              const target = ev.target as HTMLInputElement
              if (target.files) handleFiles(target.files)
            }
            input.click()
          }
        }}
      >
        <div className="flex flex-col items-center gap-2">
          <div className={`transition-all duration-200 ${isDragging ? 'scale-125 text-primary' : ''}`}>
            <Upload className={`w-8 h-8 ${isDragging ? 'text-primary' : 'text-muted-foreground'}`} />
          </div>
          <p className={`text-sm ${isDragging ? 'text-primary font-medium' : 'text-muted-foreground'}`}>
            {isDragging ? 'Drop file here' : description}
          </p>
          <p className="text-xs text-muted-foreground/60">Supports: {accept}</p>
          {isDragging && (
            <div className="absolute inset-0 rounded-lg border-2 border-primary bg-primary/5 pointer-events-none animate-pulse" />
          )}
        </div>
      </div>

      {/* Inline validation errors (not tied to a specific file) */}
      {hasError && (
        <div className="animate-in slide-in-from-top-2 duration-200">
          {Object.entries(validationErrors).map(([fileName, error]) => (
            <div
              key={`error-${fileName}`}
              className="flex items-start gap-2 p-2 rounded-md bg-destructive/10 border border-destructive/20 text-xs text-destructive"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>
                <span className="font-medium">{fileName}</span>: {error}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Uploaded files list - with animation */}
      {files.length > 0 && (
        <div className="space-y-1.5">
          {files.map((file, idx) => (
            <div
              key={file.name}
              className="animate-in slide-in-from-left-2 duration-200"
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <div
                className={`flex items-center justify-between gap-2 p-2.5 rounded-lg text-sm transition-colors ${
                  validationErrors[file.name]
                    ? 'bg-destructive/10 border border-destructive/20'
                    : file.name.startsWith('pipeline_') || file.name.startsWith('result_')
                      ? 'bg-emerald-500/5 border border-emerald-500/20'
                      : 'bg-muted/50 hover:bg-muted/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {/* File icon */}
                  <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                    validationErrors[file.name]
                      ? 'bg-destructive/10'
                      : file.name.startsWith('pipeline_') || file.name.startsWith('result_')
                        ? 'bg-emerald-500/10'
                        : 'bg-background'
                  }`}>
                    <File className={`w-4 h-4 ${
                      validationErrors[file.name]
                        ? 'text-destructive'
                        : 'text-muted-foreground'
                    }`} />
                  </div>
                  {/* File name and size */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {validationErrors[file.name] ? (
                        <AlertTriangle className="w-3 h-3 text-destructive shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                      )}
                      <span className="truncate text-sm font-medium">{file.name}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-muted-foreground">
                        {formatFileSize(file.size)}
                      </span>
                      {validationErrors[file.name] && (
                        <span className="text-xs text-destructive">
                          {validationErrors[file.name]}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {/* Remove button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    removeUploadedFile(tool, file.name)
                    setValidationErrors((prev) => {
                      const next = { ...prev }
                      delete next[file.name]
                      return next
                    })
                  }}
                  className="shrink-0 p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all"
                  title="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
