import type { ComponentPropsWithoutRef } from "react"
import { Check } from "lucide-react"

type Props = Omit<ComponentPropsWithoutRef<"button">, "type" | "children" | "aria-pressed" | "className"> & {
  checked: boolean
}

export function PaymentCheck({ checked, ...props }: Props) {
  return (
    <button type="button" className="pv-check pv-payment-check" aria-pressed={checked} {...props}>
      <Check size={14} strokeWidth={2.5} aria-hidden="true" />
    </button>
  )
}
