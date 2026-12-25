import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all duration-150 ease-out outline-none select-none focus-visible:border-[var(--al-gold)] focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-rose-300 dark:aria-invalid:border-rose-700 dark:aria-invalid:ring-rose-800 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-slate-800 hover:shadow-sm dark:hover:bg-slate-200",
        outline:
          "border-border bg-background shadow-2xs hover:border-[var(--al-gold)] hover:bg-slate-100 hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-[#1e293b] dark:hover:border-[var(--al-gold)] dark:hover:bg-[#293548]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-slate-200 hover:shadow-2xs aria-expanded:bg-secondary aria-expanded:text-secondary-foreground dark:hover:bg-[#293548]",
        ghost:
          "hover:bg-slate-100 hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-[#1e293b]",
        destructive:
          "bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100 focus-visible:border-rose-400 focus-visible:ring-rose-300 dark:bg-[#2a1219] dark:text-rose-300 dark:hover:border-rose-800 dark:hover:bg-[#3a1822] dark:focus-visible:border-rose-700 dark:focus-visible:ring-rose-800",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
