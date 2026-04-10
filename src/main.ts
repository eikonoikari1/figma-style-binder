import type {
  MainToUI,
  UIToMain,
  TextGroupBy,
  TextStyleInfo,
  TextProperties,
  VariableCollectionInfo,
  VariableListItem,
  CornerBindConfig,
} from "./types";
import { scanTextNodes } from "./lib/scanTextNodes";
import { groupTextNodes } from "./lib/groupTextNodes";
import { scanCornerRadius } from "./lib/scanCornerRadius";
import { groupCornerRadius } from "./lib/groupCornerRadius";

figma.showUI(__html__, { width: 320, height: 480, themeColors: true });
figma.skipInvisibleInstanceChildren = true;

let currentGroupBy: TextGroupBy = "all";
let debounceTimer: number | null = null;

// ── Helpers ──────────────────────────────────────────────────────────────────

function post(msg: MainToUI) {
  figma.ui.postMessage(msg);
}

function getScanTargets(): readonly SceneNode[] {
  const sel = figma.currentPage.selection;
  if (sel.length > 0) return sel;
  return figma.currentPage.children;
}

// ── Scanning ─────────────────────────────────────────────────────────────────

async function runScan() {
  const targets = getScanTargets();
  if (targets.length === 0) {
    post({ type: "NOTHING_TO_SCAN" });
    return;
  }

  post({ type: "SCANNING" });

  // Run both scans in parallel
  const [textInfos, radiusInfos] = await Promise.all([
    scanTextNodes(targets),
    scanCornerRadius(targets),
  ]);

  const textGroups = groupTextNodes(textInfos, currentGroupBy);
  const radiusGroups = groupCornerRadius(radiusInfos);

  post({ type: "TEXT_SCAN_RESULT", groups: textGroups, nodeInfos: textInfos });
  post({ type: "RADIUS_SCAN_RESULT", groups: radiusGroups });
}

function debouncedScan() {
  if (debounceTimer !== null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => runScan(), 300) as unknown as number;
}

// ── Text styles fetching ─────────────────────────────────────────────────────

function formatLineHeight(lh: LineHeight): string {
  if (lh.unit === "AUTO") return "Auto";
  if (lh.unit === "PIXELS") return `${lh.value}px`;
  return `${Math.round(lh.value * 100) / 100}%`;
}

function formatLetterSpacing(ls: LetterSpacing): string {
  if (ls.unit === "PIXELS") return `${ls.value}px`;
  return `${Math.round(ls.value * 100) / 100}%`;
}

async function fetchTextStyles() {
  const styles: TextStyleInfo[] = [];

  // Local styles
  const localStyles = await figma.getLocalTextStylesAsync();
  for (const s of localStyles) {
    styles.push({
      id: s.id,
      name: s.name,
      source: "local",
      properties: {
        fontFamily: s.fontName.family,
        fontStyle: s.fontName.style,
        fontSize: s.fontSize,
        lineHeight: formatLineHeight(s.lineHeight),
        letterSpacing: formatLetterSpacing(s.letterSpacing),
        textAlign: "LEFT", // styles don't carry alignment
      },
    });
  }

  // Library styles - try to get them if available
  try {
    const libStyles =
      await figma.teamLibrary.getAvailableLibraryTextStylesAsync();
    for (const ls of libStyles) {
      styles.push({
        id: ls.key, // library styles use key
        name: ls.name,
        source: "library",
        properties: {
          fontFamily: "",
          fontStyle: "",
          fontSize: 0,
          lineHeight: "",
          letterSpacing: "",
          textAlign: "",
        },
      });
    }
  } catch {
    // teamLibrary may not be available in all contexts
  }

  post({ type: "TEXT_STYLES_LIST", styles });
}

// ── Variables fetching ───────────────────────────────────────────────────────

async function fetchVariables() {
  const collections: VariableCollectionInfo[] = [];

  // Local collections
  const localCollections =
    await figma.variables.getLocalVariableCollectionsAsync();
  for (const col of localCollections) {
    const variables: VariableListItem[] = [];
    for (const varId of col.variableIds) {
      const v = await figma.variables.getVariableByIdAsync(varId);
      if (v && v.resolvedType === "FLOAT") {
        variables.push({
          id: v.id,
          name: v.name,
          collectionId: col.id,
          collectionName: col.name,
        });
      }
    }
    if (variables.length > 0) {
      collections.push({
        id: col.id,
        name: col.name,
        source: "local",
        variables,
      });
    }
  }

  // Library variable collections
  try {
    const libCollections =
      await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
    for (const lc of libCollections) {
      const libVars = await figma.teamLibrary.getVariablesInLibraryCollectionAsync(lc.key);
      const variables: VariableListItem[] = [];
      for (const lv of libVars) {
        if (lv.resolvedType === "FLOAT") {
          variables.push({
            id: lv.key, // library vars use key, need import later
            name: lv.name,
            collectionId: lc.key,
            collectionName: lc.name,
          });
        }
      }
      if (variables.length > 0) {
        collections.push({
          id: lc.key,
          name: lc.name,
          source: "library",
          variables,
        });
      }
    }
  } catch {
    // teamLibrary may not be available
  }

  post({ type: "VARIABLES_LIST", collections });
}

// ── Bind text style ──────────────────────────────────────────────────────────

async function bindTextStyle(nodeIds: string[], styleId: string) {
  let count = 0;

  // Check if this is a library style (key-based)
  let resolvedStyleId = styleId;
  if (!styleId.includes(":")) {
    // It's a library key, import it
    try {
      const imported = await figma.importStyleByKeyAsync(styleId);
      resolvedStyleId = imported.id;
    } catch (e) {
      post({ type: "BIND_ERROR", message: `Failed to import library style` });
      return;
    }
  }

  for (const id of nodeIds) {
    const node = await figma.getNodeByIdAsync(id);
    if (!node || node.type !== "TEXT") continue;
    const textNode = node as TextNode;

    // Load all fonts used in this text node
    try {
      const fontName = textNode.fontName;
      if (fontName === figma.mixed) {
        const len = textNode.characters.length;
        for (let i = 0; i < len; i++) {
          const f = textNode.getRangeFontName(i, i + 1) as FontName;
          await figma.loadFontAsync(f);
        }
      } else {
        await figma.loadFontAsync(fontName);
      }

      // Also load the target style's font
      const style = await figma.getStyleByIdAsync(resolvedStyleId);
      if (style && style.type === "TEXT") {
        await figma.loadFontAsync((style as TextStyle).fontName);
      }

      await textNode.setTextStyleIdAsync(resolvedStyleId);
      count++;
    } catch (e) {
      // Skip nodes that fail
    }
  }

  post({ type: "BIND_COMPLETE", tab: "text", count });
  runScan(); // Rescan to update UI
}

// ── Bind corner radius ───────────────────────────────────────────────────────

async function resolveVariableForBinding(
  varIdOrKey: string
): Promise<Variable | null> {
  // Try as local variable ID first
  try {
    const v = await figma.variables.getVariableByIdAsync(varIdOrKey);
    if (v) return v;
  } catch {}

  // Try as library key
  try {
    const imported = await figma.variables.importVariableByKeyAsync(varIdOrKey);
    return imported;
  } catch {}

  return null;
}

function resolveCornerBindings(config: CornerBindConfig): {
  tl?: string;
  tr?: string;
  bl?: string;
  br?: string;
} {
  if (config.mode === "all" && config.all) {
    return { tl: config.all, tr: config.all, bl: config.all, br: config.all };
  }
  if (config.mode === "axis") {
    // tb = top pair (TL + TR), lr = bottom pair (BL + BR)
    return {
      tl: config.tb,
      tr: config.tb,
      bl: config.lr,
      br: config.lr,
    };
  }
  // individual
  return {
    tl: config.tl,
    tr: config.tr,
    bl: config.bl,
    br: config.br,
  };
}

async function bindCornerRadius(
  nodeIds: string[],
  config: CornerBindConfig
) {
  const corners = resolveCornerBindings(config);
  let count = 0;

  // Pre-resolve variables
  const varCache = new Map<string, Variable | null>();
  for (const vId of [corners.tl, corners.tr, corners.bl, corners.br]) {
    if (vId && !varCache.has(vId)) {
      varCache.set(vId, await resolveVariableForBinding(vId));
    }
  }

  const fields = [
    { field: "topLeftRadius" as const, varId: corners.tl },
    { field: "topRightRadius" as const, varId: corners.tr },
    { field: "bottomLeftRadius" as const, varId: corners.bl },
    { field: "bottomRightRadius" as const, varId: corners.br },
  ];

  for (const id of nodeIds) {
    const node = await figma.getNodeByIdAsync(id);
    if (!node || !("topLeftRadius" in node)) continue;

    try {
      for (const { field, varId } of fields) {
        if (varId) {
          const variable = varCache.get(varId);
          if (variable) {
            (node as SceneNode & { setBoundVariable: Function }).setBoundVariable(
              field,
              variable
            );
          }
        }
      }
      count++;
    } catch {
      // Skip nodes that fail
    }
  }

  post({ type: "BIND_COMPLETE", tab: "radius", count });
  runScan();
}

// ── Message handler ──────────────────────────────────────────────────────────

figma.ui.onmessage = async (msg: UIToMain) => {
  switch (msg.type) {
    case "READY":
      await Promise.all([runScan(), fetchTextStyles(), fetchVariables()]);
      break;

    case "SCAN":
      currentGroupBy = msg.groupBy;
      await runScan();
      break;

    case "SET_TEXT_GROUP_BY":
      currentGroupBy = msg.groupBy;
      await runScan();
      break;

    case "BIND_TEXT_STYLE":
      await bindTextStyle(msg.nodeIds, msg.styleId);
      break;

    case "BIND_CORNER_RADIUS":
      await bindCornerRadius(msg.nodeIds, msg.config);
      break;

    case "SELECT_NODES": {
      const nodes: SceneNode[] = [];
      for (const id of msg.nodeIds) {
        const node = await figma.getNodeByIdAsync(id);
        if (node) nodes.push(node as SceneNode);
      }
      if (nodes.length > 0) {
        figma.currentPage.selection = nodes;
        figma.viewport.scrollAndZoomIntoView(nodes);
      }
      break;
    }

    case "FETCH_STYLES":
      await fetchTextStyles();
      break;

    case "FETCH_VARIABLES":
      await fetchVariables();
      break;
  }
};

// ── Selection / page change listeners ────────────────────────────────────────

figma.on("selectionchange", debouncedScan);
figma.on("currentpagechange", debouncedScan);
