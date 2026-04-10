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

  // Collect all nodes with corner radius (deduplicate by id)
  const seen = new Set<string>();
  const cornerNodes: NodeWithCorners[] = [];
  for (const node of nodes) {
    if (hasCornerRadius(node) && !seen.has(node.id)) {
      seen.add(node.id);
      cornerNodes.push(node);
    }
    if ("children" in node) {
      const found = (node as ChildrenMixin).findAll((n) =>
        hasCornerRadius(n)
      ) as NodeWithCorners[];
      for (const f of found) {
        if (!seen.has(f.id)) {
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
        tl: node.topLeftRadius,
        tr: node.topRightRadius,
        bl: node.bottomLeftRadius,
        br: node.bottomRightRadius,
      },
      bindings,
    });
  }

  return results;
}
