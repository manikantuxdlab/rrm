import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ClientCompany } from "@/types"
import { CheckCircle2, ChevronDown } from "lucide-react"

interface CompanyMultiSelectDropdownProps {
  companies: ClientCompany[]
  selectedCompanies: string[]
  onChange: (next: string[]) => void
  triggerClassName?: string
}

/**
 * Multi-select company dropdown supporting All Companies (empty selection) or specific companies.
 */
export function CompanyMultiSelectDropdown({
  companies,
  selectedCompanies,
  onChange,
  triggerClassName = "h-9.5 w-full justify-between rounded-lg border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted/30 cursor-pointer",
}: CompanyMultiSelectDropdownProps) {
  const summaryLabel = React.useMemo(() => {
    if (selectedCompanies.length === 0) return "All Companies"
    if (selectedCompanies.length === 1) return selectedCompanies[0]
    return `${selectedCompanies.length} companies selected`
  }, [selectedCompanies])

  const toggleCompany = (name: string) => {
    onChange(
      selectedCompanies.includes(name)
        ? selectedCompanies.filter((c) => c !== name)
        : [...selectedCompanies, name]
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" className={triggerClassName}>
          <span className="truncate">{summaryLabel}</span>
          <ChevronDown className="size-3.5 text-muted-foreground shrink-0 ml-2" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
        <DropdownMenuItem
          onSelect={(e) => {
            e.preventDefault()
            onChange([])
          }}
          className="text-xs font-semibold cursor-pointer gap-2"
        >
          <span>All Companies</span>
          {selectedCompanies.length === 0 && (
            <CheckCircle2 className="size-3.5 text-primary ml-auto" />
          )}
        </DropdownMenuItem>
        {companies.length > 0 && <DropdownMenuSeparator />}
        {companies.map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={selectedCompanies.includes(c.name)}
            onCheckedChange={() => toggleCompany(c.name)}
            onSelect={(e) => e.preventDefault()}
            className="text-xs cursor-pointer"
          >
            <span className="truncate">{c.name}</span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
