// ── Text types ───────────────────────────────────────────────────────────────

export interface TextProperties {
  fontFamily: string;
  fontStyle: string;
  fontSize: number;
  lineHeight: string; // e.g. "Auto", "24px", "150%"
  letterSpacing: string; // e.g. "0%", "-2%", "0.5px"
  textAlign: string;
}

export interface TextNodeInfo {
  id: string;
  name: string;
  properties: TextProperties;
  textStyleId: string | null; // null if unbound or mixed
  textStyleName: string | null;
  isBound: boolean;
}

export interface TextGroup {
  key: string;
  properties: Partial<TextProperties>;
  nodeIds: string[];
  count: number;
  boundCount: number;
  unboundCount: number;
}

export type TextGroupBy =
  | "all"
  | "fontFamily"
  | "fontStyle"
  | "fontSize"
  | "lineHeight"
  | "letterSpacing"
  | "textAlign";

// ── Corner radius types ──────────────────────────────────────────────────────

export interface CornerRadii {
  tl: number;
  tr: number;
  bl: number;
  br: number;
}

export interface VariableInfo {
  id: string;
  name: string;
  collectionName: string;
  collectionId: string;
}

export interface CornerBindings {
  tl?: VariableInfo;
  tr?: VariableInfo;
  bl?: VariableInfo;
  br?: VariableInfo;
}

export interface CornerRadiusNodeInfo {
  id: string;
  name: string;
  radii: CornerRadii;
  bindings: CornerBindings;
}

export interface CornerRadiusGroup {
  key: string;
  radii: CornerRadii;
  nodeIds: string[];
  count: number;
  boundCount: number; // nodes where ALL corners are bound
  unboundCount: number;
  bindings: CornerBindings; // representative bindings from first node
}

// ── Variable / Style list types ──────────────────────────────────────────────

export interface TextStyleInfo {
  id: string;
  name: string;
  source: "local" | "library";
  properties: TextProperties;
}

export interface VariableCollectionInfo {
  id: string;
  name: string;
  source: "local" | "library";
  variables: VariableListItem[];
}

export interface VariableListItem {
  id: string;
  name: string;
  collectionId: string;
  collectionName: string;
}

// ── Corner bind mode ─────────────────────────────────────────────────────────

export type CornerBindMode = "all" | "axis" | "individual";

export interface CornerBindConfig {
  mode: CornerBindMode;
  // In "all" mode, just variableId applies to all 4
  // In "axis" mode, lrVariableId for left+right, tbVariableId for top+bottom
  // In "individual" mode, each corner has its own
  all?: string;
  lr?: string;
  tb?: string;
  tl?: string;
  tr?: string;
  bl?: string;
  br?: string;
}

// ── Messages ─────────────────────────────────────────────────────────────────

export type MainToUI =
  | { type: "TEXT_SCAN_RESULT"; groups: TextGroup[]; nodeInfos: TextNodeInfo[] }
  | { type: "RADIUS_SCAN_RESULT"; groups: CornerRadiusGroup[] }
  | { type: "TEXT_STYLES_LIST"; styles: TextStyleInfo[] }
  | { type: "VARIABLES_LIST"; collections: VariableCollectionInfo[] }
  | { type: "SCANNING" }
  | { type: "BIND_COMPLETE"; tab: "text" | "radius"; count: number }
  | { type: "BIND_ERROR"; message: string }
  | { type: "NOTHING_TO_SCAN" };

export type UIToMain =
  | { type: "READY" }
  | { type: "SCAN"; groupBy: TextGroupBy }
  | { type: "SET_TEXT_GROUP_BY"; groupBy: TextGroupBy }
  | { type: "BIND_TEXT_STYLE"; nodeIds: string[]; styleId: string }
  | { type: "BIND_CORNER_RADIUS"; nodeIds: string[]; config: CornerBindConfig }
  | { type: "SELECT_NODES"; nodeIds: string[] }
  | { type: "FETCH_STYLES" }
  | { type: "FETCH_VARIABLES" };
