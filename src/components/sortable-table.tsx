'use client'

import React, { useState, useMemo } from 'react'

interface Column<T> {
  key: string
  label: string
  render: (item: T) => React.ReactNode
  sortValue?: (item: T) => number | string
  className?: string
}

interface SortableTableProps<T> {
  data: T[]
  columns: Column<T>[]
  maxVisibleRows?: number
  emptyMessage?: string
}

export function SortableTable<T extends { id: number }>({
  data,
  columns,
  maxVisibleRows = 10,
  emptyMessage = 'No data',
}: SortableTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const sortedData = useMemo(() => {
    if (!sortKey) return data
    const col = columns.find((c) => c.key === sortKey)
    if (!col?.sortValue) return data

    return [...data].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      // Handle undefined/null sortValues - push them to the end
      if (va == null && vb == null) return 0
      if (va == null) return sortDir === 'asc' ? 1 : -1
      if (vb == null) return sortDir === 'asc' ? -1 : 1
      const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number)
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [data, sortKey, sortDir, columns])

  const displayData = sortedData.slice(0, maxVisibleRows)

  if (data.length === 0) {
    return <p className="text-xs text-muted-foreground p-4 text-center">{emptyMessage}</p>
  }

  return (
    <div>
      <div className="overflow-x-auto border rounded">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b bg-muted/30">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`text-left p-2 font-medium cursor-pointer hover:bg-muted/50 select-none ${col.className || ''}`}
                  onClick={() => handleSort(col.key)}
                >
                  <span className="flex items-center gap-1">
                    {col.label}
                    {sortKey === col.key && (
                      <span className="text-primary">
                        {sortDir === 'asc' ? '↑' : '↓'}
                      </span>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayData.map((item) => (
              <tr key={item.id} className="border-b hover:bg-muted/30">
                {columns.map((col) => (
                  <td key={col.key} className={`p-2 ${col.className || ''}`}>
                    {col.render(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.length > maxVisibleRows && (
        <p className="text-xs text-muted-foreground mt-1">
          Showing {maxVisibleRows} of {data.length} entries
          {sortKey && ` (sorted by ${columns.find((c) => c.key === sortKey)?.label || sortKey})`}
        </p>
      )}
    </div>
  )
}
