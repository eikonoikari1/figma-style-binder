import { useState, useMemo } from "react";
import type {
  TextGroup,
  TextNodeInfo,
  TextStyleInfo,
  TextGroupBy,
  TextGroupByField,
} from "../types";
import { AnimatePresence, motion } from "framer-motion";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Select, SelectGroup, SelectItem } from "./ui/select";
import { cn } from "@/lib/utils";

// ── Constants ────────────────────────────────────────────────────────────────

type BoundFilter = "all" | "bound" | "unbound";

const GROUP_BY_OPTIONS: { value: TextGroupByField; label: string }[] = [
  { value: "fontFamily", label: "Font" },
  { value: "fontStyle", label: "Weight" },
  { value: "fontSize", label: "Size" },
  { value: "lineHeight", label: "LH" },
  { value: "letterSpacing", label: "LS" },
  { value: "textAlign", label: "Align" },
];

const PROP_LABELS: Record<string, string> = {
  fontFamily: "Font",
  fontStyle: "Weight",
  fontSize: "Size",
  lineHeight: "Line height",
  letterSpacing: "Letter spacing",
  textAlign: "Alignment",
};

// ── Style hierarchy helper ───────────────────────────────────────────────────

interface StyleTreeNode {
  label: string;
  style?: TextStyleInfo;
  children: StyleTreeNode[];
}

function buildStyleTree(styles: TextStyleInfo[]): StyleTreeNode[] {
  const root: StyleTreeNode[] = [];

  function insert(
    tree: StyleTreeNode[],
    parts: string[],
    style: TextStyleInfo
  ) {
    if (parts.length === 1) {
      tree.push({ label: parts[0], style, children: [] });
      return;
    }
    const [head, ...rest] = parts;
    let node = tree.find((n) => n.label === head && !n.style);
    if (!node) {
      node = { label: head, children: [] };
      tree.push(node);
    }
    insert(node.children, rest, style);
  }

  for (const s of styles.filter((s) => s.source === "local")) {
    insert(root, s.name.split("/"), s);
  }

  return root;
}

// ── Format property value for display ────────────────────────────────────────

function formatPropValue(key: string, value: any): string {
  if (value === undefined || value === null) return "—";
  if (key === "fontSize") return `${value}px`;
  return String(value);
}

// ── Props ────────────────────────────────────────────────────────────────────

interface TextTabProps {
  groups: TextGroup[];
  nodeInfos: TextNodeInfo[];
  styles: TextStyleInfo[];
  groupBy: TextGroupBy;
  scanning: boolean;
  empty: boolean;
  bindResult: number | null;
  onGroupByChange: (gb: TextGroupBy) => void;
  onBindStyle: (nodeIds: string[], styleId: string) => void;
  onSelectNodes: (nodeIds: string[]) => void;
}

export function TextTab({
  groups,
  nodeInfos,
  styles,
  groupBy,
  scanning,
  empty,
  bindResult,
  onGroupByChange,
  onBindStyle,
  onSelectNodes,
}: TextTabProps) {
  const [boundFilter, setBoundFilter] = useState<BoundFilter>("all");
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (boundFilter === "all") return groups;
    return groups.filter((g) =>
      boundFilter === "bound" ? g.boundCount > 0 : g.unboundCount > 0
    );
  }, [groups, boundFilter]);

  const styleTree = useMemo(() => buildStyleTree(styles), [styles]);
  const libStyles = useMemo(
    () => styles.filter((s) => s.source === "library"),
    [styles]
  );

  // Toggle a field in the groupBy array
  const toggleGroupField = (field: TextGroupByField) => {
    const current = groupBy;
    const idx = current.indexOf(field);
    let next: TextGroupBy;
    if (idx >= 0) {
      next = current.filter((f) => f !== field);
    } else {
      next = [...current, field];
    }
    onGroupByChange(next);
  };

  const isAllSelected = groupBy.length === 0;

  if (scanning) {
    return (
      <div className="flex items-center justify-center h-full p-4">
        <motion.div
          className="w-3 h-3 rounded-full bg-foreground/20"
          animate={{ scale: [1, 1.3, 1], opacity: [0.3, 0.7, 0.3] }}
          transition={{ duration: 1, repeat: Infinity }}
        />
      </div>
    );
  }

  if (empty || (groups.length === 0 && nodeInfos.length === 0)) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-muted-foreground">
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <p className="text-[11px]">No text elements found</p>
          <p className="text-[10px] mt-1 opacity-60">Select elements or switch pages</p>
        </motion.div>
      </div>
    );
  }

  if (groups.length === 0 && nodeInfos.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-muted-foreground">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <motion.svg
            width="20"
            height="20"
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
          <p className="text-[11px]">All text elements are styled</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex flex-col gap-1.5 px-2 py-2 border-b border-border">
        {/* Group by — multi-select chips */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-muted-foreground w-10 shrink-0">Group</span>
          <div className="flex flex-wrap gap-0.5">
            <button
              onClick={() => onGroupByChange([])}
              className={cn(
                "px-1.5 py-0.5 text-[10px] rounded-sm cursor-pointer transition-colors",
                isAllSelected
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-accent"
              )}
            >
              All
            </button>
            {GROUP_BY_OPTIONS.map((opt) => {
              const isActive = groupBy.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  onClick={() => toggleGroupField(opt.value)}
                  className={cn(
                    "px-1.5 py-0.5 text-[10px] rounded-sm cursor-pointer transition-colors",
                    isActive
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-accent"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bound filter */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] text-muted-foreground w-10 shrink-0">Filter</span>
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
            <TextGroupRow
              key={group.key}
              group={group}
              groupBy={groupBy}
              styles={styles}
              styleTree={styleTree}
              libStyles={libStyles}
              expanded={expandedGroup === group.key}
              onToggle={() =>
                setExpandedGroup(
                  expandedGroup === group.key ? null : group.key
                )
              }
              onBindStyle={onBindStyle}
              onSelectNodes={onSelectNodes}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ── Group row ────────────────────────────────────────────────────────────────

function TextGroupRow({
  group,
  groupBy,
  styles,
  styleTree,
  libStyles,
  expanded,
  onToggle,
  onBindStyle,
  onSelectNodes,
}: {
  group: TextGroup;
  groupBy: TextGroupBy;
  styles: TextStyleInfo[];
  styleTree: StyleTreeNode[];
  libStyles: TextStyleInfo[];
  expanded: boolean;
  onToggle: () => void;
  onBindStyle: (nodeIds: string[], styleId: string) => void;
  onSelectNodes: (nodeIds: string[]) => void;
}) {
  const [selectedStyle, setSelectedStyle] = useState<string>("");

  const p = group.properties;

  // Build a compact summary for the collapsed row
  const summaryParts: string[] = [];
  if (p.fontFamily) summaryParts.push(p.fontFamily);
  if (p.fontStyle) summaryParts.push(p.fontStyle);
  if (p.fontSize !== undefined) summaryParts.push(`${p.fontSize}px`);
  if (p.lineHeight) summaryParts.push(p.lineHeight);
  if (p.letterSpacing && p.letterSpacing !== "0%")
    summaryParts.push(`ls:${p.letterSpacing}`);
  if (p.textAlign) summaryParts.push(p.textAlign);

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
        className="flex items-center gap-1.5 w-full px-2 py-1.5 text-left hover:bg-accent/40 transition-colors cursor-pointer"
      >
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          className={cn(
            "shrink-0 text-muted-foreground transition-transform duration-100",
            expanded && "rotate-90"
          )}
        >
          <path d="M2 1L6 4L2 7" fill="currentColor" />
        </svg>
        <span className="flex-1 text-[10px] truncate tabular-nums">
          {summaryParts.join(" · ")}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <Badge variant="count">{group.count}</Badge>
          {group.unboundCount > 0 && (
            <Badge variant="unbound">
              {group.unboundCount === group.count
                ? "unbound"
                : `${group.unboundCount}`}
            </Badge>
          )}
          {group.boundCount > 0 && group.unboundCount === 0 && (
            <Badge variant="bound">bound</Badge>
          )}
        </div>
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
            <div className="px-2 pb-2 pt-0.5 flex flex-col gap-2">
              {/* Properties grid */}
              <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                {Object.entries(p).map(([key, val]) =>
                  val !== undefined ? (
                    <div key={key} className="contents">
                      <span className="text-[9px] text-muted-foreground">
                        {PROP_LABELS[key] || key}
                      </span>
                      <span className="text-[10px] tabular-nums">
                        {formatPropValue(key, val)}
                      </span>
                    </div>
                  ) : null
                )}
              </div>

              {/* Style selector */}
              <Select
                value={selectedStyle}
                onValueChange={setSelectedStyle}
                placeholder="Choose text style..."
              >
                {styleTree.length > 0 && (
                  <SelectGroup label="Local">
                    <StyleTreeItems nodes={styleTree} />
                  </SelectGroup>
                )}
                {libStyles.length > 0 && (
                  <SelectGroup label="Library">
                    {libStyles.map((s) => (
                      <SelectItem key={s.id} value={s.id} label={s.name}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </Select>

              {/* Actions */}
              <div className="flex gap-1">
                <Button
                  size="xs"
                  variant="primary"
                  disabled={!selectedStyle}
                  onClick={() => onBindStyle(group.nodeIds, selectedStyle)}
                >
                  Bind style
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

// ── Style tree recursive renderer ────────────────────────────────────────────

function StyleTreeItems({ nodes }: { nodes: StyleTreeNode[] }) {
  return (
    <>
      {nodes.map((node) =>
        node.style ? (
          <SelectItem
            key={node.style.id}
            value={node.style.id}
            label={node.style.name}
          >
            {node.style.name.split("/").pop()}
          </SelectItem>
        ) : (
          <SelectGroup key={node.label} label={node.label}>
            <StyleTreeItems nodes={node.children} />
          </SelectGroup>
        )
      )}
    </>
  );
}
