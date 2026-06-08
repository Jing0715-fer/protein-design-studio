# Task 1 - Bug Fix Agent: Eye Icon Click Issue

## Task
Fix the bug where the Eye icon "View results" button in the Job History sidebar doesn't properly trigger the selectedJobId state update when clicked.

## Root Cause
The Eye icon button (h-6 w-6 = 24px) was nested inside a `div[role="button"]` parent element that also had an onClick handler for expand/collapse. Even though `e.stopPropagation()` was called, the small button size caused click target issues — clicks near the edges would register on the parent div instead.

## Fix Applied
1. **Restructured card layout**: Moved Eye button and ChevronDown OUTSIDE the clickable expand/collapse div. Now siblings in a `flex items-stretch` container.
2. **Increased button size**: h-6 w-6 (24px) → h-8 w-8 (32px)
3. **Added z-index**: `relative z-10` on the Eye button
4. **Added aria-label**: For accessibility
5. **Larger icon**: w-3 h-3 → w-3.5 h-3.5

## File Modified
- `/home/z/my-project/src/components/job-history.tsx` (lines 317-386 restructured)

## Verification
- ESLint passes with no errors
- Expand/collapse behavior preserved
- Eye button triggers handleViewResults correctly without parent interference
