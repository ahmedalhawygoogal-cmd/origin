"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg" | "icon";

/* Soft pills: one hairline, no stamp shadow. The accent stays the one loud
   colour on a page. */
const variants: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-fg border border-transparent hover:opacity-90",
  secondary:
    "bg-surface text-ink border border-ink/15 hover:border-ink/35 hover:bg-surface-2",
  ghost:
    "bg-transparent text-muted border border-transparent hover:bg-paper-2 hover:text-ink",
  danger:
    "bg-surface text-danger border border-danger/25 hover:bg-[#fdecef]",
  outline:
    "bg-transparent text-ink border border-ink/20 hover:border-ink/45 hover:bg-surface-2",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[12.5px] rounded-full gap-1.5",
  md: "h-10 px-4 text-[13.5px] rounded-full gap-2",
  lg: "h-12 px-5 text-[15px] rounded-full gap-2",
  icon: "h-9 w-9 rounded-full justify-center",
};

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex select-none items-center justify-center font-semibold transition-[transform,box-shadow,background-color] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = "Button";
