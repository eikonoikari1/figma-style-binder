import {
  forwardRef,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  createContext,
  useContext,
  type ReactNode,
  type HTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

// ── Context ──────────────────────────────────────────────────────────────────

interface SelectContextValue {
  value?: string;
  onSelect: (value: string, label: string) => void;
}

const SelectContext = createContext<SelectContextValue>({
  value: undefined,
  onSelect: () => {},
});

// ── Select ───────────────────────────────────────────────────────────────────

interface SelectProps {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}

function Select({
  value,
  onValueChange,
  placeholder = "Select...",
  children,
  className,
  disabled,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState<string>("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 0,
  });

  // Measure trigger position for portal placement
  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPos({
      top: rect.bottom + 4,
      left: rect.left,
      width: rect.width,
    });
  }, []);

  useLayoutEffect(() => {
    if (open) updatePosition();
  }, [open, updatePosition]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      )
        return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Close on scroll (parent might shift)
  useEffect(() => {
    if (!open) return;
    const handleScroll = () => setOpen(false);
    // Capture phase to catch scrolls on any ancestor
    document.addEventListener("scroll", handleScroll, true);
    return () => document.removeEventListener("scroll", handleScroll, true);
  }, [open]);

  const dropdown = open
    ? createPortal(
        <motion.div
          ref={dropdownRef}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.1 }}
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: pos.width,
            zIndex: 9999,
          }}
          className="py-1 rounded-md border border-border bg-background shadow-lg max-h-56 overflow-y-auto"
        >
          {children}
        </motion.div>,
        document.body
      )
    : null;

  return (
    <SelectContext.Provider
      value={{
        value,
        onSelect: (v: string, l: string) => {
          onValueChange?.(v);
          setLabel(l);
          setOpen(false);
        },
      }}
    >
      <div className={cn("relative", className)}>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex items-center justify-between w-full h-7 px-2 text-[11px] rounded-md",
            "border border-border bg-background cursor-pointer",
            "hover:bg-accent/50 transition-colors duration-75",
            "disabled:opacity-50 disabled:pointer-events-none",
            !value && "text-muted-foreground"
          )}
        >
          <span className="truncate text-left flex-1">
            {value ? label || value : placeholder}
          </span>
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            className={cn(
              "shrink-0 ml-1.5 text-muted-foreground transition-transform duration-100",
              open && "rotate-180"
            )}
          >
            <path
              d="M2 3.5L5 6.5L8 3.5"
              stroke="currentColor"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>
        </button>
        <AnimatePresence>{dropdown}</AnimatePresence>
      </div>
    </SelectContext.Provider>
  );
}

// ── SelectGroup ──────────────────────────────────────────────────────────────

interface SelectGroupProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
}

function SelectGroup({
  label,
  children,
  className,
  ...props
}: SelectGroupProps) {
  return (
    <div className={cn("py-0.5", className)} {...props}>
      <div className="px-2 py-1 text-[9px] font-medium text-muted-foreground uppercase tracking-wider">
        {label}
      </div>
      {children}
    </div>
  );
}

// ── SelectItem ───────────────────────────────────────────────────────────────

interface SelectItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  label?: string;
}

const SelectItem = forwardRef<HTMLDivElement, SelectItemProps>(
  ({ value, label, children, className, ...props }, ref) => {
    const ctx = useContext(SelectContext);
    const isSelected = ctx.value === value;

    const displayLabel =
      label ?? (typeof children === "string" ? children : value);

    return (
      <div
        ref={ref}
        role="option"
        aria-selected={isSelected}
        onClick={() => ctx.onSelect(value, displayLabel)}
        className={cn(
          "flex items-center px-2 py-1 text-[11px] cursor-pointer rounded-sm mx-0.5",
          "hover:bg-accent transition-colors duration-75",
          isSelected && "bg-accent font-medium",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
SelectItem.displayName = "SelectItem";

export { Select, SelectGroup, SelectItem };
