import * as React from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { V4_CHECKLIST_TRADES } from "@/data/checklistV4Data"
import { Check, ChevronDown, HardHat, Search, X } from "lucide-react"

interface TradeMultiSelectDropdownProps {
  selectedTrades: string[]
  onChange: (trades: string[]) => void
  placeholder?: string
  triggerClassName?: string
}

/**
 * Multi-select dropdown for assigning one or more V4 trades to a jobsite or checklist filter.
 */
export function TradeMultiSelectDropdown({
  selectedTrades,
  onChange,
  placeholder = "Select V4 trades...",
  triggerClassName = "h-9 w-full justify-between rounded-lg border-input bg-background px-3 text-xs font-medium text-foreground hover:bg-muted/30 cursor-pointer",
}: TradeMultiSelectDropdownProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const containerRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    return () => document.removeEventListener("mousedown", handleOutside)
  }, [open])

  const filteredTrades = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    return V4_CHECKLIST_TRADES.filter((t) => !q || t.toLowerCase().includes(q))
  }, [query])

  const toggleTrade = (trade: string) => {
    const next = selectedTrades.includes(trade)
      ? selectedTrades.filter((t) => t !== trade)
      : [...selectedTrades, trade]
    onChange(next)
  }

  const label =
    selectedTrades.length === 0
      ? placeholder
      : selectedTrades.length <= 2
        ? selectedTrades.join(", ")
        : `${selectedTrades.length} Trades Selected`

  return (
    <div ref={containerRef} className="relative w-full space-y-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen((p) => !p)}
        className={triggerClassName}
      >
        <span className="flex items-center gap-2 truncate">
          <HardHat className="size-3.5 text-primary shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        <ChevronDown className="size-3.5 text-muted-foreground shrink-0 ml-2" />
      </Button>

      {selectedTrades.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedTrades.map((trade) => (
            <span
              key={trade}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-primary/10 text-primary border border-primary/25"
            >
              <span>{trade}</span>
              <button
                type="button"
                onClick={() => toggleTrade(trade)}
                className="hover:text-foreground cursor-pointer"
                aria-label={`Remove ${trade}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-xl border border-border bg-popover p-2 shadow-lg space-y-2">
          <div className="relative">
            <Search className="size-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search V4 trades..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8 h-8 text-xs rounded-lg"
            />
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-muted-foreground">
            <span>{selectedTrades.length} of {V4_CHECKLIST_TRADES.length} selected</span>
            {selectedTrades.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-primary hover:underline font-medium cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto space-y-0.5 pr-1">
            {filteredTrades.map((trade) => {
              const checked = selectedTrades.includes(trade)
              return (
                <div
                  key={trade}
                  onClick={() => toggleTrade(trade)}
                  className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-muted/60 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Checkbox checked={checked} />
                    <span className="truncate font-medium text-foreground">{trade}</span>
                  </div>
                  {checked && <Check className="size-3.5 text-primary shrink-0" />}
                </div>
              )
            })}
            {filteredTrades.length === 0 && (
              <div className="p-3 text-center text-[11px] text-muted-foreground">
                No matching V4 trades.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
