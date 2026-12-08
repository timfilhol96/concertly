import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Call-to-action styles (calm, squared-off buttons like Spinsight's) shared by links and buttons across the app.
// Use for primary/secondary actions; icon buttons and filter chips keep their own styles.
const ctaVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60",
  {
    variants: {
      variant: {
        brand: "bg-brand text-brand-foreground hover:bg-brand/90",
        inverse: "bg-foreground text-background hover:bg-foreground/90",
        surface:
          "border border-hairline bg-transparent text-foreground hover:bg-surface-2",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
      },
    },
    defaultVariants: { variant: "brand", size: "md" },
  },
);

export function ctaClass(opts: VariantProps<typeof ctaVariants> = {}, className?: string) {
  return cn(ctaVariants(opts), className);
}
