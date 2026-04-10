import type { TextNodeInfo, TextGroup, TextGroupBy, TextGroupByField, TextProperties } from "../types";

const ALL_FIELDS: TextGroupByField[] = [
  "fontFamily",
  "fontStyle",
  "fontSize",
  "lineHeight",
  "letterSpacing",
  "textAlign",
];

function getGroupKey(
  props: TextProperties,
  fields: TextGroupByField[]
): string {
  return fields.map((f) => String(props[f])).join("|");
}

function getGroupProperties(
  props: TextProperties,
  fields: TextGroupByField[]
): Partial<TextProperties> {
  const result: Partial<TextProperties> = {};
  for (const f of fields) {
    (result as any)[f] = props[f];
  }
  return result;
}

export function groupTextNodes(
  nodes: TextNodeInfo[],
  groupBy: TextGroupBy
): TextGroup[] {
  // Empty array = group by all fields
  const fields = groupBy.length === 0 ? ALL_FIELDS : groupBy;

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
    const key = getGroupKey(node.properties, fields);
    let group = map.get(key);
    if (!group) {
      group = {
        properties: getGroupProperties(node.properties, fields),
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
