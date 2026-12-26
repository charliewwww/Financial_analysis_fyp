import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:border-[var(--al-gold)] focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-rose-300 dark:aria-invalid:ring-rose-800 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground [a]:hover:bg-slate-800 dark:[a]:hover:bg-slate-200",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-slate-200 dark:[a]:hover:bg-[#293548]",
        destructive:
          "bg-rose-50 text-rose-700 focus-visible:ring-rose-300 dark:bg-[#2a1219] dark:text-rose-300 dark:focus-visible:ring-rose-800 [a]:hover:bg-rose-100 dark:[a]:hover:bg-[#3a1822]",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-slate-100 hover:text-muted-foreground dark:hover:bg-[#1e293b]",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
