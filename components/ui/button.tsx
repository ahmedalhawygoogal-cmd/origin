"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type Size = "sm" | "md" | "lg" | "icon";

/* Every button is an inked manga stamp: 2px ink outline, hard offset shadow,
   and it presses into the page on tap. */
const variants: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-fg border-2 border-ink shadow-[3px_3px_0_var(--ink)] hover:bg-[#c8173f] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  secondary:
    "bg-surface text-ink border-2 border-ink shadow-[2px_2px_0_var(--ink)] hover:bg-surface-3 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  ghost:
    "bg-transparent text-muted border-2 border-transparent hover:border-ink hover:bg-surface-3 hover:text-ink hover:shadow-[2px_2px_0_var(--ink)]",
  danger:
    "bg-surface text-danger border-2 border-ink shadow-[2px_2px_0_var(--ink)] hover:bg-[#fdecef] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
  outline:
    "bg-paper text-ink border-2 border-ink hover:bg-surface-3 hover:shadow-[2px_2px_0_var(--ink)]",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-2.5 text-[12.5px] rounded-[2px] gap-1.5",
  md: "h-10 px-3.5 text-[13.5px] rounded-[2px] gap-2",
  lg: "h-12 px-5 text-[15px] rounded-[2px] gap-2",
  icon: "h-9 w-9 rounded-[2px] justify-center",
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
