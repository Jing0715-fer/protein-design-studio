# Task 2-a: API Developer - Model Checkpoint Scanner

## Task
Create `/api/models` endpoint to scan for available RFdiffusion and ProteinMPNN model checkpoint files.

## Completed Work

### Created File: `/home/z/my-project/src/app/api/models/route.ts`
- **GET /api/models** - Scans `models/` directory for `.pt` files
- **GET /api/models?type=rfdiffusion** - Filters to RFdiffusion models only
- **GET /api/models?type=proteinmpnn** - Filters to ProteinMPNN models only

### Features
1. Scans `models/` directory at project root for `.pt` files (RFdiffusion)
2. Scans `models/proteinmpnn/models/` for `v_48_*.pt` files (ProteinMPNN)
3. Friendly name mapping for 9 known RFdiffusion checkpoints
4. Dynamic name generation for unknown files
5. Returns: filename, name, path, size (MB), type
6. Gracefully handles missing directory (returns empty array)

### Bug Fix
- Fixed syntax error in `protein-viewer.tsx` (orphaned catch block causing 500 errors)

### Test Results
- All three query modes verified working
- Missing directory handling verified
- Lint check passes
