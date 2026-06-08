'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import { AlertTriangle, RotateCw, Dna } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ProteinViewerProps {
  pdbData?: string // raw PDB content or base64
  pdbUrl?: string // URL to fetch PDB
  title?: string
  height?: string
  style?: string // cartoon, stick, sphere, line, mixed
  colorScheme?: string // chain, ss, spectrum
  label?: string
}

type ViewerInstance = {
  addModel: (data: string, format: string) => number
  setStyle: (sel: Record<string, unknown>, style: Record<string, unknown>) => void
  zoomTo: (sel?: Record<string, unknown>) => void
  render: () => void
  zoom: (factor: number, duration: number) => void
  addLabel: (text: string, options: Record<string, unknown>) => void
  clear: () => void
  addSurface: (sel: Record<string, unknown>, style: Record<string, unknown>) => void
  getModel: (i: number) => Record<string, unknown> | null
  getNumModels: () => number
} | null

// Chain color palette for chain-based coloring
const CHAIN_COLORS = [
  '#e74c3c', '#3498db', '#2ecc71', '#f39c12',
  '#9b59b6', '#1abc9c', '#e67e22', '#34495e',
  '#16a085', '#c0392b', '#2980b9', '#27ae60',
  '#d35400', '#8e44ad', '#f1c40f', '#7f8c8d',
]

// Get a color for a chain by index
function getChainColor(chainIndex: number): string {
  return CHAIN_COLORS[chainIndex % CHAIN_COLORS.length]
}

export function ProteinViewer({
  pdbData,
  pdbUrl,
  title = '3D Structure Viewer',
  height = '400px',
  style = 'cartoon',
  colorScheme = 'chain',
  label,
}: ProteinViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<ViewerInstance>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scriptLoaded, setScriptLoaded] = useState(false)
  const pdbDataRef = useRef<string | undefined>(undefined)
  const styleRef = useRef(style)
  const colorSchemeRef = useRef(colorScheme)
  const modelLoadedRef = useRef(false)

  // Keep refs in sync
  pdbDataRef.current = pdbData
  styleRef.current = style
  colorSchemeRef.current = colorScheme

  // Apply style to the existing viewer without recreating it
  const applyStyle = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer || !modelLoadedRef.current) return

    const currentStyle = styleRef.current
    const currentColorScheme = colorSchemeRef.current

    // Reset style
    if (currentColorScheme === 'chain') {
      // Color each chain a different color using 3Dmol.js API
      try {
        const model = viewer.getModel(0)
        if (model) {
          const atoms = model.selectedAtoms({})
          if (atoms && atoms.length > 0) {
            // Get unique chains
            const chains = [...new Set(atoms.map((a: Record<string, unknown>) => a.chain as string))]

            // Apply per-chain coloring
            chains.forEach((chain: string, idx: number) => {
              const color = getChainColor(idx)
              if (currentStyle === 'cartoon') {
                viewer.setStyle({ chain }, { cartoon: { color } })
              } else if (currentStyle === 'stick') {
                viewer.setStyle({ chain }, { stick: { color } })
              } else if (currentStyle === 'sphere') {
                viewer.setStyle({ chain }, { sphere: { scale: 0.5, color } })
              } else if (currentStyle === 'line') {
                viewer.setStyle({ chain }, { line: { color } })
              } else {
                // mixed
                viewer.setStyle({ chain }, { cartoon: { color }, stick: { radius: 0.1, color } })
              }
            })
          }
        }
      } catch (e) {
        // Fallback to spectrum if chain coloring fails
        viewer.setStyle({}, { cartoon: { color: 'spectrum' } })
      }
    } else if (currentColorScheme === 'ss') {
      // Secondary structure coloring
      if (currentStyle === 'cartoon' || currentStyle === 'mixed') {
        const baseStyle = currentStyle === 'mixed' ? { stick: { radius: 0.1 } } : {}
        viewer.setStyle({ ss: 'h' }, { cartoon: { color: '#e74c3c' }, ...baseStyle })
        viewer.setStyle({ ss: 's' }, { cartoon: { color: '#3498db' }, ...baseStyle })
        viewer.setStyle({ ss: 'l' }, { cartoon: { color: '#bdc3c7' }, ...baseStyle })
      } else {
        viewer.setStyle({}, { [currentStyle]: { colorscheme: 'ssJmol' } })
      }
    } else {
      // spectrum coloring
      if (currentStyle === 'cartoon') {
        viewer.setStyle({}, { cartoon: { color: 'spectrum' } })
      } else if (currentStyle === 'stick') {
        viewer.setStyle({}, { stick: { color: 'spectrum' } })
      } else if (currentStyle === 'sphere') {
        viewer.setStyle({}, { sphere: { scale: 0.5, color: 'spectrum' } })
      } else if (currentStyle === 'line') {
        viewer.setStyle({}, { line: { color: 'spectrum' } })
      } else {
        viewer.setStyle({}, { cartoon: { color: 'spectrum' }, stick: { radius: 0.1 } })
      }
    }

    viewer.render()
  }, [])

  const loadStructure = useCallback(async () => {
    if (!containerRef.current) return

    const $3Dmol = (window as Record<string, unknown>).$3Dmol as Record<string, unknown> | undefined
    if (!$3Dmol) return

    const element = containerRef.current
    element.innerHTML = ''

    // Always use white background - proteins are best viewed on white
    const viewerBgColor = 0xffffff

    try {
    const viewer = $3Dmol.createViewer(element, {
      backgroundColor: viewerBgColor,
      antialias: true,
    })
    if (!viewer) {
      setError('Failed to create 3D viewer')
      return
    }
    viewerRef.current = viewer

    const addModel = (data: string) => {
      if (!data || data.trim().length === 0) {
        setError('Empty PDB data')
        return
      }

      viewer.addModel(data, 'pdb')
      modelLoadedRef.current = true

      if (label) {
        viewer.addLabel(label, {
          fontSize: 12,
          position: { x: 0, y: 0, z: 0 },
          backgroundColor: 'rgba(0,0,0,0.6)',
          fontColor: 'white',
        })
      }

      viewer.zoomTo()
      viewer.render()
      viewer.zoom(1.5, 1000)
      setError(null)

      // Apply style after model is loaded
      applyStyle()
    }

    if (pdbData) {
      // Check if it's raw PDB or base64
      const isRawPDB = /^(ATOM |HETATM|HEADER|REMARK|TITLE|COMPND|SOURCE|KEYWDS|EXPDTA|AUTHOR|REVDAT|JRNL|DBREF |SEQRES|MODRES|HELIX |SHEET |SITE  |CRYST1|ORIGX1|ORIGX2|ORIGX3|SCALE1|SCALE2|SCALE3|MODEL|ENDMDL|TER   |CONECT|MASTER)/.test(pdbData.substring(0, 6)) || pdbData.startsWith('ATOM')

      if (isRawPDB) {
        addModel(pdbData)
      } else {
        // Try to decode base64
        try {
          const decoded = atob(pdbData)
          addModel(decoded)
        } catch {
          addModel(pdbData)
        }
      }
    } else if (pdbUrl) {
      setLoading(true)
      try {
        const response = await fetch(pdbUrl)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = await response.text()
        addModel(data)
      } catch (err) {
        setError(`Failed to load PDB: ${err instanceof Error ? err.message : 'Unknown error'}`)
      } finally {
        setLoading(false)
      }
    }
  } catch (err) {
    setError(`Viewer error: ${err instanceof Error ? err.message : 'Unknown error'}`)
  }
  }, [pdbData, pdbUrl, applyStyle, label])

  // Load 3Dmol.js script
  useEffect(() => {
    const existingScript = document.getElementById('3dmol-script')
    if (existingScript) {
      if ((window as Record<string, unknown>).$3Dmol) {
        setScriptLoaded(true)
      } else {
        existingScript.addEventListener('load', () => setScriptLoaded(true))
        existingScript.addEventListener('error', () => setError('Failed to load 3Dmol.js library'))
      }
      return
    }

    const script = document.createElement('script')
    script.id = '3dmol-script'
    script.src = 'https://3Dmol.csb.pitt.edu/build/3Dmol-min.js'
    script.async = true
    script.onload = () => setScriptLoaded(true)
    script.onerror = () => {
      setError('Failed to load 3Dmol.js library. Check your internet connection.')
    }
    document.head.appendChild(script)
  }, [])

  // Load structure when script is ready and data changes
  useEffect(() => {
    if (scriptLoaded && pdbData) {
      // Clean up existing viewer before loading new structure
      if (viewerRef.current) {
        try {
          viewerRef.current.clear()
        } catch {
          // ignore
        }
        viewerRef.current = null
        modelLoadedRef.current = false
      }
      loadStructure()
    }
  }, [scriptLoaded, pdbData, loadStructure])

  // Update style/color without recreating the viewer
  useEffect(() => {
    if (scriptLoaded && modelLoadedRef.current && viewerRef.current) {
      applyStyle()
    }
  }, [scriptLoaded, style, colorScheme, applyStyle])

  // Cleanup viewer on unmount
  useEffect(() => {
    return () => {
      if (viewerRef.current) {
        try {
          viewerRef.current.clear()
        } catch {
          // ignore
        }
        viewerRef.current = null
      }
    }
  }, [])

  const hasStructure = pdbData || pdbUrl

  return (
    <div className="border border-border/40 rounded-xl overflow-hidden shadow-sm dark:border-emerald-500/10 dark:shadow-emerald-500/5">
      {/* Compact title bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/30 bg-muted/20 dark:bg-muted/30">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title}
        </h3>
      </div>

      {/* Viewer area - white canvas background for protein visibility, dark frame in dark mode */}
      <div className="relative bg-muted/5 dark:bg-muted/10">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 dark:bg-black/40 backdrop-blur-[2px]">
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <div className="w-8 h-8 rounded-full border-2 border-muted-foreground/20 border-t-muted-foreground/70 animate-spin" />
              </div>
              <span className="text-xs font-medium text-muted-foreground">Loading structure…</span>
            </div>
          </div>
        )}
        {error && (
          <div className="p-4 mx-3 my-3 rounded-lg bg-destructive/8 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-xs mb-1">Viewer Error</p>
              <p className="text-xs opacity-80">{error}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 h-6 text-xs gap-1 border-destructive/30 hover:bg-destructive/10"
              onClick={() => {
                setError(null)
                setScriptLoaded(false)
                modelLoadedRef.current = false
                setTimeout(() => {
                  const script = document.getElementById('3dmol-script')
                  if (script) script.remove()
                  setScriptLoaded(false)
                  const newScript = document.createElement('script')
                  newScript.id = '3dmol-script'
                  newScript.src = 'https://3Dmol.csb.pitt.edu/build/3Dmol-min.js'
                  newScript.async = true
                  newScript.onload = () => setScriptLoaded(true)
                  newScript.onerror = () => setError('Failed to load 3Dmol.js library.')
                  document.head.appendChild(newScript)
                }, 100)
              }}
            >
              <RotateCw className="w-3 h-3" />
              Retry
            </Button>
          </div>
        )}
        <div
          ref={containerRef}
          className="w-full overflow-hidden"
          style={{ height, minHeight: '300px' }}
        />
        {!hasStructure && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50/90 dark:bg-gray-900/60 pointer-events-none">
            <div className="flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center">
                <Dna className="w-6 h-6 text-muted-foreground/40" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-muted-foreground/70">No structure loaded</p>
                <p className="text-xs text-muted-foreground/40 mt-1">
                  Submit a job and select it from Job History
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
