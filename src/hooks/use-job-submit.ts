'use client'

import { useCallback } from 'react'
import { useAppStore, type ToolType } from '@/lib/store'
import { toast } from 'sonner'

interface UseJobSubmitOptions {
  tool: ToolType
  getParams: () => Record<string, unknown>
  getFiles: () => Array<{ name: string; content: string; fileType: string }>
  jobName: string
  validate?: () => string | null // Return error message if validation fails
}

// Validation helpers
export function validateContigs(contigs: string): string | null {
  if (!contigs.trim()) return 'Contig string is required'
  // Check for valid contig format: brackets with numbers/letters
  const validPattern = /^(\[([A-Z]?\d*-\d*|\d+-\d+)\]|\d+(-\d+)?|[A-Z]\d+(-\d+)?)(\/\d*)*(,(\[([A-Z]?\d*-\d*|\d+-\d+)\]|\d+(-\d+)?|[A-Z]\d+(-\d+)?)(\/\d*)*)*$/
  if (!validPattern.test(contigs.replace(/\s/g, ''))) {
    return 'Invalid contig format. Examples: [150-150], A10-25/0/[10-20], 55-55'
  }
  return null
}

export function validatePDBContent(content: string): string | null {
  if (!content) return 'Empty PDB content'
  // Check for ATOM or HETATM records
  const hasAtoms = /^(ATOM |HETATM)/m.test(content)
  if (!hasAtoms) return 'No ATOM/HETATM records found in PDB content'
  // Check for valid ATOM line format (at least x,y,z coordinates)
  const atomLines = content.split('\n').filter(l => l.startsWith('ATOM') || l.startsWith('HETATM'))
  if (atomLines.length === 0) return 'No valid ATOM records found'
  // Check first atom line has valid coordinates
  const firstAtom = atomLines[0]
  if (firstAtom.length < 54) return 'ATOM record is too short — possibly corrupted PDB'
  const x = parseFloat(firstAtom.substring(30, 38))
  const y = parseFloat(firstAtom.substring(38, 46))
  const z = parseFloat(firstAtom.substring(46, 54))
  if (isNaN(x) || isNaN(y) || isNaN(z)) return 'Invalid coordinates in PDB file'
  return null
}

export function validateNumberRange(value: number, min: number, max: number, name: string): string | null {
  if (isNaN(value)) return `${name} must be a number`
  if (value < min) return `${name} must be at least ${min}`
  if (value > max) return `${name} must be at most ${max}`
  return null
}

export function validateResidueRange(value: string, name: string): string | null {
  if (!value.trim()) return null // optional
  const pattern = /^([A-Z]?\d+(-\d+)?)(,([A-Z]?\d+(-\d+)?))*$/
  if (!pattern.test(value.replace(/\s/g, ''))) {
    return `${name} format invalid. Use: A30,A33-35 or 30,33-35`
  }
  return null
}

export function validateSamplingTemp(value: string): string | null {
  if (!value.trim()) return 'Sampling temperature is required'
  const temps = value.trim().split(/\s+/)
  for (const t of temps) {
    const num = parseFloat(t)
    if (isNaN(num) || num <= 0) return `Invalid temperature value: ${t}`
  }
  return null
}

export function useJobSubmit({ tool, getParams, getFiles, jobName, validate }: UseJobSubmitOptions) {
  const { addJob, setIsSubmitting, uploadedFiles, pipelineLink } = useAppStore()

  const submit = useCallback(async () => {
    setIsSubmitting(true)
    try {
      // Run custom validation if provided
      if (validate) {
        const validationError = validate()
        if (validationError) {
          setIsSubmitting(false)
          toast.error('Validation failed', { description: validationError })
          return
        }
      }

      const params = getParams()
      const files = getFiles()
      const mode = params.mode as string

      // Validate: at least one input source (uploaded file or pipeline link)
      // For RFdiffusion unconditional mode, no input file is needed
      const needsInputFile = !(tool === 'rfdiffusion' && mode === 'unconditional')
      if (needsInputFile && files.length === 0 && !pipelineLink) {
        setIsSubmitting(false)
        toast.error('Missing input file', {
          description: 'Please upload a PDB file or load a demo structure, or use pipeline input from a previous job.',
        })
        return
      }

      // Validate JSON fields in params (advanced fields)
      const jsonFields = ['fixedPositions', 'tiedPositions', 'biasAAs', 'biasByRes']
      for (const field of jsonFields) {
        const value = params[field] as string | undefined
        if (value && value.trim()) {
          try {
            JSON.parse(value)
          } catch {
            toast.error('Invalid JSON', {
              description: `Field "${field}" contains invalid JSON. Please check the format.`,
            })
            return
          }
        }
      }

      const payload = {
        type: tool,
        name: jobName,
        params,
        files: files.map((f) => ({
          name: f.name,
          content: f.content,
          fileType: f.fileType,
          size: f.content ? (() => { try { return atob(f.content).length } catch { return f.content.length } })() : 0,
        })),
      }

      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: 'Request failed' }))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }

      const job = await res.json()
      addJob(job)
      toast.success('Job submitted', {
        description: `${jobName} has been queued for processing.`,
      })
      return job
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to submit job'
      toast.error('Submission failed', {
        description: message,
      })
      throw err
    } finally {
      setIsSubmitting(false)
    }
  }, [tool, getParams, getFiles, jobName, addJob, setIsSubmitting, validate, pipelineLink])

  return { submit }
}
