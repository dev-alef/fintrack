import { useId } from "react"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type WealthLocation<Other extends "goals" | "investments"> = "separate" | "balance" | Other

const otherLabels = { goals: "Metas", investments: "Investimentos" }

export function wealthLocationLabel<Other extends keyof typeof otherLabels>(value: WealthLocation<Other>, other: Other) {
  if (value === "separate") return "Guardado à parte"
  if (value === "balance") return "Já no Saldo Atual"
  return other === "goals" ? "Já nas metas" : "Já nos investimentos"
}

export function WealthLocationField<Other extends keyof typeof otherLabels>({
  value, other, onChange, disabled, itemName,
}: {
  value: WealthLocation<Other>
  other: Other
  onChange: (value: WealthLocation<Other>) => void
  disabled?: boolean
  itemName?: string
}) {
  const id = useId()
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        Onde o valor está contabilizado?
        {itemName && <span className="sr-only"> {itemName}</span>}
      </Label>
      <Select value={value} disabled={disabled} onValueChange={next => {
        if (next === "separate" || next === "balance") onChange(next)
        else if (next === other) onChange(other)
      }}>
        <SelectTrigger id={id} aria-describedby={`${id}-help`}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="separate">Guardado à parte</SelectItem>
          <SelectItem value="balance">Já no Saldo Atual</SelectItem>
          <SelectItem value={other}>{wealthLocationLabel(other, other)}</SelectItem>
        </SelectContent>
      </Select>
      <p id={`${id}-help`} className="text-xs text-muted">
        {value === other
          ? `Confira se o registro correspondente em ${otherLabels[other]} está como “Guardado à parte”.`
          : value === "separate"
            ? "Este valor entra no Patrimônio Total."
            : "O Patrimônio Total já conta este valor pelo Saldo Atual."}
      </p>
    </div>
  )
}
