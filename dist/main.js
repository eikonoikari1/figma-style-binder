"use strict";
(() => {
  var __async = (__this, __arguments, generator) => {
    return new Promise((resolve, reject) => {
      var fulfilled = (value) => {
        try {
          step(generator.next(value));
        } catch (e) {
          reject(e);
        }
      };
      var rejected = (value) => {
        try {
          step(generator.throw(value));
        } catch (e) {
          reject(e);
        }
      };
      var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
      step((generator = generator.apply(__this, __arguments)).next());
    });
  };

  // src/lib/scanTextNodes.ts
  function formatLineHeight(lh) {
    if (lh === figma.mixed)
      return "Mixed";
    if (lh.unit === "AUTO")
      return "Auto";
    if (lh.unit === "PIXELS")
      return `${lh.value}px`;
    return `${Math.round(lh.value * 100) / 100}%`;
  }
  function formatLetterSpacing(ls) {
    if (ls === figma.mixed)
      return "Mixed";
    if (ls.unit === "PIXELS")
      return `${ls.value}px`;
    return `${Math.round(ls.value * 100) / 100}%`;
  }
  function extractTextProperties(node) {
    const fontSize = node.fontSize;
    const fontName = node.fontName;
    const lineHeight = node.lineHeight;
    const letterSpacing = node.letterSpacing;
    const textAlign = node.textAlignHorizontal;
    const size = fontSize === figma.mixed ? node.getRangeFontSize(0, 1) : fontSize;
    const font = fontName === figma.mixed ? node.getRangeFontName(0, 1) : fontName;
    const lh = lineHeight === figma.mixed ? node.getRangeLineHeight(0, 1) : lineHeight;
    const ls = letterSpacing === figma.mixed ? node.getRangeLetterSpacing(0, 1) : letterSpacing;
    if (typeof size !== "number" || !font || typeof font === "symbol")
      return null;
    return {
      fontFamily: font.family,
      fontStyle: font.style,
      fontSize: size,
      lineHeight: formatLineHeight(lh),
      letterSpacing: formatLetterSpacing(ls),
      textAlign
    };
  }
  function getTextStyleName(styleId) {
    return __async(this, null, function* () {
      var _a;
      try {
        const style = yield figma.getStyleByIdAsync(styleId);
        return (_a = style == null ? void 0 : style.name) != null ? _a : null;
      } catch (e) {
        return null;
      }
    });
  }
  function scanTextNodes(nodes) {
    return __async(this, null, function* () {
      const results = [];
      const seen = /* @__PURE__ */ new Set();
      const textNodes = [];
      for (const node of nodes) {
        if (node.type === "TEXT" && !seen.has(node.id)) {
          seen.add(node.id);
          textNodes.push(node);
        } else if ("children" in node) {
          try {
            const found = node.findAllWithCriteria ? node.findAllWithCriteria({ types: ["TEXT"] }) : node.findAll((n) => n.type === "TEXT");
            for (const f of found) {
              if (!seen.has(f.id)) {
                seen.add(f.id);
                textNodes.push(f);
              }
            }
          } catch (e) {
            const found = node.findAll(
              (n) => n.type === "TEXT"
            );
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
        if (node.characters.length === 0)
          continue;
        const properties = extractTextProperties(node);
        if (!properties)
          continue;
        const rawStyleId = node.textStyleId;
        const isMixed = rawStyleId === figma.mixed;
        const isBound = !isMixed && typeof rawStyleId === "string" && rawStyleId !== "";
        const styleId = isBound ? rawStyleId : null;
        const styleName = styleId ? yield getTextStyleName(styleId) : null;
        results.push({
          id: node.id,
          name: node.name,
          properties,
          textStyleId: styleId,
          textStyleName: styleName,
          isBound
        });
      }
      return results;
    });
  }

  // src/lib/groupTextNodes.ts
  var ALL_FIELDS = [
    "fontFamily",
    "fontStyle",
    "fontSize",
    "lineHeight",
    "letterSpacing",
    "textAlign"
  ];
  function getGroupKey(props, fields) {
    return fields.map((f) => String(props[f])).join("|");
  }
  function getGroupProperties(props, fields) {
    const result = {};
    for (const f of fields) {
      result[f] = props[f];
    }
    return result;
  }
  function groupTextNodes(nodes, groupBy) {
    const fields = groupBy.length === 0 ? ALL_FIELDS : groupBy;
    const map = /* @__PURE__ */ new Map();
    for (const node of nodes) {
      const key = getGroupKey(node.properties, fields);
      let group = map.get(key);
      if (!group) {
        group = {
          properties: getGroupProperties(node.properties, fields),
          nodeIds: [],
          boundCount: 0,
          unboundCount: 0
        };
        map.set(key, group);
      }
      group.nodeIds.push(node.id);
      if (node.isBound)
        group.boundCount++;
      else
        group.unboundCount++;
    }
    return Array.from(map.entries()).map(([key, g]) => ({
      key,
      properties: g.properties,
      nodeIds: g.nodeIds,
      count: g.nodeIds.length,
      boundCount: g.boundCount,
      unboundCount: g.unboundCount
    })).sort((a, b) => b.count - a.count);
  }

  // src/lib/scanCornerRadius.ts
  function hasCornerRadius(node) {
    return "topLeftRadius" in node && "topRightRadius" in node && "bottomLeftRadius" in node && "bottomRightRadius" in node;
  }
  function round2(n) {
    return Math.round(n * 100) / 100;
  }
  function resolveVariable(alias) {
    return __async(this, null, function* () {
      var _a;
      if (!alias)
        return void 0;
      try {
        const variable = yield figma.variables.getVariableByIdAsync(alias.id);
        if (!variable)
          return void 0;
        const collection = yield figma.variables.getVariableCollectionByIdAsync(
          variable.variableCollectionId
        );
        return {
          id: variable.id,
          name: variable.name,
          collectionName: (_a = collection == null ? void 0 : collection.name) != null ? _a : "Unknown",
          collectionId: variable.variableCollectionId
        };
      } catch (e) {
        return void 0;
      }
    });
  }
  function scanCornerRadius(nodes) {
    return __async(this, null, function* () {
      const results = [];
      const seen = /* @__PURE__ */ new Set();
      const cornerNodes = [];
      for (const node of nodes) {
        if (hasCornerRadius(node) && !seen.has(node.id)) {
          if (node.topLeftRadius === 0 && node.topRightRadius === 0 && node.bottomLeftRadius === 0 && node.bottomRightRadius === 0)
            continue;
          seen.add(node.id);
          cornerNodes.push(node);
        }
        if ("children" in node) {
          const found = node.findAll(
            (n) => hasCornerRadius(n)
          );
          for (const f of found) {
            if (!seen.has(f.id)) {
              if (f.topLeftRadius === 0 && f.topRightRadius === 0 && f.bottomLeftRadius === 0 && f.bottomRightRadius === 0)
                continue;
              seen.add(f.id);
              cornerNodes.push(f);
            }
          }
        }
      }
      for (const node of cornerNodes) {
        const bv = node.boundVariables;
        const bindings = {};
        if (bv) {
          const [tl, tr, bl, br] = yield Promise.all([
            resolveVariable(bv.topLeftRadius),
            resolveVariable(bv.topRightRadius),
            resolveVariable(bv.bottomLeftRadius),
            resolveVariable(bv.bottomRightRadius)
          ]);
          if (tl)
            bindings.tl = tl;
          if (tr)
            bindings.tr = tr;
          if (bl)
            bindings.bl = bl;
          if (br)
            bindings.br = br;
        }
        results.push({
          id: node.id,
          name: node.name,
          radii: {
            tl: round2(node.topLeftRadius),
            tr: round2(node.topRightRadius),
            bl: round2(node.bottomLeftRadius),
            br: round2(node.bottomRightRadius)
          },
          bindings
        });
      }
      return results;
    });
  }

  // src/lib/groupCornerRadius.ts
  function getRadiusKey(node) {
    return `${node.radii.tl}|${node.radii.tr}|${node.radii.bl}|${node.radii.br}`;
  }
  function isFullyBound(node) {
    return !!(node.bindings.tl && node.bindings.tr && node.bindings.bl && node.bindings.br);
  }
  function groupCornerRadius(nodes) {
    const map = /* @__PURE__ */ new Map();
    for (const node of nodes) {
      const key = getRadiusKey(node);
      let group = map.get(key);
      if (!group) {
        group = {
          radii: node.radii,
          nodeIds: [],
          boundCount: 0,
          unboundCount: 0,
          bindings: node.bindings
        };
        map.set(key, group);
      }
      group.nodeIds.push(node.id);
      if (isFullyBound(node))
        group.boundCount++;
      else
        group.unboundCount++;
    }
    return Array.from(map.entries()).map(([key, g]) => ({
      key,
      radii: g.radii,
      nodeIds: g.nodeIds,
      count: g.nodeIds.length,
      boundCount: g.boundCount,
      unboundCount: g.unboundCount,
      bindings: g.bindings
    })).sort((a, b) => b.count - a.count);
  }

  // src/main.ts
  figma.showUI(__html__, { width: 320, height: 480, themeColors: true });
  figma.skipInvisibleInstanceChildren = true;
  var currentGroupBy = [];
  var debounceTimer = null;
  function post(msg) {
    figma.ui.postMessage(msg);
  }
  function getScanTargets() {
    const sel = figma.currentPage.selection;
    if (sel.length > 0)
      return sel;
    return figma.currentPage.children;
  }
  function runScan() {
    return __async(this, null, function* () {
      const targets = getScanTargets();
      if (targets.length === 0) {
        post({ type: "NOTHING_TO_SCAN" });
        return;
      }
      post({ type: "SCANNING" });
      const [textInfos, radiusInfos] = yield Promise.all([
        scanTextNodes(targets),
        scanCornerRadius(targets)
      ]);
      const textGroups = groupTextNodes(textInfos, currentGroupBy);
      const radiusGroups = groupCornerRadius(radiusInfos);
      post({ type: "TEXT_SCAN_RESULT", groups: textGroups, nodeInfos: textInfos });
      post({ type: "RADIUS_SCAN_RESULT", groups: radiusGroups });
    });
  }
  function debouncedScan() {
    if (debounceTimer !== null)
      clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => runScan(), 150);
  }
  function formatLineHeight2(lh) {
    if (lh.unit === "AUTO")
      return "Auto";
    if (lh.unit === "PIXELS")
      return `${lh.value}px`;
    return `${Math.round(lh.value * 100) / 100}%`;
  }
  function formatLetterSpacing2(ls) {
    if (ls.unit === "PIXELS")
      return `${ls.value}px`;
    return `${Math.round(ls.value * 100) / 100}%`;
  }
  function fetchTextStyles() {
    return __async(this, null, function* () {
      const styles = [];
      try {
        const localStyles = yield figma.getLocalTextStylesAsync();
        for (const s of localStyles) {
          styles.push({
            id: s.id,
            name: s.name,
            source: "local",
            properties: {
              fontFamily: s.fontName.family,
              fontStyle: s.fontName.style,
              fontSize: s.fontSize,
              lineHeight: formatLineHeight2(s.lineHeight),
              letterSpacing: formatLetterSpacing2(s.letterSpacing),
              textAlign: "LEFT"
            }
          });
        }
      } catch (e) {
        console.error("Failed to fetch local text styles:", e);
      }
      try {
        const libStyles = yield figma.teamLibrary.getAvailableLibraryTextStylesAsync();
        for (const ls of libStyles) {
          styles.push({
            id: ls.key,
            name: ls.name,
            source: "library",
            properties: {
              fontFamily: "",
              fontStyle: "",
              fontSize: 0,
              lineHeight: "",
              letterSpacing: "",
              textAlign: ""
            }
          });
        }
      } catch (e) {
        console.log("Library styles not available:", e);
      }
      post({ type: "TEXT_STYLES_LIST", styles });
    });
  }
  function fetchVariables() {
    return __async(this, null, function* () {
      const collections = [];
      try {
        const allFloatVars = yield figma.variables.getLocalVariablesAsync("FLOAT");
        const localCollections = yield figma.variables.getLocalVariableCollectionsAsync();
        const colMap = /* @__PURE__ */ new Map();
        for (const col of localCollections) {
          colMap.set(col.id, { name: col.name, variables: [] });
        }
        for (const v of allFloatVars) {
          const col = colMap.get(v.variableCollectionId);
          if (col) {
            col.variables.push({
              id: v.id,
              name: v.name,
              collectionId: v.variableCollectionId,
              collectionName: col.name
            });
          }
        }
        for (const [id, col] of colMap) {
          if (col.variables.length > 0) {
            collections.push({
              id,
              name: col.name,
              source: "local",
              variables: col.variables
            });
          }
        }
      } catch (e) {
        console.error("Failed to fetch local variables:", e);
      }
      try {
        const libCollections = yield figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
        for (const lc of libCollections) {
          const libVars = yield figma.teamLibrary.getVariablesInLibraryCollectionAsync(lc.key);
          const variables = [];
          for (const lv of libVars) {
            if (lv.resolvedType === "FLOAT") {
              variables.push({
                id: lv.key,
                name: lv.name,
                collectionId: lc.key,
                collectionName: lc.name
              });
            }
          }
          if (variables.length > 0) {
            collections.push({
              id: lc.key,
              name: lc.name,
              source: "library",
              variables
            });
          }
        }
      } catch (e) {
        console.log("Library variables not available:", e);
      }
      post({ type: "VARIABLES_LIST", collections });
    });
  }
  function bindTextStyle(nodeIds, styleId) {
    return __async(this, null, function* () {
      let count = 0;
      let resolvedStyleId = styleId;
      if (!styleId.includes(":")) {
        try {
          const imported = yield figma.importStyleByKeyAsync(styleId);
          resolvedStyleId = imported.id;
        } catch (e) {
          post({ type: "BIND_ERROR", message: `Failed to import library style` });
          return;
        }
      }
      for (const id of nodeIds) {
        const node = yield figma.getNodeByIdAsync(id);
        if (!node || node.type !== "TEXT")
          continue;
        const textNode = node;
        try {
          const fontName = textNode.fontName;
          if (fontName === figma.mixed) {
            const len = textNode.characters.length;
            for (let i = 0; i < len; i++) {
              const f = textNode.getRangeFontName(i, i + 1);
              yield figma.loadFontAsync(f);
            }
          } else {
            yield figma.loadFontAsync(fontName);
          }
          const style = yield figma.getStyleByIdAsync(resolvedStyleId);
          if (style && style.type === "TEXT") {
            yield figma.loadFontAsync(style.fontName);
          }
          yield textNode.setTextStyleIdAsync(resolvedStyleId);
          count++;
        } catch (e) {
          console.error("Failed to bind text style to node:", id, e);
        }
      }
      post({ type: "BIND_COMPLETE", tab: "text", count });
      runScan();
    });
  }
  function resolveVariableForBinding(varIdOrKey) {
    return __async(this, null, function* () {
      try {
        const v = yield figma.variables.getVariableByIdAsync(varIdOrKey);
        if (v)
          return v;
      } catch (e) {
      }
      try {
        const imported = yield figma.variables.importVariableByKeyAsync(varIdOrKey);
        return imported;
      } catch (e) {
      }
      return null;
    });
  }
  function resolveCornerBindings(config) {
    if (config.mode === "all" && config.all) {
      return { tl: config.all, tr: config.all, bl: config.all, br: config.all };
    }
    if (config.mode === "axis") {
      return {
        tl: config.tb,
        tr: config.tb,
        bl: config.lr,
        br: config.lr
      };
    }
    return {
      tl: config.tl,
      tr: config.tr,
      bl: config.bl,
      br: config.br
    };
  }
  function bindCornerRadius(nodeIds, config) {
    return __async(this, null, function* () {
      const corners = resolveCornerBindings(config);
      let count = 0;
      const varCache = /* @__PURE__ */ new Map();
      for (const vId of [corners.tl, corners.tr, corners.bl, corners.br]) {
        if (vId && !varCache.has(vId)) {
          varCache.set(vId, yield resolveVariableForBinding(vId));
        }
      }
      const fields = [
        { field: "topLeftRadius", varId: corners.tl },
        { field: "topRightRadius", varId: corners.tr },
        { field: "bottomLeftRadius", varId: corners.bl },
        { field: "bottomRightRadius", varId: corners.br }
      ];
      for (const id of nodeIds) {
        const node = yield figma.getNodeByIdAsync(id);
        if (!node || !("topLeftRadius" in node))
          continue;
        try {
          for (const { field, varId } of fields) {
            if (varId) {
              const variable = varCache.get(varId);
              if (variable) {
                node.setBoundVariable(
                  field,
                  variable
                );
              }
            }
          }
          count++;
        } catch (e) {
          console.error("Failed to bind corner radius to node:", id, e);
        }
      }
      post({ type: "BIND_COMPLETE", tab: "radius", count });
      runScan();
    });
  }
  figma.ui.onmessage = (msg) => __async(void 0, null, function* () {
    switch (msg.type) {
      case "READY":
        yield Promise.all([fetchTextStyles(), fetchVariables()]);
        yield runScan();
        break;
      case "SCAN":
        currentGroupBy = msg.groupBy;
        yield runScan();
        break;
      case "SET_TEXT_GROUP_BY":
        currentGroupBy = msg.groupBy;
        yield runScan();
        break;
      case "BIND_TEXT_STYLE":
        yield bindTextStyle(msg.nodeIds, msg.styleId);
        break;
      case "BIND_CORNER_RADIUS":
        yield bindCornerRadius(msg.nodeIds, msg.config);
        break;
      case "SELECT_NODES": {
        const nodes = [];
        for (const id of msg.nodeIds) {
          const node = yield figma.getNodeByIdAsync(id);
          if (node)
            nodes.push(node);
        }
        if (nodes.length > 0) {
          figma.currentPage.selection = nodes;
          figma.viewport.scrollAndZoomIntoView(nodes);
        }
        break;
      }
      case "FETCH_STYLES":
        yield fetchTextStyles();
        break;
      case "FETCH_VARIABLES":
        yield fetchVariables();
        break;
    }
  });
  figma.on("selectionchange", debouncedScan);
  figma.on("currentpagechange", debouncedScan);
})();
