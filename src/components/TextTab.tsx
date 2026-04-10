import { useState, useMemo } from "react";
import type {
  TextGroup,
  TextNodeInfo,
  TextStyleInfo,
  TextGroupBy,
} from "../types";
import { AnimatePresence, motion } from "framer-motion";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Select, SelectGroup, SelectItem } from "./ui/select";
import { cn } from "@/lib/utils";

// ── Filter types ─────────────────────────────────────────────────────────────

type BoundFilter = "all" | "bound" | "unbound";

const GROUP_BY_OPTIONS: { value: TextGroupBy; label: string }[] = [
  { value: "all", label: "All properties" },
  { value: "fontFamily", label: "Font" },
  { value: "fontStyle", label: "Weight" },
  { value: "fontSize", label: "Size" },
  { value: "lineHeight", label: "Line height" },
  { value: "letterSpacing", label: "Letter spacing" },
  { value: "textAlign", label: "Alignment" },
];

// ── Style hierarchy helper ───────────────────────────────────────────────────

interface StyleTreeNode {
  label: string;
  style?: TextStyleInfo;
  children: StyleTreeNode[];
}

function buildStyleTree(styles: TextStyleInfo[]): StyleTreeNode[] {
  const root: StyleTreeNode[] = [];
  const localStyles = styles.filter((s) => s.source === "local");
  const libStyles = styles.filter((s) => s.source === "library");

  function insert(tree: StyleTreeNode[], parts: string[], style: TextStyleInfo) {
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

  for (const s of localStyles) {
    insert(root, s.name.split("/"), s);
  }

  return root;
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
          {nodeInfos.length === 0 ? (
            <p className="text-[11px]">No text elements found</p>
          ) : (
            <>
              <motion.svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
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
            </>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex flex-col gap-1.5 p-2 border-b border-border">
        {/* Group by */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground shrink-0">Group:</span>
          <div className="flex flex-wrap gap-0.5">
            {GROUP_BY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => onGroupByChange(opt.value)}
                className={cn(
                  "px-1.5 py-0.5 text-[10px] rounded-sm cursor-pointer transition-colors",
                  groupBy === opt.value
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-accent"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bound filter */}
        <div className="flex items-center gap-1.5">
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
  styles,
  styleTree,
  libStyles,
  expanded,
  onToggle,
  onBindStyle,
  onSelectNodes,
}: {
  group: TextGroup;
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
  const propLabel = [
    p.fontFamily,
    p.fontStyle,
    p.fontSize !== undefined ? `${p.fontSize}px` : null,
    p.lineHeight,
    p.letterSpacing && p.letterSpacing !== "0%" ? `ls:${p.letterSpacing}` : null,
    p.textAlign,
  ]
    .filter(Boolean)
    .join(" · ");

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
        <span className="flex-1 text-[10px] truncate font-medium">{propLabel}</span>
        <Badge variant="count">{group.count}</Badge>
        {group.unboundCount > 0 && (
          <Badge variant="unbound">{group.unboundCount} unbound</Badge>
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
                      <SelectItem key={s.id} value={s.id}>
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

// ── Style tree recursive renderer ────────────────────────────────────────────

function StyleTreeItems({ nodes }: { nodes: StyleTreeNode[] }) {
  return (
    <>
      {nodes.map((node) =>
        node.style ? (
          <SelectItem key={node.style.id} value={node.style.id}>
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
