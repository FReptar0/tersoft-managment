import { TableHead } from "@/components/ui/table"
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react"

interface SortableTableHeadProps {
  label: string
  field: string
  currentSortField: string | null
  sortDirection: "asc" | "desc" | null
  onSort: (field: string) => void
  className?: string
}

export function SortableTableHead({
  label,
  field,
  currentSortField,
  sortDirection,
  onSort,
  className = "",
}: SortableTableHeadProps) {
  const isActive = field === currentSortField

  return (
    <TableHead
      className={`cursor-pointer select-none hover:bg-accent transition-colors ${className}`}
      onClick={() => onSort(field)}
    >
      <div className="flex items-center gap-2">
        {label}
        {isActive ? (
          sortDirection === "asc" ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )
        ) : (
          <ChevronsUpDown className="h-4 w-4 text-muted-foreground/40" />
        )}
      </div>
    </TableHead>
  )
}
