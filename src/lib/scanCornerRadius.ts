import type { CornerRadiusNodeInfo, CornerBindings, VariableInfo } from "../types";

export type NodeWithCorners = SceneNode & {
  topLeftRadius: number;
  topRightRadius: number;
  bottomLeftRadius: number;
  bottomRightRadius: number;
  boundVariables?: Record<string, { id: string } | undefined>;
};

export function hasCornerRadius(node: SceneNode): node is NodeWithCorners {
  return (
    "topLeftRadius" in node &&
    "topRightRadius" in node &&
    "bottomLeftRadius" in node &&
    "bottomRightRadius" in node
  );
}

export function hasNonZeroRadius(node: NodeWithCorners): boolean {
  return (
    node.topLeftRadius !== 0 ||
    node.topRightRadius !== 0 ||
    node.bottomLeftRadius !== 0 ||
    node.bottomRightRadius !== 0
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function resolveVariable(
  alias: { id: string } | undefined
): Promise<VariableInfo | undefined> {
  if (!alias) return undefined;
  try {
    const variable = await figma.variables.getVariableByIdAsync(alias.id);
    if (!variable) return undefined;
    const collection = await figma.variables.getVariableCollectionByIdAsync(
      variable.variableCollectionId
    );
    return {
      id: variable.id,
      name: variable.name,
      collectionName: collection?.name ?? "Unknown",
      collectionId: variable.variableCollectionId,
    };
  } catch {
    return undefined;
  }
}

/**
 * Extract info from a single corner-radius node. Async due to variable resolution.
 * Used for incremental updates from nodechange events.
 */
export async function extractCornerRadiusInfo(
  node: NodeWithCorners
): Promise<CornerRadiusNodeInfo> {
  const bv = node.boundVariables as
    | Record<string, { id: string } | undefined>
    | undefined;

  const bindings: CornerBindings = {};
  if (bv) {
    const [tl, tr, bl, br] = await Promise.all([
      resolveVariable(bv.topLeftRadius),
      resolveVariable(bv.topRightRadius),
      resolveVariable(bv.bottomLeftRadius),
      resolveVariable(bv.bottomRightRadius),
    ]);
    if (tl) bindings.tl = tl;
    if (tr) bindings.tr = tr;
    if (bl) bindings.bl = bl;
    if (br) bindings.br = br;
  }

  return {
    id: node.id,
    name: node.name,
    radii: {
      tl: round2(node.topLeftRadius),
      tr: round2(node.topRightRadius),
      bl: round2(node.bottomLeftRadius),
      br: round2(node.bottomRightRadius),
    },
    bindings,
  };
}

/**
 * Bulk scan — collects all corner-radius nodes and resolves variable bindings.
 * Used for initial page index build.
 */
export async function scanCornerRadius(
  nodes: readonly SceneNode[]
): Promise<CornerRadiusNodeInfo[]> {
  const seen = new Set<string>();
  const cornerNodes: NodeWithCorners[] = [];

  for (const node of nodes) {
    if (hasCornerRadius(node) && hasNonZeroRadius(node) && !seen.has(node.id)) {
      seen.add(node.id);
      cornerNodes.push(node);
    }
    if ("children" in node) {
      const found = (node as ChildrenMixin).findAll((n) =>
        hasCornerRadius(n)
      ) as NodeWithCorners[];
      for (const f of found) {
        if (!seen.has(f.id) && hasNonZeroRadius(f)) {
          seen.add(f.id);
          cornerNodes.push(f);
        }
      }
    }
  }

  // Resolve all in parallel
  return Promise.all(cornerNodes.map(extractCornerRadiusInfo));
}
