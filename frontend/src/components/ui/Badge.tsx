import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, ReactNode } from "react";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold before:size-1.5 before:shrink-0 before:rounded-full before:content-['']",
  {
    variants: {
      variant: {
        success: "border-safe/35 bg-safe/10 text-safe before:bg-safe",
        info: "border-ink/20 bg-ink/5 text-ink-soft before:bg-ink-soft",
        warning: "border-warn/50 bg-warn/15 text-[#7a5500] before:bg-warn",
        danger: "border-danger/40 bg-danger/10 text-danger before:bg-danger",
        neutral: "border-border bg-muted/10 text-muted before:bg-muted",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants> & {
    children: ReactNode;
  };

function Badge({ children, variant, className = "", ...props }: BadgeProps) {
  return (
    <span className={`${badgeVariants({ variant })} ${className}`} {...props}>
      {children}
    </span>
  );
}

export default Badge;
