import type { CornerRadiusNodeInfo, CornerRadiusGroup } from "../types";

function getRadiusKey(node: CornerRadiusNodeInfo): string {
  return `${node.radii.tl}|${node.radii.tr}|${node.radii.bl}|${node.radii.br}`;
}

function isFullyBound(node: CornerRadiusNodeInfo): boolean {
  return !!(
    node.bindings.tl &&
    node.bindings.tr &&
    node.bindings.bl &&
    node.bindings.br
  );
}

export function groupCornerRadius(
  nodes: CornerRadiusNodeInfo[]
): CornerRadiusGroup[] {
  const map = new Map<
    string,
    {
      radii: CornerRadiusNodeInfo["radii"];
      nodeIds: string[];
      boundCount: number;
      unboundCount: number;
      bindings: CornerRadiusNodeInfo["bindings"];
    }
  >();

  for (const node of nodes) {
    const key = getRadiusKey(node);
    let group = map.get(key);
    if (!group) {
      group = {
        radii: node.radii,
        nodeIds: [],
        boundCount: 0,
        unboundCount: 0,
        bindings: node.bindings,
      };
      map.set(key, group);
    }
    group.nodeIds.push(node.id);
    if (isFullyBound(node)) group.boundCount++;
    else group.unboundCount++;
  }

  return Array.from(map.entries())
    .map(([key, g]) => ({
      key,
      radii: g.radii,
      nodeIds: g.nodeIds,
      count: g.nodeIds.length,
      boundCount: g.boundCount,
      unboundCount: g.unboundCount,
      bindings: g.bindings,
    }))
    .sort((a, b) => b.count - a.count);
}
