import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center cursor-pointer",
    "transition-colors duration-75",
    "disabled:opacity-50 disabled:pointer-events-none",
    "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-foreground text-background hover:bg-foreground/90 active:bg-foreground/80",
        secondary:
          "bg-accent text-foreground hover:bg-accent/80 active:bg-accent/60",
        ghost:
          "text-muted-foreground bg-transparent hover:bg-accent hover:text-foreground",
        outline:
          "border border-border text-foreground bg-transparent hover:bg-accent",
      },
      size: {
        xs: "h-6 px-2 text-[10px] rounded-sm gap-1",
        sm: "h-7 px-2.5 text-[11px] rounded-md gap-1",
        md: "h-8 px-3 text-[12px] rounded-md gap-1.5",
        icon: "h-7 w-7 p-0 rounded-md",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "sm",
    },
  }
);

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { Button, buttonVariants };
export type { ButtonProps };
