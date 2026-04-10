import type { CornerRadiusNodeInfo, CornerBindings, VariableInfo } from "../types";

type NodeWithCorners = SceneNode & {
  topLeftRadius: number;
  topRightRadius: number;
  bottomLeftRadius: number;
  bottomRightRadius: number;
  boundVariables?: Record<string, { id: string } | undefined>;
};

function hasCornerRadius(node: SceneNode): node is NodeWithCorners {
  return (
    "topLeftRadius" in node &&
    "topRightRadius" in node &&
    "bottomLeftRadius" in node &&
    "bottomRightRadius" in node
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

export async function scanCornerRadius(
  nodes: readonly SceneNode[]
): Promise<CornerRadiusNodeInfo[]> {
  const results: CornerRadiusNodeInfo[] = [];
  const seen = new Set<string>();
  const cornerNodes: NodeWithCorners[] = [];

  for (const node of nodes) {
    if (hasCornerRadius(node) && !seen.has(node.id)) {
      // Skip nodes with all-zero radius
      if (
        node.topLeftRadius === 0 &&
        node.topRightRadius === 0 &&
        node.bottomLeftRadius === 0 &&
        node.bottomRightRadius === 0
      )
        continue;
      seen.add(node.id);
      cornerNodes.push(node);
    }
    if ("children" in node) {
      const found = (node as ChildrenMixin).findAll((n) =>
        hasCornerRadius(n)
      ) as NodeWithCorners[];
      for (const f of found) {
        if (!seen.has(f.id)) {
          if (
            f.topLeftRadius === 0 &&
            f.topRightRadius === 0 &&
            f.bottomLeftRadius === 0 &&
            f.bottomRightRadius === 0
          )
            continue;
          seen.add(f.id);
          cornerNodes.push(f);
        }
      }
    }
  }

  for (const node of cornerNodes) {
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

    results.push({
      id: node.id,
      name: node.name,
      radii: {
        tl: round2(node.topLeftRadius),
        tr: round2(node.topRightRadius),
        bl: round2(node.bottomLeftRadius),
        br: round2(node.bottomRightRadius),
      },
      bindings,
    });
  }

  return results;
}
