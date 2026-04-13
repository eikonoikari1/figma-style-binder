import type {
  MainToUI,
  UIToMain,
  TextNodeInfo,
  TextStyleInfo,
  VariableCollectionInfo,
  VariableListItem,
  CornerBindConfig,
  CornerRadiusNodeInfo,
} from "./types";
import { scanTextNodes, extractTextNodeInfo } from "./lib/scanTextNodes";
import {
  scanCornerRadius,
  extractCornerRadiusInfo,
  hasCornerRadius,
  hasNonZeroRadius,
  type NodeWithCorners,
} from "./lib/scanCornerRadius";

figma.showUI(__html__, { width: 320, height: 480, themeColors: true });
figma.skipInvisibleInstanceChildren = true;

// ── Persistent page index ────────────────────────────────────────────────────

const textIndex = new Map<string, TextNodeInfo>();
const cornerIndex = new Map<string, CornerRadiusNodeInfo>();
let indexedPageId: string | null = null;
let currentPageRef: PageNode | null = null;

// ── Helpers ──────────────────────────────────────────────────────────────────

function post(msg: MainToUI) {
  figma.ui.postMessage(msg);
}

// ── Post current view (filtered by selection) ────────────────────────────────

function postCurrentView() {
  const sel = figma.currentPage.selection;

  if (sel.length === 0) {
    // No selection — show entire page index
    post({ type: "TEXT_SCAN_RESULT", nodeInfos: [...textIndex.values()] });
    post({ type: "RADIUS_SCAN_RESULT", nodeInfos: [...cornerIndex.values()] });
    return;
  }

  // Collect all descendant IDs from selection
  const selectedIds = new Set<string>();
  for (const node of sel) {
    selectedIds.add(node.id);
    if ("children" in node) {
      // findAll walks all descendants and returns them
      (node as ChildrenMixin).findAll((n) => {
        selectedIds.add(n.id);
        return false; // don't collect, just iterate
      });
    }
  }

  // Filter indices — instant Map value iteration + Set lookup
  const textResults: TextNodeInfo[] = [];
  for (const info of textIndex.values()) {
    if (selectedIds.has(info.id)) textResults.push(info);
  }

  const cornerResults: CornerRadiusNodeInfo[] = [];
  for (const info of cornerIndex.values()) {
    if (selectedIds.has(info.id)) cornerResults.push(info);
  }

  post({ type: "TEXT_SCAN_RESULT", nodeInfos: textResults });
  post({ type: "RADIUS_SCAN_RESULT", nodeInfos: cornerResults });
}

// ── Build page index (initial full scan) ─────────────────────────────────────

async function buildPageIndex() {
  const pageId = figma.currentPage.id;
  if (pageId === indexedPageId) {
    // Already indexed — just post current view
    postCurrentView();
    return;
  }

  // Clean up old page listener
  teardownPageListener();

  post({ type: "SCANNING" });

  textIndex.clear();
  cornerIndex.clear();

  // Full scan using page-level APIs (fastest)
  const [textInfos, cornerInfos] = await Promise.all([
    scanTextNodes(figma.currentPage.children),
    scanCornerRadius(figma.currentPage.children),
  ]);

  for (const info of textInfos) textIndex.set(info.id, info);
  for (const info of cornerInfos) cornerIndex.set(info.id, info);

  indexedPageId = pageId;
  currentPageRef = figma.currentPage;

  // Register incremental listeners
  setupPageListener();

  console.log(
    `[Style Binder] Page indexed: ${textIndex.size} text nodes, ${cornerIndex.size} corner nodes`
  );

  postCurrentView();
}

// ── Incremental nodechange handler ───────────────────────────────────────────

const TEXT_PROPS = new Set([
  "characters",
  "fontSize",
  "fontName",
  "lineHeight",
  "letterSpacing",
  "textAlignHorizontal",
  "textStyleId",
  "name",
  "textCase",
  "textDecoration",
]);

const CORNER_PROPS = new Set([
  "cornerRadius",
  "topLeftRadius",
  "topRightRadius",
  "bottomLeftRadius",
  "bottomRightRadius",
  "name",
]);

function handleNodeChange(event: { nodeChanges: any[] }) {
  let dirty = false;

  for (const change of event.nodeChanges) {
    const node = change.node;
    const isRemoved = !node || node.removed;

    if (change.type === "DELETE") {
      // Node deleted — remove from indices
      // For subtree deletes, Figma only fires for the top parent.
      // Children are gone too — we need to clean stale entries.
      if (textIndex.delete(change.id)) dirty = true;
      if (cornerIndex.delete(change.id)) dirty = true;
      // We can't walk children of a deleted node. Stale children
      // get cleaned on next full postCurrentView filter.
      continue;
    }

    if (isRemoved) continue;

    if (change.type === "CREATE") {
      // New node created — could be a subtree. Walk to find relevant nodes.
      if (node.type === "TEXT") {
        const info = extractTextNodeInfo(node as TextNode);
        if (info) {
          textIndex.set(info.id, info);
          dirty = true;
        }
      }
      if (hasCornerRadius(node) && hasNonZeroRadius(node as NodeWithCorners)) {
        // Async — fire and forget, will post when done
        extractCornerRadiusInfo(node as NodeWithCorners).then((info) => {
          cornerIndex.set(info.id, info);
          postCurrentView();
        });
      }
      // Walk children of created subtree
      if ("children" in node) {
        const textChildren = (node as ChildrenMixin).findAll(
          (n: SceneNode) => n.type === "TEXT"
        ) as TextNode[];
        for (const tn of textChildren) {
          const info = extractTextNodeInfo(tn);
          if (info) {
            textIndex.set(info.id, info);
            dirty = true;
          }
        }
        const cornerChildren = (node as ChildrenMixin).findAll(
          (n: SceneNode) => hasCornerRadius(n) && hasNonZeroRadius(n as NodeWithCorners)
        ) as NodeWithCorners[];
        if (cornerChildren.length > 0) {
          Promise.all(cornerChildren.map(extractCornerRadiusInfo)).then(
            (infos) => {
              for (const info of infos) cornerIndex.set(info.id, info);
              postCurrentView();
            }
          );
        }
      }
      continue;
    }

    if (change.type === "PROPERTY_CHANGE") {
      const props: string[] = change.properties || [];

      // Check if any text-relevant properties changed
      if (node.type === "TEXT" && props.some((p: string) => TEXT_PROPS.has(p))) {
        const info = extractTextNodeInfo(node as TextNode);
        if (info) {
          textIndex.set(info.id, info);
          dirty = true;
        } else {
          // Node no longer qualifies (e.g. emptied characters)
          if (textIndex.delete(change.id)) dirty = true;
        }
      }

      // Check if any corner-relevant properties changed
      if (
        hasCornerRadius(node) &&
        props.some((p: string) => CORNER_PROPS.has(p))
      ) {
        if (hasNonZeroRadius(node as NodeWithCorners)) {
          extractCornerRadiusInfo(node as NodeWithCorners).then((info) => {
            cornerIndex.set(info.id, info);
            postCurrentView();
          });
        } else {
          if (cornerIndex.delete(change.id)) dirty = true;
        }
      }
    }
  }

  if (dirty) postCurrentView();
}

// ── Style change handler ─────────────────────────────────────────────────────
// When a style's properties change, nodes using it aren't reported as changed.
// We need to find and re-evaluate affected nodes.

function handleStyleChange(event: { styleChanges: any[] }) {
  const changedStyleIds = new Set<string>();
  for (const change of event.styleChanges) {
    if (change.type === "PROPERTY_CHANGE" || change.type === "DELETE") {
      changedStyleIds.add(change.id);
    }
  }

  if (changedStyleIds.size === 0) return;

  // Find text nodes referencing changed styles and re-extract
  let dirty = false;
  for (const [id, info] of textIndex) {
    if (info.textStyleId && changedStyleIds.has(info.textStyleId)) {
      // Style changed — re-resolve style name
      figma.getStyleByIdAsync(info.textStyleId).then((style) => {
        if (style) {
          info.textStyleName = style.name;
        } else {
          info.textStyleId = null;
          info.textStyleName = null;
          info.isBound = false;
        }
        postCurrentView();
      });
      dirty = true;
    }
  }

  if (dirty) postCurrentView();
}

// ── Page listener management ─────────────────────────────────────────────────

function setupPageListener() {
  if (currentPageRef) {
    currentPageRef.on("nodechange", handleNodeChange);
  }
  figma.on("stylechange", handleStyleChange as any);
}

function teardownPageListener() {
  if (currentPageRef) {
    currentPageRef.off("nodechange", handleNodeChange);
  }
  figma.off("stylechange", handleStyleChange as any);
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
  const seenIds = new Set<string>();

  try {
    const localStyles = await figma.getLocalTextStylesAsync();
    for (const s of localStyles) {
      if (seenIds.has(s.id)) continue;
      seenIds.add(s.id);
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
          textAlign: "LEFT",
        },
      });
    }
  } catch (e) {
    console.error("[Style Binder] Failed to fetch local text styles:", e);
  }

  try {
    const libStyles =
      await figma.teamLibrary.getAvailableLibraryTextStylesAsync();
    for (const ls of libStyles) {
      if (seenIds.has(ls.key)) continue;
      seenIds.add(ls.key);
      styles.push({
        id: ls.key,
        name: ls.name,
        source: "library",
        properties: {
          fontFamily: "", fontStyle: "", fontSize: 0,
          lineHeight: "", letterSpacing: "", textAlign: "",
        },
      });
    }
  } catch (e) {
    console.log("[Style Binder] Library styles not available:", e);
  }

  // Discover styles from indexed nodes
  for (const info of textIndex.values()) {
    if (info.textStyleId && !seenIds.has(info.textStyleId)) {
      seenIds.add(info.textStyleId);
      try {
        const style = await figma.getStyleByIdAsync(info.textStyleId);
        if (style && style.type === "TEXT") {
          const ts = style as TextStyle;
          styles.push({
            id: ts.id,
            name: ts.name,
            source: "local",
            properties: {
              fontFamily: ts.fontName.family,
              fontStyle: ts.fontName.style,
              fontSize: ts.fontSize,
              lineHeight: formatLineHeight(ts.lineHeight),
              letterSpacing: formatLetterSpacing(ts.letterSpacing),
              textAlign: "LEFT",
            },
          });
        }
      } catch {}
    }
  }

  console.log(`[Style Binder] Total text styles: ${styles.length}`);
  post({ type: "TEXT_STYLES_LIST", styles });
}

// ── Variables fetching ───────────────────────────────────────────────────────

async function fetchVariables() {
  const collections: VariableCollectionInfo[] = [];

  try {
    const allFloatVars = await figma.variables.getLocalVariablesAsync("FLOAT");
    const localCollections = await figma.variables.getLocalVariableCollectionsAsync();

    const colMap = new Map<string, { name: string; variables: VariableListItem[] }>();
    for (const col of localCollections) {
      colMap.set(col.id, { name: col.name, variables: [] });
    }
    for (const v of allFloatVars) {
      const col = colMap.get(v.variableCollectionId);
      if (col) {
        col.variables.push({
          id: v.id, name: v.name,
          collectionId: v.variableCollectionId, collectionName: col.name,
        });
      }
    }
    for (const [id, col] of colMap) {
      if (col.variables.length > 0) {
        collections.push({ id, name: col.name, source: "local", variables: col.variables });
      }
    }
  } catch (e) {
    console.error("[Style Binder] Failed to fetch local variables:", e);
  }

  try {
    const libCollections =
      await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
    for (const lc of libCollections) {
      const libVars =
        await figma.teamLibrary.getVariablesInLibraryCollectionAsync(lc.key);
      const variables: VariableListItem[] = [];
      for (const lv of libVars) {
        if (lv.resolvedType === "FLOAT") {
          variables.push({
            id: lv.key, name: lv.name,
            collectionId: lc.key, collectionName: lc.name,
          });
        }
      }
      if (variables.length > 0) {
        collections.push({ id: lc.key, name: lc.name, source: "library", variables });
      }
    }
  } catch (e) {
    console.log("[Style Binder] Library variables not available:", e);
  }

  console.log(
    `[Style Binder] Total variables: ${collections.reduce((s, c) => s + c.variables.length, 0)}`
  );
  post({ type: "VARIABLES_LIST", collections });
}

// ── Bind text style ──────────────────────────────────────────────────────────

async function bindTextStyle(nodeIds: string[], styleId: string) {
  let count = 0;

  let resolvedStyleId = styleId;
  if (!styleId.includes(":")) {
    try {
      const imported = await figma.importStyleByKeyAsync(styleId);
      resolvedStyleId = imported.id;
    } catch {
      post({ type: "BIND_ERROR", message: "Failed to import library style" });
      return;
    }
  }

  let targetFont: FontName | null = null;
  try {
    const style = await figma.getStyleByIdAsync(resolvedStyleId);
    if (style && style.type === "TEXT") {
      targetFont = (style as TextStyle).fontName;
      await figma.loadFontAsync(targetFont);
    }
  } catch {}

  for (const id of nodeIds) {
    const node = await figma.getNodeByIdAsync(id);
    if (!node || node.type !== "TEXT") continue;
    const textNode = node as TextNode;

    try {
      const fontName = textNode.fontName;
      if (fontName === figma.mixed) {
        const len = textNode.characters.length;
        for (let i = 0; i < len; i++) {
          await figma.loadFontAsync(textNode.getRangeFontName(i, i + 1) as FontName);
        }
      } else {
        await figma.loadFontAsync(fontName);
      }

      await textNode.setTextStyleIdAsync(resolvedStyleId);
      count++;

      // Update index directly (nodechange won't fire for our own writes reliably)
      const info = extractTextNodeInfo(textNode);
      if (info) {
        // Resolve style name
        const style = await figma.getStyleByIdAsync(resolvedStyleId);
        if (style) info.textStyleName = style.name;
        textIndex.set(info.id, info);
      }
    } catch (e) {
      console.error("[Style Binder] Failed to bind style to node:", id, e);
    }
  }

  post({ type: "BIND_COMPLETE", tab: "text", count });
  postCurrentView();
}

// ── Bind corner radius ───────────────────────────────────────────────────────

async function resolveVariableForBinding(varIdOrKey: string): Promise<Variable | null> {
  try {
    const v = await figma.variables.getVariableByIdAsync(varIdOrKey);
    if (v) return v;
  } catch {}
  try {
    return await figma.variables.importVariableByKeyAsync(varIdOrKey);
  } catch {}
  return null;
}

function resolveCornerBindings(config: CornerBindConfig) {
  if (config.mode === "all" && config.all) {
    return { tl: config.all, tr: config.all, bl: config.all, br: config.all };
  }
  if (config.mode === "axis") {
    return { tl: config.tb, tr: config.tb, bl: config.lr, br: config.lr };
  }
  return { tl: config.tl, tr: config.tr, bl: config.bl, br: config.br };
}

async function bindCornerRadius(nodeIds: string[], config: CornerBindConfig) {
  const corners = resolveCornerBindings(config);
  let count = 0;

  const varCache = new Map<string, Variable | null>();
  const uniqueIds = new Set(
    [corners.tl, corners.tr, corners.bl, corners.br].filter(Boolean) as string[]
  );
  await Promise.all(
    [...uniqueIds].map(async (id) => varCache.set(id, await resolveVariableForBinding(id)))
  );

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
          if (variable) (node as any).setBoundVariable(field, variable);
        }
      }
      count++;

      // Update index directly
      if (hasCornerRadius(node as SceneNode)) {
        const info = await extractCornerRadiusInfo(node as NodeWithCorners);
        cornerIndex.set(info.id, info);
      }
    } catch (e) {
      console.error("[Style Binder] Failed to bind corner radius:", id, e);
    }
  }

  post({ type: "BIND_COMPLETE", tab: "radius", count });
  postCurrentView();
}

// ── Message handler ──────────────────────────────────────────────────────────

figma.ui.onmessage = async (msg: UIToMain) => {
  switch (msg.type) {
    case "READY":
      await Promise.all([fetchTextStyles(), fetchVariables()]);
      await buildPageIndex();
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

// ── Selection change — instant filter from index ─────────────────────────────

figma.on("selectionchange", () => {
  // No debounce needed — postCurrentView is just Map filtering
  postCurrentView();
});

figma.on("currentpagechange", () => {
  indexedPageId = null; // force rebuild
  buildPageIndex();
});
