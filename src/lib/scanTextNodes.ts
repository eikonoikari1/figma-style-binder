import type { TextNodeInfo, TextProperties } from "../types";

function formatLineHeight(lh: LineHeight | typeof figma.mixed): string {
  if (lh === figma.mixed) return "Mixed";
  if (lh.unit === "AUTO") return "Auto";
  if (lh.unit === "PIXELS") return `${lh.value}px`;
  return `${Math.round(lh.value * 100) / 100}%`;
}

function formatLetterSpacing(ls: LetterSpacing | typeof figma.mixed): string {
  if (ls === figma.mixed) return "Mixed";
  if (ls.unit === "PIXELS") return `${ls.value}px`;
  return `${Math.round(ls.value * 100) / 100}%`;
}

function extractTextProperties(node: TextNode): TextProperties | null {
  const fontSize = node.fontSize;
  const fontName = node.fontName;
  const lineHeight = node.lineHeight;
  const letterSpacing = node.letterSpacing;
  const textAlign = node.textAlignHorizontal;

  // If any property is mixed, use first character's values
  const size =
    fontSize === figma.mixed
      ? node.getRangeFontSize(0, 1)
      : fontSize;
  const font =
    fontName === figma.mixed
      ? node.getRangeFontName(0, 1)
      : fontName;
  const lh =
    lineHeight === figma.mixed
      ? node.getRangeLineHeight(0, 1)
      : lineHeight;
  const ls =
    letterSpacing === figma.mixed
      ? node.getRangeLetterSpacing(0, 1)
      : letterSpacing;

  if (
    typeof size !== "number" ||
    !font ||
    typeof font === "symbol"
  )
    return null;

  return {
    fontFamily: (font as FontName).family,
    fontStyle: (font as FontName).style,
    fontSize: size as number,
    lineHeight: formatLineHeight(lh as LineHeight),
    letterSpacing: formatLetterSpacing(ls as LetterSpacing),
    textAlign: textAlign as string,
  };
}

async function getTextStyleName(
  styleId: string
): Promise<string | null> {
  try {
    const style = await figma.getStyleByIdAsync(styleId);
    return style?.name ?? null;
  } catch {
    return null;
  }
}

export async function scanTextNodes(
  nodes: readonly SceneNode[]
): Promise<TextNodeInfo[]> {
  const results: TextNodeInfo[] = [];
  const seen = new Set<string>();
  const textNodes: TextNode[] = [];

  for (const node of nodes) {
    if (node.type === "TEXT" && !seen.has(node.id)) {
      seen.add(node.id);
      textNodes.push(node);
    } else if ("children" in node) {
      // Use findAllWithCriteria for faster traversal when available
      try {
        const found = (node as any).findAllWithCriteria
          ? (node as any).findAllWithCriteria({ types: ["TEXT"] }) as TextNode[]
          : (node as ChildrenMixin).findAll((n) => n.type === "TEXT") as TextNode[];
        for (const f of found) {
          if (!seen.has(f.id)) {
            seen.add(f.id);
            textNodes.push(f);
          }
        }
      } catch {
        const found = (node as ChildrenMixin).findAll(
          (n) => n.type === "TEXT"
        ) as TextNode[];
        for (const f of found) {
          if (!seen.has(f.id)) {
            seen.add(f.id);
            textNodes.push(f);
          }
        }
      }
    }
  }

  for (const node of textNodes) {
    if (node.characters.length === 0) continue;

    const properties = extractTextProperties(node);
    if (!properties) continue;

    const rawStyleId = node.textStyleId;
    const isMixed = rawStyleId === figma.mixed;
    const isBound = !isMixed && typeof rawStyleId === "string" && rawStyleId !== "";
    const styleId = isBound ? (rawStyleId as string) : null;
    const styleName = styleId ? await getTextStyleName(styleId) : null;

    results.push({
      id: node.id,
      name: node.name,
      properties,
      textStyleId: styleId,
      textStyleName: styleName,
      isBound,
    });
  }

  return results;
}
