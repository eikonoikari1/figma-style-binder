import {
  createContext,
  forwardRef,
  useContext,
  useState,
  type HTMLAttributes,
  type ButtonHTMLAttributes,
} from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface TabsContextValue {
  value: string;
  onChange: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue>({
  value: "",
  onChange: () => {},
});

interface TabsProps extends HTMLAttributes<HTMLDivElement> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

const Tabs = forwardRef<HTMLDivElement, TabsProps>(
  ({ value, defaultValue = "", onValueChange, children, className, ...props }, ref) => {
    const [internal, setInternal] = useState(defaultValue);
    const current = value ?? internal;
    const handleChange = (v: string) => {
      if (onValueChange) onValueChange(v);
      else setInternal(v);
    };

    return (
      <TabsContext.Provider value={{ value: current, onChange: handleChange }}>
        <div ref={ref} className={cn("flex flex-col h-full", className)} {...props}>
          {children}
        </div>
      </TabsContext.Provider>
    );
  }
);
Tabs.displayName = "Tabs";

const TabsList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, children, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex items-center gap-0.5 px-2 pt-2 pb-1 border-b border-border bg-background",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
);
TabsList.displayName = "TabsList";

interface TabsTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

const TabsTrigger = forwardRef<HTMLButtonElement, TabsTriggerProps>(
  ({ value, className, children, ...props }, ref) => {
    const ctx = useContext(TabsContext);
    const isActive = ctx.value === value;

    return (
      <button
        ref={ref}
        type="button"
        role="tab"
        aria-selected={isActive}
        onClick={() => ctx.onChange(value)}
        className={cn(
          "relative px-2.5 py-1.5 text-[11px] font-medium rounded-md cursor-pointer",
          "transition-colors duration-75 outline-none",
          isActive
            ? "text-foreground"
            : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
          className
        )}
        {...props}
      >
        {isActive && (
          <motion.div
            layoutId="tab-indicator"
            className="absolute inset-0 bg-accent rounded-md"
            transition={{ type: "spring", stiffness: 500, damping: 35 }}
          />
        )}
        <span className="relative z-10">{children}</span>
      </button>
    );
  }
);
TabsTrigger.displayName = "TabsTrigger";

interface TabsContentProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

const TabsContent = forwardRef<HTMLDivElement, TabsContentProps>(
  ({ value, className, children, ...props }, ref) => {
    const ctx = useContext(TabsContext);
    if (ctx.value !== value) return null;

    return (
      <div
        ref={ref}
        role="tabpanel"
        className={cn("flex-1 overflow-hidden", className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);
TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent };
