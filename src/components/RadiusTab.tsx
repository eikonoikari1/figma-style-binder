import { useState, useMemo } from "react";
import type {
  CornerRadiusGroup,
  VariableCollectionInfo,
  CornerBindConfig,
  CornerBindMode,
} from "../types";
import { AnimatePresence, motion } from "framer-motion";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Select, SelectGroup, SelectItem } from "./ui/select";
import { cn } from "@/lib/utils";

type BoundFilter = "all" | "bound" | "unbound";

// ── Corner visual ────────────────────────────────────────────────────────────

function CornerVisual({
  radii,
  bindings,
  size = 28,
}: {
  radii: CornerRadiusGroup["radii"];
  bindings: CornerRadiusGroup["bindings"];
  size?: number;
}) {
  const corners = [
    { key: "tl", r: radii.tl, bound: !!bindings.tl, label: bindings.tl?.name, x: 0, y: 0 },
    { key: "tr", r: radii.tr, bound: !!bindings.tr, label: bindings.tr?.name, x: 1, y: 0 },
    { key: "bl", r: radii.bl, bound: !!bindings.bl, label: bindings.bl?.name, x: 0, y: 1 },
    { key: "br", r: radii.br, bound: !!bindings.br, label: bindings.br?.name, x: 1, y: 1 },
  ];

  const maxR = Math.max(radii.tl, radii.tr, radii.bl, radii.br, 1);
  const s = size - 2; // inner size
  const scale = (s * 0.45) / maxR;
  const clamp = (r: number) => Math.min(r * scale, s / 2);
  const rtl = clamp(radii.tl);
  const rtr = clamp(radii.tr);
  const rbl = clamp(radii.bl);
  const rbr = clamp(radii.br);

  // Build path with individual corner radii
  const d = [
    `M ${1 + rtl} 1`,
    `L ${1 + s - rtr} 1`,
    rtr > 0 ? `A ${rtr} ${rtr} 0 0 1 ${1 + s} ${1 + rtr}` : `L ${1 + s} 1`,
    `L ${1 + s} ${1 + s - rbr}`,
    rbr > 0 ? `A ${rbr} ${rbr} 0 0 1 ${1 + s - rbr} ${1 + s}` : `L ${1 + s} ${1 + s}`,
    `L ${1 + rbl} ${1 + s}`,
    rbl > 0 ? `A ${rbl} ${rbl} 0 0 1 1 ${1 + s - rbl}` : `L 1 ${1 + s}`,
    `L 1 ${1 + rtl}`,
    rtl > 0 ? `A ${rtl} ${rtl} 0 0 1 ${1 + rtl} 1` : `L 1 1`,
    "Z",
  ].join(" ");

  return (
    <div className="flex items-center gap-1.5">
      {/* Mini preview */}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <path d={d} fill="none" stroke="currentColor" strokeWidth={1} className="text-muted-foreground" />
      </svg>
      {/* Corner values */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-0 text-[9px]">
        {corners.map((c) => (
          <span
            key={c.key}
            className={cn(
              "tabular-nums",
              c.bound ? "text-emerald-600" : "text-muted-foreground"
            )}
            title={c.bound ? c.label : undefined}
          >
            <span className="text-[8px] opacity-50">{c.key}</span>{" "}
            {c.bound ? c.label : `${c.r}px`}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Corner bind config ───────────────────────────────────────────────────────

function CornerBindConfigurator({
  config,
  onChange,
  collections,
}: {
  config: CornerBindConfig;
  onChange: (config: CornerBindConfig) => void;
  collections: VariableCollectionInfo[];
}) {
  const modes: { value: CornerBindMode; label: string }[] = [
    { value: "all", label: "All" },
    { value: "axis", label: "LR/TB" },
    { value: "individual", label: "Each" },
  ];

  const varSelector = (
    field: string,
    value: string | undefined,
    onSet: (v: string) => void
  ) => (
    <Select
      value={value || ""}
      onValueChange={onSet}
      placeholder="Variable..."
    >
      {collections.map((col) => (
        <SelectGroup key={col.id} label={col.name}>
          {col.variables.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.name}
            </SelectItem>
          ))}
        </SelectGroup>
      ))}
    </Select>
  );

  return (
    <div className="flex flex-col gap-1.5">
      {/* Mode toggle */}
      <div className="flex items-center gap-1">
        <span className="text-[9px] text-muted-foreground">Corners:</span>
        {modes.map((m) => (
          <button
            key={m.value}
            onClick={() => onChange({ ...config, mode: m.value })}
            className={cn(
              "px-1.5 py-0.5 text-[9px] rounded-sm cursor-pointer transition-colors",
              config.mode === m.value
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-accent"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Selectors based on mode */}
      {config.mode === "all" && (
        <div>{varSelector("all", config.all, (v) => onChange({ ...config, all: v }))}</div>
      )}

      {config.mode === "axis" && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-10">Top</span>
            {varSelector("tb", config.tb, (v) => onChange({ ...config, tb: v }))}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-10">Bottom</span>
            {varSelector("lr", config.lr, (v) => onChange({ ...config, lr: v }))}
          </div>
        </div>
      )}

      {config.mode === "individual" && (
        <div className="grid grid-cols-2 gap-1">
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-4">TL</span>
            <div className="flex-1">
              {varSelector("tl", config.tl, (v) => onChange({ ...config, tl: v }))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-4">TR</span>
            <div className="flex-1">
              {varSelector("tr", config.tr, (v) => onChange({ ...config, tr: v }))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-4">BL</span>
            <div className="flex-1">
              {varSelector("bl", config.bl, (v) => onChange({ ...config, bl: v }))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[9px] text-muted-foreground w-4">BR</span>
            <div className="flex-1">
              {varSelector("br", config.br, (v) => onChange({ ...config, br: v }))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Props ────────────────────────────────────────────────────────────────────

interface RadiusTabProps {
  groups: CornerRadiusGroup[];
  collections: VariableCollectionInfo[];
  scanning: boolean;
  empty: boolean;
  bindResult: number | null;
  onBindVariable: (nodeIds: string[], config: CornerBindConfig) => void;
  onSelectNodes: (nodeIds: string[]) => void;
}

export function RadiusTab({
  groups,
  collections,
  scanning,
  empty,
  bindResult,
  onBindVariable,
  onSelectNodes,
}: RadiusTabProps) {
  const [boundFilter, setBoundFilter] = useState<BoundFilter>("all");
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (boundFilter === "all") return groups;
    return groups.filter((g) =>
      boundFilter === "bound" ? g.boundCount > 0 : g.unboundCount > 0
    );
  }, [groups, boundFilter]);

  if (scanning) {
    return (
      <div className="flex items-center justify-center h-full p-4">
        <motion.div
          className="w-4 h-4 rounded-full bg-foreground/20"
          animate={{ scale: [1, 1.3, 1], opacity: [0.3, 0.7, 0.3] }}
          transition={{ duration: 1, repeat: Infinity }}
        />
      </div>
    );
  }

  if (empty || groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-4 text-muted-foreground">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          {groups.length === 0 ? (
            <p className="text-[11px]">No frames with corner radius found</p>
          ) : (
            <>
              <motion.svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="mx-auto mb-2 text-emerald-500"
              >
                <motion.path
                  d="M5 13l4 4L19 7"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.4, delay: 0.1 }}
                />
              </motion.svg>
              <p className="text-[11px]">All corners are bound to variables</p>
            </>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Filter bar */}
      <div className="flex items-center gap-1.5 p-2 border-b border-border">
        <span className="text-[10px] text-muted-foreground shrink-0">Show:</span>
        <div className="flex gap-0.5">
          {(["all", "bound", "unbound"] as BoundFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => setBoundFilter(f)}
              className={cn(
                "px-1.5 py-0.5 text-[10px] rounded-sm cursor-pointer transition-colors capitalize",
                boundFilter === f
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Bind result toast */}
      <AnimatePresence>
        {bindResult !== null && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="px-2 py-1.5 bg-emerald-50 text-emerald-700 text-[10px] border-b border-emerald-200"
          >
            Bound {bindResult} node{bindResult !== 1 ? "s" : ""}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Group list */}
      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="popLayout">
          {filtered.map((group) => (
            <RadiusGroupRow
              key={group.key}
              group={group}
              collections={collections}
              expanded={expandedGroup === group.key}
              onToggle={() =>
                setExpandedGroup(
                  expandedGroup === group.key ? null : group.key
                )
              }
              onBindVariable={onBindVariable}
              onSelectNodes={onSelectNodes}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Group row ────────────────────────────────────────────────────────────────

function RadiusGroupRow({
  group,
  collections,
  expanded,
  onToggle,
  onBindVariable,
  onSelectNodes,
}: {
  group: CornerRadiusGroup;
  collections: VariableCollectionInfo[];
  expanded: boolean;
  onToggle: () => void;
  onBindVariable: (nodeIds: string[], config: CornerBindConfig) => void;
  onSelectNodes: (nodeIds: string[]) => void;
}) {
  const [bindConfig, setBindConfig] = useState<CornerBindConfig>({
    mode: "all",
  });

  const hasVar =
    bindConfig.mode === "all"
      ? !!bindConfig.all
      : bindConfig.mode === "axis"
        ? !!(bindConfig.tb || bindConfig.lr)
        : !!(bindConfig.tl || bindConfig.tr || bindConfig.bl || bindConfig.br);

  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="border-b border-border"
    >
      {/* Header */}
      <button
        onClick={onToggle}
        className="flex items-center gap-1.5 w-full px-2 py-1.5 text-left hover:bg-accent/50 transition-colors cursor-pointer"
      >
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          className={cn(
            "shrink-0 transition-transform duration-100",
            expanded && "rotate-90"
          )}
        >
          <path d="M2 1L6 4L2 7" fill="currentColor" />
        </svg>
        <div className="flex-1 min-w-0">
          <CornerVisual radii={group.radii} bindings={group.bindings} />
        </div>
        <Badge variant="count">{group.count}</Badge>
        {group.unboundCount > 0 && (
          <Badge variant="unbound">
            {group.unboundCount === group.count ? "unbound" : `${group.unboundCount} unbound`}
          </Badge>
        )}
        {group.boundCount > 0 && group.unboundCount === 0 && (
          <Badge variant="bound">bound</Badge>
        )}
      </button>

      {/* Expanded panel */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden"
          >
            <div className="px-2 pb-2 flex flex-col gap-1.5">
              <CornerBindConfigurator
                config={bindConfig}
                onChange={setBindConfig}
                collections={collections}
              />

              <div className="flex gap-1">
                <Button
                  size="xs"
                  variant="primary"
                  disabled={!hasVar}
                  onClick={() => onBindVariable(group.nodeIds, bindConfig)}
                >
                  Bind
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => onSelectNodes(group.nodeIds)}
                >
                  Select on canvas
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
