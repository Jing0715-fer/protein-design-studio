'use client'

import { useEffect, useCallback } from 'react'
import type { ToolType } from '@/lib/store'

export interface KeyboardShortcutActions {
  toggleJobPanel: () => void
  deselectJob: () => void
  switchTab: (tab: ToolType) => void
  refreshJobs: () => void
}

const SHORTCUTS = [
  { key: 'j', ctrl: true, meta: true, description: 'Toggle job panel' },
  { key: '1', ctrl: true, description: 'RFdiffusion tab' },
  { key: '2', ctrl: true, description: 'RFantibody tab' },
  { key: '3', ctrl: true, description: 'ProteinMPNN tab' },
  { key: 'r', ctrl: true, description: 'Refresh jobs' },
  { key: 'Escape', description: 'Deselect job' },
] as const

export function useKeyboardShortcuts(actions: KeyboardShortcutActions) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Don't trigger shortcuts when typing in input/textarea/select/contenteditable
      const target = e.target as HTMLElement
      const tagName = target.tagName.toLowerCase()
      const isEditable =
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        target.isContentEditable

      // Escape should always work (to deselect / close)
      if (e.key === 'Escape') {
        e.preventDefault()
        actions.deselectJob()
        return
      }

      // For all other shortcuts, skip if user is typing
      if (isEditable) return

      const isCtrl = e.ctrlKey || e.metaKey

      // Ctrl+J / Cmd+J: Toggle job panel
      if (isCtrl && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        actions.toggleJobPanel()
        return
      }

      // Ctrl+1: RFdiffusion
      if (isCtrl && e.key === '1') {
        e.preventDefault()
        actions.switchTab('rfdiffusion')
        return
      }

      // Ctrl+2: RFantibody
      if (isCtrl && e.key === '2') {
        e.preventDefault()
        actions.switchTab('rfantibody')
        return
      }

      // Ctrl+3: ProteinMPNN
      if (isCtrl && e.key === '3') {
        e.preventDefault()
        actions.switchTab('proteinmpnn')
        return
      }

      // Ctrl+R / Cmd+R: Refresh job list
      if (isCtrl && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        actions.refreshJobs()
        return
      }
    },
    [actions]
  )

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])
}

/**
 * Shortcut list for display in the footer/badge
 */
export function getShortcutList(): Array<{ keys: string; description: string }> {
  const isMac = typeof window !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0
  const mod = isMac ? 'Cmd' : 'Ctrl'

  return [
    { keys: `${mod}+J`, description: 'Toggle Jobs' },
    { keys: 'Esc', description: 'Close Viewer' },
    { keys: `${mod}+1`, description: 'RFdiffusion' },
    { keys: `${mod}+2`, description: 'RFantibody' },
    { keys: `${mod}+3`, description: 'ProteinMPNN' },
    { keys: `${mod}+R`, description: 'Refresh' },
  ]
}
