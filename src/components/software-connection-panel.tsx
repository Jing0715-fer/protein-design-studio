'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Settings2,
  Plus,
  Trash2,
  Play,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Search,
  ChevronDown,
  ChevronUp,
  Folder,
  Terminal,
  Beaker,
  Dna,
  FlaskConical,
  Download,
  Star,
  MoreVertical,
  Wifi,
  WifiOff,
  Zap,
  Eye,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from '@/components/ui/dialog'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SoftwareConnection {
  id: string
  toolType: string
  name: string
  executablePath: string | null
  condaEnv: string | null
  pythonPath: string | null
  modelDir: string | null
  workingDir: string | null
  extraArgs: string | null
  status: string
  statusMessage: string | null
  lastChecked: string | null
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

interface DetectedSoftware {
  toolType: string
  name: string
  executablePath: string | null
  condaEnv: string | null
  pythonPath: string | null
  modelDir: string | null
  confidence: 'high' | 'medium' | 'low'
  source: string
}

// ---------------------------------------------------------------------------
// Tool config
// ---------------------------------------------------------------------------

const TOOL_CONFIG = {
  rfdiffusion: {
    label: 'RFdiffusion',
    icon: Beaker,
    color: 'emerald',
    description: 'De novo protein backbone generation using diffusion models',
    typicalPaths: ['/opt/RFdiffusion', '~/RFdiffusion'],
    typicalCondaEnvs: ['rfdiffusion', 'rf_diffusion'],
    typicalEntryPoints: ['run_inference.py'],
  },
  rfantibody: {
    label: 'RFantibody',
    icon: FlaskConical,
    color: 'teal',
    description: 'Antibody design pipeline (RFdiffusion → ProteinMPNN → RF2)',
    typicalPaths: ['/opt/RFantibody', '~/RFantibody'],
    typicalCondaEnvs: ['rfantibody', 'rf_antibody'],
    typicalEntryPoints: ['run_antibody_design.py'],
  },
  proteinmpnn: {
    label: 'ProteinMPNN',
    icon: Dna,
    color: 'cyan',
    description: 'Protein sequence design using neural networks',
    typicalPaths: ['/opt/ProteinMPNN', '~/ProteinMPNN'],
    typicalCondaEnvs: ['proteinmpnn', 'protein_mpnn'],
    typicalEntryPoints: ['protein_mpnn_run.py'],
  },
} as const

type ToolType = keyof typeof TOOL_CONFIG

// ---------------------------------------------------------------------------
// Explicit class maps (avoids Tailwind purge issues with dynamic classes)
// ---------------------------------------------------------------------------

const toolTypeActiveClasses: Record<string, string> = {
  rfdiffusion: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30',
  rfantibody: 'bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-500/30',
  proteinmpnn: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30',
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

function getStatusIcon(status: string) {
  switch (status) {
    case 'available':
      return <CheckCircle2 className="w-4 h-4 text-emerald-500" />
    case 'unavailable':
      return <XCircle className="w-4 h-4 text-red-500" />
    case 'checking':
      return <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
    default:
      return <AlertCircle className="w-4 h-4 text-muted-foreground" />
  }
}

function getStatusBadge(status: string) {
  const variants: Record<string, { label: string; className: string }> = {
    available: { label: 'Available', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20' },
    unavailable: { label: 'Unavailable', className: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20' },
    checking: { label: 'Checking...', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20' },
    untested: { label: 'Untested', className: 'bg-muted/50 text-muted-foreground border-muted' },
  }
  const v = variants[status] || variants.untested
  return <Badge variant="outline" className={`text-xs ${v.className}`}>{v.label}</Badge>
}

function getConfidenceBadge(confidence: string) {
  const variants: Record<string, { label: string; className: string }> = {
    high: { label: 'High', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
    medium: { label: 'Medium', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
    low: { label: 'Low', className: 'bg-red-500/10 text-red-700 dark:text-red-400' },
  }
  const v = variants[confidence] || variants.low
  return <Badge variant="outline" className={`text-xs ${v.className}`}>{v.label}</Badge>
}

function getToolAccentClass(toolType: string): string {
  switch (toolType) {
    case 'rfdiffusion': return 'border-l-emerald-500 dark:border-l-emerald-400'
    case 'rfantibody': return 'border-l-teal-500 dark:border-l-teal-400'
    case 'proteinmpnn': return 'border-l-cyan-500 dark:border-l-cyan-400'
    default: return ''
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function SoftwareConnectionPanel() {
  const [connections, setConnections] = useState<SoftwareConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [detecting, setDetecting] = useState(false)
  const [detected, setDetected] = useState<DetectedSoftware[]>([])
  const [showDetectResults, setShowDetectResults] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [editingConnection, setEditingConnection] = useState<SoftwareConnection | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())

  // Form state
  const [formToolType, setFormToolType] = useState<ToolType>('rfdiffusion')
  const [formName, setFormName] = useState('')
  const [formExecutablePath, setFormExecutablePath] = useState('')
  const [formCondaEnv, setFormCondaEnv] = useState('')
  const [formPythonPath, setFormPythonPath] = useState('')
  const [formModelDir, setFormModelDir] = useState('')
  const [formWorkingDir, setFormWorkingDir] = useState('')
  const [formIsDefault, setFormIsDefault] = useState(false)

  // Fetch connections
  const fetchConnections = useCallback(async () => {
    try {
      const res = await fetch('/api/connections')
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setConnections(data)
    } catch (err) {
      toast.error('Failed to load connections')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchConnections()
  }, [fetchConnections])

  // Auto-detect
  const handleDetect = async () => {
    setDetecting(true)
    setShowDetectResults(true)
    try {
      const res = await fetch('/api/connections/detect')
      if (!res.ok) throw new Error('Failed to detect')
      const data = await res.json()
      setDetected(data.detected || [])
      if (data.newDiscoveries?.length === 0) {
        toast.info('No new software found', { description: 'All detected software is already configured.' })
      } else if (data.newDiscoveries?.length > 0) {
        toast.success(`${data.newDiscoveries.length} new software found`, { description: 'Review the detected software and add them to your connections.' })
      }
    } catch {
      toast.error('Detection failed', { description: 'Could not scan for software. Check permissions.' })
    } finally {
      setDetecting(false)
    }
  }

  // Add detected software as connection
  const handleAddDetected = async (sw: DetectedSoftware) => {
    try {
      const res = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolType: sw.toolType,
          name: sw.name,
          executablePath: sw.executablePath,
          condaEnv: sw.condaEnv,
          pythonPath: sw.pythonPath,
          modelDir: sw.modelDir,
          isDefault: false,
        }),
      })
      if (!res.ok) throw new Error('Failed to add')
      await fetchConnections()
      toast.success('Connection added', { description: `${sw.name} has been added.` })
    } catch {
      toast.error('Failed to add connection')
    }
  }

  // Add all detected
  const handleAddAllDetected = async () => {
    const toAdd = detected
    for (const sw of toAdd) {
      try {
        await fetch('/api/connections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toolType: sw.toolType,
            name: sw.name,
            executablePath: sw.executablePath,
            condaEnv: sw.condaEnv,
            pythonPath: sw.pythonPath,
            modelDir: sw.modelDir,
            isDefault: false,
          }),
        })
      } catch {
        // Continue with others
      }
    }
    await fetchConnections()
    toast.success('Connections added', { description: `${toAdd.length} connections have been added.` })
  }

  // Test connection
  const handleTest = async (id: string) => {
    try {
      // Optimistically update UI
      setConnections(prev => prev.map(c =>
        c.id === id ? { ...c, status: 'checking', statusMessage: 'Testing connection...' } : c
      ))

      const res = await fetch('/api/connections/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      if (!res.ok) throw new Error('Failed to test')
      const result = await res.json()

      await fetchConnections()
      if (result.available) {
        toast.success('Connection available', { description: 'Software is ready to use.' })
      } else {
        toast.error('Connection unavailable', { description: result.message?.split('\n')[0] || 'Check your settings.' })
      }
    } catch {
      await fetchConnections()
      toast.error('Test failed', { description: 'Could not test connection.' })
    }
  }

  // Test all connections
  const handleTestAll = async () => {
    for (const conn of connections) {
      await handleTest(conn.id)
    }
  }

  // Delete connection
  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/connections?id=${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to delete')
      await fetchConnections()
      toast.success('Connection deleted')
    } catch {
      toast.error('Failed to delete connection')
    }
  }

  // Set as default
  const handleSetDefault = async (id: string, toolType: string) => {
    try {
      const res = await fetch('/api/connections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, toolType, isDefault: true }),
      })
      if (!res.ok) throw new Error('Failed to update')
      await fetchConnections()
      toast.success('Default connection updated')
    } catch {
      toast.error('Failed to update default')
    }
  }

  // Save connection (create or update)
  const handleSave = async () => {
    try {
      const payload = {
        toolType: formToolType,
        name: formName || `${TOOL_CONFIG[formToolType].label} Connection`,
        executablePath: formExecutablePath || null,
        condaEnv: formCondaEnv || null,
        pythonPath: formPythonPath || null,
        modelDir: formModelDir || null,
        workingDir: formWorkingDir || null,
        isDefault: formIsDefault,
      }

      if (editingConnection) {
        const res = await fetch('/api/connections', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editingConnection.id, ...payload }),
        })
        if (!res.ok) throw new Error('Failed to update')
        toast.success('Connection updated')
      } else {
        const res = await fetch('/api/connections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        })
        if (!res.ok) throw new Error('Failed to create')
        toast.success('Connection created')
      }

      setAddDialogOpen(false)
      setEditingConnection(null)
      resetForm()
      await fetchConnections()
    } catch {
      toast.error('Failed to save connection')
    }
  }

  // Open edit dialog
  const handleEdit = (conn: SoftwareConnection) => {
    setEditingConnection(conn)
    setFormToolType(conn.toolType as ToolType)
    setFormName(conn.name)
    setFormExecutablePath(conn.executablePath || '')
    setFormCondaEnv(conn.condaEnv || '')
    setFormPythonPath(conn.pythonPath || '')
    setFormModelDir(conn.modelDir || '')
    setFormWorkingDir(conn.workingDir || '')
    setFormIsDefault(conn.isDefault)
    setAddDialogOpen(true)
  }

  // Reset form
  const resetForm = () => {
    setFormToolType('rfdiffusion')
    setFormName('')
    setFormExecutablePath('')
    setFormCondaEnv('')
    setFormPythonPath('')
    setFormModelDir('')
    setFormWorkingDir('')
    setFormIsDefault(false)
  }

  // Toggle expand
  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Group connections by tool type
  const grouped = connections.reduce<Record<string, SoftwareConnection[]>>((acc, conn) => {
    const key = conn.toolType
    if (!acc[key]) acc[key] = []
    acc[key].push(conn)
    return acc
  }, {})

  // Count available connections
  const availableCount = connections.filter(c => c.status === 'available').length
  const totalConnections = connections.length

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Settings2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold">Software Connections</h3>
          </div>
          <Badge variant="outline" className="text-xs">
            {availableCount}/{totalConnections} available
          </Badge>
        </div>
        <div className="flex items-center gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={handleTestAll}>
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Test all connections</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 px-2" onClick={handleDetect} disabled={detecting}>
                {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>Auto-detect software</TooltipContent>
          </Tooltip>
          <Dialog open={addDialogOpen} onOpenChange={(open) => {
            setAddDialogOpen(open)
            if (!open) { setEditingConnection(null); resetForm() }
          }}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 px-2 gap-1">
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Add</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {editingConnection ? (
                    <><Settings2 className="w-4 h-4 text-emerald-600" /> Edit Connection</>
                  ) : (
                    <><Plus className="w-4 h-4 text-emerald-600" /> Add Connection</>
                  )}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                {/* Tool Type Selection */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Tool Type</Label>
                  <div className="flex gap-1.5">
                    {(Object.keys(TOOL_CONFIG) as ToolType[]).map(tool => {
                      const cfg = TOOL_CONFIG[tool]
                      const Icon = cfg.icon
                      const isActive = formToolType === tool
                      return (
                        <button
                          key={tool}
                          type="button"
                          onClick={() => setFormToolType(tool)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all
                            ${isActive
                              ? toolTypeActiveClasses[tool] || ''
                              : 'bg-muted/30 text-muted-foreground border border-transparent hover:bg-muted/50'
                            }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {cfg.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Name */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Connection Name</Label>
                  <Input
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder={`${TOOL_CONFIG[formToolType].label} Connection`}
                    className="h-8 text-sm"
                  />
                </div>

                <Separator />

                {/* Executable Path */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium flex items-center gap-1">
                    <Terminal className="w-3 h-3" />
                    Executable / Script Path
                  </Label>
                  <Input
                    value={formExecutablePath}
                    onChange={e => setFormExecutablePath(e.target.value)}
                    placeholder="/opt/RFdiffusion/run_inference.py"
                    className="h-8 text-sm font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground">Path to the main inference script or executable</p>
                </div>

                {/* Python Path */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Python Interpreter Path</Label>
                  <Input
                    value={formPythonPath}
                    onChange={e => setFormPythonPath(e.target.value)}
                    placeholder="/home/user/miniconda3/envs/rfdiffusion/bin/python"
                    className="h-8 text-sm font-mono text-xs"
                  />
                  <p className="text-xs text-muted-foreground">Leave empty to use system python3</p>
                </div>

                {/* Conda Environment */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Conda Environment Name</Label>
                  <Input
                    value={formCondaEnv}
                    onChange={e => setFormCondaEnv(e.target.value)}
                    placeholder="rfdiffusion"
                    className="h-8 text-sm"
                  />
                </div>

                {/* Model Directory */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium flex items-center gap-1">
                    <Folder className="w-3 h-3" />
                    Model Checkpoints Directory
                  </Label>
                  <Input
                    value={formModelDir}
                    onChange={e => setFormModelDir(e.target.value)}
                    placeholder="/opt/RFdiffusion/models"
                    className="h-8 text-sm font-mono text-xs"
                  />
                </div>

                {/* Working Directory */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Working Directory</Label>
                  <Input
                    value={formWorkingDir}
                    onChange={e => setFormWorkingDir(e.target.value)}
                    placeholder="/tmp/rfdiffusion_output"
                    className="h-8 text-sm font-mono text-xs"
                  />
                </div>

                {/* Default Toggle */}
                <div className="flex items-center gap-2">
                  <Switch checked={formIsDefault} onCheckedChange={setFormIsDefault} />
                  <Label className="text-xs font-medium">Set as default for this tool</Label>
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline" size="sm">Cancel</Button>
                </DialogClose>
                <Button size="sm" onClick={handleSave} className="gap-1">
                  {editingConnection ? 'Save Changes' : 'Add Connection'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Auto-Detect Results */}
      {showDetectResults && (
        <Card className="border-dashed">
          <CardHeader className="py-2 px-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-medium flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-emerald-600" />
                Auto-Detection Results
              </CardTitle>
              <div className="flex items-center gap-1.5">
                {detected.length > 0 && (
                  <Button variant="outline" size="sm" className="h-6 text-xs gap-1" onClick={handleAddAllDetected}>
                    <Download className="w-3 h-3" />
                    Add All
                  </Button>
                )}
                <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => setShowDetectResults(false)}>
                  ×
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-2 px-3">
            {detecting ? (
              <div className="flex items-center gap-2 py-3">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                <span className="text-xs text-muted-foreground">Scanning system for installed software...</span>
              </div>
            ) : detected.length === 0 ? (
              <div className="py-3 text-center">
                <WifiOff className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                <p className="text-xs text-muted-foreground">No software detected on this system.</p>
                <p className="text-xs text-muted-foreground mt-1">Try adding connections manually.</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {detected.map((sw, i) => {
                  const cfg = TOOL_CONFIG[sw.toolType as ToolType]
                  const Icon = cfg?.icon || Beaker
                  return (
                    <div key={i} className="flex items-center justify-between p-2 rounded-md bg-muted/20 hover:bg-muted/30 transition-colors">
                      <div className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-xs font-medium">{sw.name}</p>
                          <p className="text-[10px] text-muted-foreground">{sw.source}</p>
                        </div>
                        {getConfidenceBadge(sw.confidence)}
                      </div>
                      <Button variant="ghost" size="sm" className="h-6 text-xs gap-1" onClick={() => handleAddDetected(sw)}>
                        <Plus className="w-3 h-3" />
                        Add
                      </Button>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Connections List */}
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
        </div>
      ) : connections.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-6 text-center">
            <WifiOff className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <h4 className="text-sm font-medium mb-1">No connections configured</h4>
            <p className="text-xs text-muted-foreground mb-3">
              Connect to locally installed RFdiffusion, RFantibody, or ProteinMPNN to run real computations.
            </p>
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" className="gap-1" onClick={handleDetect} disabled={detecting}>
                <Search className="w-3.5 h-3.5" />
                Auto-Detect
              </Button>
              <Button size="sm" className="gap-1" onClick={() => { resetForm(); setAddDialogOpen(true) }}>
                <Plus className="w-3.5 h-3.5" />
                Add Manually
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <ScrollArea className="max-h-[400px]">
          <div className="space-y-3 pr-2">
            {Object.entries(TOOL_CONFIG).map(([toolType, cfg]) => {
              const toolConns = grouped[toolType] || []
              const Icon = cfg.icon
              const hasAvailable = toolConns.some(c => c.status === 'available')
              return (
                <div key={toolType}>
                  {/* Tool Section Header */}
                  <div className="flex items-center gap-2 mb-1.5">
                    <Icon className={`w-3.5 h-3.5 ${hasAvailable ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                    <span className="text-xs font-semibold">{cfg.label}</span>
                    {hasAvailable ? (
                      <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20">
                        <Wifi className="w-2.5 h-2.5 mr-0.5" /> Connected
                      </Badge>
                    ) : toolConns.length > 0 ? (
                      <Badge variant="outline" className="text-[10px] bg-muted/50 text-muted-foreground">
                        <WifiOff className="w-2.5 h-2.5 mr-0.5" /> Not Connected
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] bg-muted/50 text-muted-foreground">
                        Not Configured
                      </Badge>
                    )}
                    <span className="text-[10px] text-muted-foreground ml-auto">{cfg.description}</span>
                  </div>

                  {toolConns.length === 0 ? (
                    <div className="pl-5 py-1.5 text-xs text-muted-foreground italic">
                      No connections configured for {cfg.label}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {toolConns.map(conn => {
                        const isExpanded = expandedIds.has(conn.id)
                        return (
                          <Collapsible key={conn.id} open={isExpanded} onOpenChange={() => toggleExpand(conn.id)}>
                            <div className={`flex items-stretch rounded-md border border-l-[3px] ${getToolAccentClass(conn.toolType)} bg-card hover:bg-muted/10 transition-colors`}>
                              {/* Main row */}
                              <div className="flex-1 px-3 py-2">
                                <CollapsibleTrigger asChild>
                                  <div className="flex items-center gap-2 cursor-pointer">
                                    {getStatusIcon(conn.status)}
                                    <span className="text-xs font-medium">{conn.name}</span>
                                    {conn.isDefault && (
                                      <Badge variant="outline" className="text-[10px] bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20">
                                        <Star className="w-2.5 h-2.5 mr-0.5" /> Default
                                      </Badge>
                                    )}
                                    {getStatusBadge(conn.status)}
                                    <div className="ml-auto">
                                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
                                    </div>
                                  </div>
                                </CollapsibleTrigger>
                              </div>

                              {/* Action buttons */}
                              <div className="flex items-center gap-0.5 pr-2">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleTest(conn.id)}>
                                      <Play className="w-3 h-3" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Test connection</TooltipContent>
                                </Tooltip>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                                      <MoreVertical className="w-3 h-3" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => handleEdit(conn)}>
                                      <Settings2 className="w-3.5 h-3.5 mr-2" /> Edit
                                    </DropdownMenuItem>
                                    {!conn.isDefault && (
                                      <DropdownMenuItem onClick={() => handleSetDefault(conn.id, conn.toolType)}>
                                        <Star className="w-3.5 h-3.5 mr-2" /> Set as Default
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem onClick={() => handleDelete(conn.id)} className="text-red-600">
                                      <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>

                            {/* Expanded Details */}
                            <CollapsibleContent>
                              <div className="ml-6 mt-1 p-2.5 rounded-md bg-muted/10 border text-xs space-y-1.5">
                                {/* Status Message */}
                                {conn.statusMessage && (
                                  <div className="p-2 rounded bg-muted/20 font-mono text-[10px] whitespace-pre-wrap leading-relaxed">
                                    {conn.statusMessage}
                                  </div>
                                )}

                                {/* Connection Details Grid */}
                                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                  {conn.executablePath && (
                                    <div>
                                      <span className="text-muted-foreground">Executable:</span>{' '}
                                      <code className="text-[10px] bg-muted/30 px-1 rounded">{conn.executablePath}</code>
                                    </div>
                                  )}
                                  {conn.pythonPath && (
                                    <div>
                                      <span className="text-muted-foreground">Python:</span>{' '}
                                      <code className="text-[10px] bg-muted/30 px-1 rounded">{conn.pythonPath}</code>
                                    </div>
                                  )}
                                  {conn.condaEnv && (
                                    <div>
                                      <span className="text-muted-foreground">Conda Env:</span>{' '}
                                      <code className="text-[10px] bg-muted/30 px-1 rounded">{conn.condaEnv}</code>
                                    </div>
                                  )}
                                  {conn.modelDir && (
                                    <div>
                                      <span className="text-muted-foreground">Models:</span>{' '}
                                      <code className="text-[10px] bg-muted/30 px-1 rounded">{conn.modelDir}</code>
                                    </div>
                                  )}
                                  {conn.workingDir && (
                                    <div>
                                      <span className="text-muted-foreground">Working Dir:</span>{' '}
                                      <code className="text-[10px] bg-muted/30 px-1 rounded">{conn.workingDir}</code>
                                    </div>
                                  )}
                                </div>

                                {/* Last Checked */}
                                {conn.lastChecked && (
                                  <div className="text-[10px] text-muted-foreground">
                                    Last checked: {new Date(conn.lastChecked).toLocaleString()}
                                  </div>
                                )}
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </ScrollArea>
      )}

      {/* Quick Status Summary */}
      {connections.length > 0 && (
        <div className="flex items-center gap-3 pt-1 border-t text-[10px] text-muted-foreground">
          <div className="flex items-center gap-1">
            <Zap className="w-3 h-3" />
            <span>{availableCount} of {totalConnections} connections available</span>
          </div>
          <div className="flex items-center gap-1.5">
            {(Object.keys(TOOL_CONFIG) as ToolType[]).map(tool => {
              const cfg = TOOL_CONFIG[tool]
              const hasAvail = (grouped[tool] || []).some(c => c.status === 'available')
              const Icon = cfg.icon
              return (
                <div key={tool} className="flex items-center gap-0.5">
                  <Icon className={`w-2.5 h-2.5 ${hasAvail ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                  <span className={hasAvail ? 'text-emerald-600 dark:text-emerald-400' : ''}>{cfg.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
