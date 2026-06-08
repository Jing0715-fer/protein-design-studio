import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type ToolType = 'rfdiffusion' | 'rfantibody' | 'proteinmpnn'

export type JobStatus = 'pending' | 'running' | 'completed' | 'failed'

// ---- Typed result interfaces ----

export interface RFDiffusionResult {
  tool: 'rfdiffusion'
  mode: string
  designsGenerated: number
  pdbContent: string
  summary: {
    totalDesigns: number
    avgPLDDT: number
    avgRMSD: number
    timePerDesign: string
    totalTime: string
    checkpointUsed: string
  }
  designs: Array<{
    id: number
    pLDDT: number
    length: number
    score: number
  }>
}

export interface RFantibodyResult {
  tool: 'rfantibody'
  pipeline: string
  designsGenerated: number
  pdbContent: string
  summary: {
    backboneDesigns: number
    sequencesPerBackbone: number
    totalSequences: number
    passingFilter: number
    filterCriteria: string
  }
  steps: Array<{
    name: string
    status: string
    designs?: number
    passing?: number
  }>
  topDesigns: Array<{
    id: number
    pLDDT: number
    pAE: number
    RMSD: number
    ddG: number
  }>
}

export interface ProteinMPNNResult {
  tool: 'proteinmpnn'
  mode: string
  sequencesGenerated: number
  pdbContent: string
  summary: {
    inputChains: string
    temperature: string
    modelUsed: string
    avgSeqRecovery: number
    avgScore: number
    avgGlobalScore: number
  }
  sequences: Array<{
    id: number
    score: number
    globalScore: number
    seqRecovery: number
    temperature: number
    sequence: string
  }>
}

export type ToolResult = RFDiffusionResult | RFantibodyResult | ProteinMPNNResult

export interface Job {
  id: string
  type: ToolType
  status: JobStatus
  name?: string
  params: Record<string, unknown>
  result?: ToolResult | null
  error?: string
  progress: number
  createdAt: string
  updatedAt: string
  files?: FileInfo[]
}

export interface FileInfo {
  id: string
  name: string
  fileType: string
  size: number
  createdAt: string
}

export interface UploadedFile {
  name: string
  content: string // base64
  size: number
  slot?: string // Optional slot identifier (e.g., 'target', 'framework')
}

// ---- Pipeline linking ----

export interface PipelineLink {
  sourceJobId: string
  sourceJobName: string
  sourceType: ToolType
  pdbContent: string
}

interface AppState {
  // Active tab
  activeTab: ToolType
  setActiveTab: (tab: ToolType) => void

  // Jobs
  jobs: Job[]
  setJobs: (jobs: Job[]) => void
  addJob: (job: Job) => void
  updateJob: (id: string, updates: Partial<Job>) => void
  removeJob: (id: string) => void

  // Selected job for viewing
  selectedJobId: string | null
  setSelectedJobId: (id: string | null) => void

  // Pipeline linking - connect output of one tool to input of another
  pipelineLink: PipelineLink | null
  setPipelineLink: (link: PipelineLink | null) => void
  sendToTool: (sourceJob: Job, targetType: ToolType) => void

  // Uploaded files per tool
  uploadedFiles: Record<ToolType, UploadedFile[]>
  addUploadedFile: (tool: ToolType, file: UploadedFile) => void
  removeUploadedFile: (tool: ToolType, fileName: string) => void
  clearUploadedFiles: (tool: ToolType) => void

  // Loading states
  isSubmitting: boolean
  setIsSubmitting: (val: boolean) => void
}

// Hydration-safe store: skip persist on server
const store = create<AppState>()(
  persist(
    (set, get) => ({
      activeTab: 'rfdiffusion',
      setActiveTab: (tab) => set({ activeTab: tab }),

      jobs: [],
      setJobs: (jobs) => set({ jobs }),
      addJob: (job) => set((state) => ({ jobs: [job, ...state.jobs] })),
      updateJob: (id, updates) =>
        set((state) => ({
          jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...updates } : j)),
        })),
      removeJob: (id) =>
        set((state) => ({ jobs: state.jobs.filter((j) => j.id !== id) })),

      selectedJobId: null,
      setSelectedJobId: (id) => set({ selectedJobId: id }),

      pipelineLink: null,
      setPipelineLink: (link) => set({ pipelineLink: link }),
      sendToTool: (sourceJob, targetType) => {
        const result = sourceJob.result as ToolResult | null | undefined
        if (!result?.pdbContent) return

        // Encode PDB content to base64 safely (handle Unicode)
        const pdbBase64 = btoa(unescape(encodeURIComponent(result.pdbContent)))

        // Create a descriptive pipeline file name
        const pipelineFileName = `pipeline_${sourceJob.name || sourceJob.type}_${sourceJob.id.slice(0, 8)}.pdb`

        // Determine the appropriate slot for the target tool
        let slot: string | undefined
        if (targetType === 'rfantibody') {
          slot = 'target' // PDB goes to target antigen slot
        } else if (targetType === 'proteinmpnn') {
          slot = 'input' // PDB goes to input backbone slot
        } else if (targetType === 'rfdiffusion') {
          slot = 'input' // PDB goes to input structure slot
        }

        // When sending to a tool, add the PDB as an uploaded file with the right slot
        const pipelineFile: UploadedFile = {
          name: pipelineFileName,
          content: pdbBase64,
          size: result.pdbContent.length,
          slot,
        }

        set({
          pipelineLink: {
            sourceJobId: sourceJob.id,
            sourceJobName: sourceJob.name || sourceJob.type,
            sourceType: sourceJob.type,
            pdbContent: result.pdbContent,
          },
          activeTab: targetType,
          // Add the pipeline PDB to the target tool's uploaded files
          // Also remove any existing pipeline files in the same slot
          uploadedFiles: {
            ...get().uploadedFiles,
            [targetType]: [
              ...get().uploadedFiles[targetType].filter(
                (f) => !f.name.startsWith('pipeline_') && f.slot !== slot
              ),
              pipelineFile,
            ],
          },
        })
      },

      uploadedFiles: {
        rfdiffusion: [],
        rfantibody: [],
        proteinmpnn: [],
      },
      addUploadedFile: (tool, file) =>
        set((state) => {
          const currentFiles = state.uploadedFiles[tool]
          // If the file has a slot, replace any existing file in that slot
          if (file.slot) {
            const filtered = currentFiles.filter((f) => f.slot !== file.slot)
            return {
              uploadedFiles: {
                ...state.uploadedFiles,
                [tool]: [...filtered, file],
              },
            }
          }
          // If no slot, replace by name to avoid duplicates
          const filtered = currentFiles.filter((f) => f.name !== file.name)
          return {
            uploadedFiles: {
              ...state.uploadedFiles,
              [tool]: [...filtered, file],
            },
          }
        }),
      removeUploadedFile: (tool, fileName) =>
        set((state) => ({
          uploadedFiles: {
            ...state.uploadedFiles,
            [tool]: state.uploadedFiles[tool].filter((f) => f.name !== fileName),
          },
        })),
      clearUploadedFiles: (tool) =>
        set((state) => ({
          uploadedFiles: {
            ...state.uploadedFiles,
            [tool]: [],
          },
        })),

      isSubmitting: false,
      setIsSubmitting: (val) => set({ isSubmitting: val }),
    }),
    {
      name: 'protein-design-studio',
      storage: createJSONStorage(() => localStorage),
      // Only persist these fields - don't persist isSubmitting, pipelineLink, selectedJobId, or uploadedFiles
      // uploadedFiles can contain large base64-encoded PDB data that exceeds localStorage limits (5-10MB)
      partialize: (state) => ({
        activeTab: state.activeTab,
        jobs: state.jobs,
      }),
      // Skip hydration on server to avoid mismatch
      skipHydration: true,
    }
  )
)

// Hydrate store on client side only
if (typeof window !== 'undefined') {
  store.persist.rehydrate()
}

export const useAppStore = store
