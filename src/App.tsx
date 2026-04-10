import { useEffect, useState, useCallback } from "react";
import type {
  MainToUI,
  UIToMain,
  TextGroup,
  TextNodeInfo,
  TextGroupBy,
  TextStyleInfo,
  CornerRadiusGroup,
  VariableCollectionInfo,
  CornerBindConfig,
} from "./types";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./components/ui/tabs";
import { TextTab } from "./components/TextTab";
import { RadiusTab } from "./components/RadiusTab";

function sendToMain(msg: UIToMain) {
  parent.postMessage({ pluginMessage: msg }, "*");
}

export function App() {
  const [scanning, setScanning] = useState(true);
  const [textGroups, setTextGroups] = useState<TextGroup[]>([]);
  const [textInfos, setTextInfos] = useState<TextNodeInfo[]>([]);
  const [radiusGroups, setRadiusGroups] = useState<CornerRadiusGroup[]>([]);
  const [textStyles, setTextStyles] = useState<TextStyleInfo[]>([]);
  const [variableCollections, setVariableCollections] = useState<
    VariableCollectionInfo[]
  >([]);
  const [groupBy, setGroupBy] = useState<TextGroupBy>([]); // empty = all
  const [bindResult, setBindResult] = useState<{
    tab: "text" | "radius";
    count: number;
  } | null>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data.pluginMessage as MainToUI;
      if (!msg) return;

      switch (msg.type) {
        case "SCANNING":
          setScanning(true);
          setEmpty(false);
          break;
        case "TEXT_SCAN_RESULT":
          setTextGroups(msg.groups);
          setTextInfos(msg.nodeInfos);
          setScanning(false);
          break;
        case "RADIUS_SCAN_RESULT":
          setRadiusGroups(msg.groups);
          setScanning(false);
          break;
        case "TEXT_STYLES_LIST":
          setTextStyles(msg.styles);
          break;
        case "VARIABLES_LIST":
          setVariableCollections(msg.collections);
          break;
        case "BIND_COMPLETE":
          setBindResult({ tab: msg.tab, count: msg.count });
          setTimeout(() => setBindResult(null), 2000);
          break;
        case "BIND_ERROR":
          break;
        case "NOTHING_TO_SCAN":
          setScanning(false);
          setEmpty(true);
          setTextGroups([]);
          setTextInfos([]);
          setRadiusGroups([]);
          break;
      }
    };

    window.addEventListener("message", handler);
    sendToMain({ type: "READY" });
    return () => window.removeEventListener("message", handler);
  }, []);

  const handleGroupByChange = useCallback((gb: TextGroupBy) => {
    setGroupBy(gb);
    sendToMain({ type: "SET_TEXT_GROUP_BY", groupBy: gb });
  }, []);

  const handleBindTextStyle = useCallback(
    (nodeIds: string[], styleId: string) => {
      sendToMain({ type: "BIND_TEXT_STYLE", nodeIds, styleId });
    },
    []
  );

  const handleBindCornerRadius = useCallback(
    (nodeIds: string[], config: CornerBindConfig) => {
      sendToMain({ type: "BIND_CORNER_RADIUS", nodeIds, config });
    },
    []
  );

  const handleSelectNodes = useCallback((nodeIds: string[]) => {
    sendToMain({ type: "SELECT_NODES", nodeIds });
  }, []);

  return (
    <Tabs defaultValue="text" className="h-screen">
      <TabsList>
        <TabsTrigger value="text">Text Styles</TabsTrigger>
        <TabsTrigger value="radius">Corner Radius</TabsTrigger>
      </TabsList>

      <TabsContent value="text">
        <TextTab
          groups={textGroups}
          nodeInfos={textInfos}
          styles={textStyles}
          groupBy={groupBy}
          scanning={scanning}
          empty={empty}
          bindResult={bindResult?.tab === "text" ? bindResult.count : null}
          onGroupByChange={handleGroupByChange}
          onBindStyle={handleBindTextStyle}
          onSelectNodes={handleSelectNodes}
        />
      </TabsContent>

      <TabsContent value="radius">
        <RadiusTab
          groups={radiusGroups}
          collections={variableCollections}
          scanning={scanning}
          empty={empty}
          bindResult={bindResult?.tab === "radius" ? bindResult.count : null}
          onBindVariable={handleBindCornerRadius}
          onSelectNodes={handleSelectNodes}
        />
      </TabsContent>
    </Tabs>
  );
}
