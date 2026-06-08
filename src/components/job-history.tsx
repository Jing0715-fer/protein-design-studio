'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAppStore, type Job, type JobStatus, type ToolType } from '@/lib/store'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { toast } from 'sonner'
import {
  History,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  Eye,
  EyeOff,
  Dna,
  Syringe,
  FlaskConical,
  ChevronDown,
  Download,
  RotateCcw,
  StopCircle,
  Copy,
  ArrowLeft,
} from 'lucide-react'

const statusConfig: Record<JobStatus, { label: string; icon: React.ReactNode; color: string; badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending: { label: 'Pending', icon: <Clock className="w-3 h-3" />, color: 'text-yellow-500', badgeVariant: 'outline' },
  running: { label: 'Running', icon: <Loader2 className="w-3 h-3 animate-spin" />, color: 'text-blue-500', badgeVariant: 'default' },
  completed: { label: 'Completed', icon: <CheckCircle2 className="w-3 h-3" />, color: 'text-emerald-500', badgeVariant: 'secondary' },
  failed: { label: 'Failed', icon: <XCircle className="w-3 h-3" />, color: 'text-red-500', badgeVariant: 'destructive' },
}

const typeIcons: Record<string, React.ReactNode> = {
  rfdiffusion: <Dna className="w-4 h-4" />,
  rfantibody: <Syringe className="w-4 h-4" />,
  proteinmpnn: <FlaskConical className="w-4 h-4" />,
}

type FilterType = 'all' | ToolType
type FilterStatus = 'all' | JobStatus

export function JobHistory() {
  const { jobs, setJobs, removeJob, updateJob, selectedJobId, setSelectedJobId } = useAppStore()
  const [expandedJob, setExpandedJob] = useState<string | null>(null)
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all')

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch('/api/jobs')
      if (res.ok) {
        const data = await res.json()
        setJobs(data)
      }
    } catch {
      // ignore
    }
  }, [setJobs])

  // Initial load - sync from DB
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/jobs')
        if (res.ok) {
          const data = await res.json()
          setJobs(data)
        }
      } catch {
        // ignore
      }
    }
    load()
  }, [])

  // Auto-poll for running/pending jobs (fallback for SSE)
  useEffect(() => {
    const hasActiveJobs = jobs.some((j) => j.status === 'running' || j.status === 'pending')
    if (!hasActiveJobs) return
    const interval = setInterval(() => { fetchJobs() }, 5000)
    return () => clearInterval(interval)
  }, [jobs, fetchJobs])

  const handleDeleteJob = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const res = await fetch(`/api/jobs/${id}`, { method: 'DELETE' })
      if (res.ok) {
        removeJob(id)
        if (selectedJobId === id) setSelectedJobId(null)
        toast.success('Job deleted')
      } else {
        toast.error('Failed to delete job')
      }
    } catch {
      toast.error('Failed to delete job')
    }
  }

  const handleCancelJob = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const res = await fetch(`/api/jobs/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'failed', error: 'Cancelled by user' }),
      })
      if (res.ok) {
        toast.success('Job cancelled')
        fetchJobs()
      }
    } catch {
      toast.error('Failed to cancel job')
    }
  }

  const handleRetryJob = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const res = await fetch(`/api/jobs/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending' }),
      })
      if (res.ok) {
        toast.success('Job retried')
        fetchJobs()
      }
    } catch {
      toast.error('Failed to retry job')
    }
  }

  const handleViewResults = async (job: Job, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    const newSelectedId = job.id === selectedJobId ? null : job.id
    setSelectedJobId(newSelectedId)

    // If selecting a job that has no result loaded, fetch full details
    if (newSelectedId && !job.result && job.status === 'completed') {
      try {
        const res = await fetch(`/api/jobs/${newSelectedId}`)
        if (res.ok) {
          const fullJob = await res.json()
          updateJob(newSelectedId, { result: fullJob.result })
        }
      } catch {
        // Silently fail - job list still shows basic info
      }
    }

    // Close mobile sheet if open
    const event = new CustomEvent('job-selected', { detail: { jobId: newSelectedId } })
    window.dispatchEvent(event)
  }

  const handleDeselectJob = () => {
    setSelectedJobId(null)
  }

  const handleDownloadFile = async (fileId: string, fileName: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      const res = await fetch(`/api/files/${fileId}`)
      if (res.ok) {
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = fileName
        a.click()
        URL.revokeObjectURL(url)
        toast.success('File downloaded')
      } else {
        toast.error('Download failed')
      }
    } catch {
      toast.error('Download failed')
    }
  }

  const handleClearCompleted = async () => {
    const completedJobs = jobs.filter((j) => j.status === 'completed')
    for (const job of completedJobs) {
      try {
        await fetch(`/api/jobs/${job.id}`, { method: 'DELETE' })
        removeJob(job.id)
      } catch {
        // ignore
      }
    }
    if (completedJobs.some(j => j.id === selectedJobId)) {
      setSelectedJobId(null)
    }
    toast.success(`Cleared ${completedJobs.length} completed jobs`)
  }

  const handleCopyParams = (job: Job) => {
    const paramsStr = JSON.stringify(job.params, null, 2)
    navigator.clipboard.writeText(paramsStr)
    toast.success('Parameters copied', {
      description: `${job.type} parameters copied to clipboard. Paste into the tool panel to re-configure.`,
    })
  }

  // Filter jobs
  const filteredJobs = jobs.filter((j) => {
    if (filterType !== 'all' && j.type !== filterType) return false
    if (filterStatus !== 'all' && j.status !== filterStatus) return false
    return true
  })

  return (
    <Card className="h-full flex flex-col border-0 rounded-none shadow-none">
      <CardHeader className="pb-2 shrink-0 px-3 pt-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <History className="w-4 h-4" />
          Job History
          <Badge variant="secondary" className="ml-auto text-xs">
            {jobs.length}
          </Badge>
        </CardTitle>
        {/* Deselect button when a job is selected */}
        {selectedJobId && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs w-full gap-1.5 text-muted-foreground hover:text-foreground mt-1"
            onClick={handleDeselectJob}
          >
            <ArrowLeft className="w-3 h-3" />
            Back to list (deselect)
          </Button>
        )}
        {/* Filters */}
        <div className="flex items-center gap-2 pt-1">
          <Select value={filterType} onValueChange={(v) => setFilterType(v as FilterType)}>
            <SelectTrigger className="h-6 text-[10px] flex-1">
              <SelectValue placeholder="All tools" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Tools</SelectItem>
              <SelectItem value="rfdiffusion">RFdiffusion</SelectItem>
              <SelectItem value="rfantibody">RFantibody</SelectItem>
              <SelectItem value="proteinmpnn">ProteinMPNN</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as FilterStatus)}>
            <SelectTrigger className="h-6 text-[10px] flex-1">
              <SelectValue placeholder="All status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="running">Running</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="flex-1 p-0 overflow-hidden flex flex-col min-h-0">
        {/* Clear completed */}
        {jobs.some((j) => j.status === 'completed') && (
          <div className="px-3 pt-2 pb-1 shrink-0">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[10px] w-full text-muted-foreground hover:text-foreground"
                >
                  <Trash2 className="w-3 h-3 mr-1" />
                  Clear completed
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear completed jobs?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete {jobs.filter((j) => j.status === 'completed').length} completed job(s) and their associated files. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClearCompleted} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
        <ScrollArea className="flex-1">
          {filteredJobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <History className="w-8 h-8 mb-2 opacity-50" />
              <p className="text-sm">{jobs.length === 0 ? 'No jobs yet' : 'No matching jobs'}</p>
              <p className="text-xs">Submit a job to see results here</p>
            </div>
          ) : (
            <div className="space-y-1 p-3">
              {filteredJobs.map((job) => {
                const status = statusConfig[job.status]
                const isSelected = selectedJobId === job.id
                const isExpanded = expandedJob === job.id
                return (
                  <div key={job.id} className="space-y-1">
                    <div
                      className={`w-full text-left rounded-lg border transition-all duration-200 ${
                        isSelected
                          ? 'border-primary/50 bg-primary/5 border-l-2 border-l-primary hover:scale-[1.01] hover:shadow-sm'
                          : 'border-border/50 hover:bg-muted/50 border-l-2 border-l-transparent hover:scale-[1.01] hover:shadow-sm'
                      }`}
                    >
                      {/* Main card row - restructured so Eye button is outside clickable expand area */}
                      <div className="flex items-stretch">
                        {/* Clickable expand/collapse area */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            setExpandedJob(isExpanded ? null : job.id)
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setExpandedJob(isExpanded ? null : job.id)
                            }
                          }}
                          className="flex-1 text-left p-2.5 rounded-lg cursor-pointer min-w-0"
                        >
                          <div className="flex items-start gap-2">
                            <div className="mt-0.5 text-muted-foreground">
                              {typeIcons[job.type] || <Dna className="w-4 h-4" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium truncate">
                                  {job.name || job.type}
                                </span>
                                <Badge variant={status.badgeVariant} className="text-[10px] shrink-0 flex items-center gap-1">
                                  {status.icon}
                                  {status.label}
                                </Badge>
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                {new Date(job.createdAt).toLocaleString()}
                              </div>
                              {(job.status === 'running' || job.status === 'pending') && (
                                <Progress value={job.progress} className="h-1 mt-1.5" />
                              )}
                            </div>
                          </div>
                        </div>
                        {/* Action buttons - outside clickable expand area to prevent click interference */}
                        <div className="flex items-center gap-1 shrink-0 pr-2.5 py-2.5">
                          {/* View results button - for completed/failed jobs */}
                          {(job.status === 'completed' || job.status === 'failed') && (
                            <Button
                              variant={isSelected ? 'default' : 'ghost'}
                              size="sm"
                              className="h-8 w-8 p-0 relative z-10"
                              onClick={(e) => handleViewResults(job, e)}
                              title={isSelected ? 'Deselect job' : 'View results'}
                              aria-label={isSelected ? 'Deselect job' : 'View results'}
                            >
                              {isSelected ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </Button>
                          )}
                          <ChevronDown
                            className={`w-4 h-4 text-muted-foreground transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="ml-6 mr-3 p-2.5 bg-muted/30 rounded-lg space-y-2">
                        <div className="text-xs">
                          <span className="text-muted-foreground">ID:</span>{' '}
                          <span className="font-mono">{job.id.slice(0, 12)}...</span>
                        </div>
                        {job.error && (
                          <div className="text-xs text-destructive">
                            <span className="font-medium">Error:</span> {job.error}
                          </div>
                        )}
                        {job.result && (
                          <div className="text-xs space-y-1">
                            <div className="font-medium text-muted-foreground">Results:</div>
                            {(job.result as Record<string, unknown>)?.summary && (
                              <div className="grid grid-cols-2 gap-1">
                                {Object.entries((job.result as Record<string, unknown>).summary as Record<string, unknown>).slice(0, 4).map(([key, val]) => (
                                  <div key={key} className="text-xs">
                                    <span className="text-muted-foreground">{key.replace(/([A-Z])/g, ' $1').trim()}:</span>{' '}
                                    <span className="font-medium">{typeof val === 'number' ? val.toFixed(2) : String(val)}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {job.files && job.files.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-xs font-medium text-muted-foreground">Files:</div>
                            {job.files.map((file) => (
                              <button
                                key={file.id}
                                onClick={(e) => handleDownloadFile(file.id, file.name, e)}
                                className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                              >
                                <Download className="w-3 h-3" />
                                {file.name} ({(file.size / 1024).toFixed(1)} KB)
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {job.status === 'completed' && (
                            <Button
                              variant={isSelected ? 'default' : 'outline'}
                              size="sm"
                              className="h-6 text-[11px] px-2"
                              onClick={(e) => handleViewResults(job, e)}
                            >
                              {isSelected ? <EyeOff className="w-3 h-3 mr-1" /> : <Eye className="w-3 h-3 mr-1" />}
                              {isSelected ? 'Deselect' : 'View'}
                            </Button>
                          )}
                          {(job.status === 'running' || job.status === 'pending') && (
                            <Button variant="outline" size="sm" className="h-6 text-[11px] px-2 text-destructive" onClick={(e) => handleCancelJob(job.id, e)}>
                              <StopCircle className="w-3 h-3 mr-1" />Cancel
                            </Button>
                          )}
                          {job.status === 'failed' && (
                            <Button variant="outline" size="sm" className="h-6 text-[11px] px-2" onClick={(e) => handleRetryJob(job.id, e)}>
                              <RotateCcw className="w-3 h-3 mr-1" />Retry
                            </Button>
                          )}
                          {job.params && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-6 text-[11px] px-2"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleCopyParams(job)
                              }}
                              title="Copy job parameters to clipboard for re-use"
                            >
                              <Copy className="w-3 h-3 mr-1" />Params
                            </Button>
                          )}
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-6 text-[11px] px-2 text-destructive hover:text-destructive" onClick={(e) => e.stopPropagation()}>
                                <Trash2 className="w-3 h-3 mr-1" />Delete
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete this job?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will permanently delete &ldquo;{job.name || job.type}&rdquo; and all associated files.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={(e) => handleDeleteJob(job.id, e)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
