import type { TextNodeInfo, TextGroup, TextGroupBy, TextProperties } from "../types";

function getGroupKey(
  props: TextProperties,
  groupBy: TextGroupBy
): string {
  if (groupBy === "all") {
    return `${props.fontFamily}|${props.fontStyle}|${props.fontSize}|${props.lineHeight}|${props.letterSpacing}|${props.textAlign}`;
  }
  return String(props[groupBy]);
}

function getGroupProperties(
  props: TextProperties,
  groupBy: TextGroupBy
): Partial<TextProperties> {
  if (groupBy === "all") return { ...props };
  return { [groupBy]: props[groupBy] };
}

export function groupTextNodes(
  nodes: TextNodeInfo[],
  groupBy: TextGroupBy
): TextGroup[] {
  const map = new Map<
    string,
    {
      properties: Partial<TextProperties>;
      nodeIds: string[];
      boundCount: number;
      unboundCount: number;
    }
  >();

  for (const node of nodes) {
    const key = getGroupKey(node.properties, groupBy);
    let group = map.get(key);
    if (!group) {
      group = {
        properties: getGroupProperties(node.properties, groupBy),
        nodeIds: [],
        boundCount: 0,
        unboundCount: 0,
      };
      map.set(key, group);
    }
    group.nodeIds.push(node.id);
    if (node.isBound) group.boundCount++;
    else group.unboundCount++;
  }

  return Array.from(map.entries())
    .map(([key, g]) => ({
      key,
      properties: g.properties,
      nodeIds: g.nodeIds,
      count: g.nodeIds.length,
      boundCount: g.boundCount,
      unboundCount: g.unboundCount,
    }))
    .sort((a, b) => b.count - a.count);
}
