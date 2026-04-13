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
  function extractTextNodeInfo(node) {
    if (node.characters.length === 0)
      return null;
    const properties = extractTextProperties(node);
    if (!properties)
      return null;
    const rawStyleId = node.textStyleId;
    const isMixed = rawStyleId === figma.mixed;
    const isBound = !isMixed && typeof rawStyleId === "string" && rawStyleId !== "";
    const styleId = isBound ? rawStyleId : null;
    return {
      id: node.id,
      name: node.name,
      properties,
      textStyleId: styleId,
      textStyleName: null,
      // resolved lazily or in bulk
      isBound
    };
  }
  function scanTextNodes(nodes) {
    return __async(this, null, function* () {
      var _a;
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
            const found = node.findAll((n) => n.type === "TEXT");
            for (const f of found) {
              if (!seen.has(f.id)) {
                seen.add(f.id);
                textNodes.push(f);
              }
            }
          }
        }
      }
      const infos = [];
      const uniqueStyleIds = /* @__PURE__ */ new Set();
      for (const node of textNodes) {
        const info = extractTextNodeInfo(node);
        if (info) {
          if (info.textStyleId)
            uniqueStyleIds.add(info.textStyleId);
          infos.push(info);
        }
      }
      const styleNameMap = /* @__PURE__ */ new Map();
      yield Promise.all(
        [...uniqueStyleIds].map((id) => __async(this, null, function* () {
          try {
            const style = yield figma.getStyleByIdAsync(id);
            if (style)
              styleNameMap.set(id, style.name);
          } catch (e) {
          }
        }))
      );
      for (const info of infos) {
        if (info.textStyleId) {
          info.textStyleName = (_a = styleNameMap.get(info.textStyleId)) != null ? _a : null;
        }
      }
      return infos;
    });
  }

  // src/lib/scanCornerRadius.ts
  function hasCornerRadius(node) {
    return "topLeftRadius" in node && "topRightRadius" in node && "bottomLeftRadius" in node && "bottomRightRadius" in node;
  }
  function hasNonZeroRadius(node) {
    return node.topLeftRadius !== 0 || node.topRightRadius !== 0 || node.bottomLeftRadius !== 0 || node.bottomRightRadius !== 0;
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
  function extractCornerRadiusInfo(node) {
    return __async(this, null, function* () {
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
      return {
        id: node.id,
        name: node.name,
        radii: {
          tl: round2(node.topLeftRadius),
          tr: round2(node.topRightRadius),
          bl: round2(node.bottomLeftRadius),
          br: round2(node.bottomRightRadius)
        },
        bindings
      };
    });
  }
  function scanCornerRadius(nodes) {
    return __async(this, null, function* () {
      const seen = /* @__PURE__ */ new Set();
      const cornerNodes = [];
      for (const node of nodes) {
        if (hasCornerRadius(node) && hasNonZeroRadius(node) && !seen.has(node.id)) {
          seen.add(node.id);
          cornerNodes.push(node);
        }
        if ("children" in node) {
          const found = node.findAll(
            (n) => hasCornerRadius(n)
          );
          for (const f of found) {
            if (!seen.has(f.id) && hasNonZeroRadius(f)) {
              seen.add(f.id);
              cornerNodes.push(f);
            }
          }
        }
      }
      return Promise.all(cornerNodes.map(extractCornerRadiusInfo));
    });
  }

  // src/main.ts
  figma.showUI(__html__, { width: 320, height: 480, themeColors: true });
  figma.skipInvisibleInstanceChildren = true;
  var textIndex = /* @__PURE__ */ new Map();
  var cornerIndex = /* @__PURE__ */ new Map();
  var indexedPageId = null;
  var currentPageRef = null;
  function post(msg) {
    figma.ui.postMessage(msg);
  }
  function postCurrentView() {
    const sel = figma.currentPage.selection;
    if (sel.length === 0) {
      post({ type: "TEXT_SCAN_RESULT", nodeInfos: [...textIndex.values()] });
      post({ type: "RADIUS_SCAN_RESULT", nodeInfos: [...cornerIndex.values()] });
      return;
    }
    const selectedIds = /* @__PURE__ */ new Set();
    for (const node of sel) {
      selectedIds.add(node.id);
      if ("children" in node) {
        node.findAll((n) => {
          selectedIds.add(n.id);
          return false;
        });
      }
    }
    const textResults = [];
    for (const info of textIndex.values()) {
      if (selectedIds.has(info.id))
        textResults.push(info);
    }
    const cornerResults = [];
    for (const info of cornerIndex.values()) {
      if (selectedIds.has(info.id))
        cornerResults.push(info);
    }
    post({ type: "TEXT_SCAN_RESULT", nodeInfos: textResults });
    post({ type: "RADIUS_SCAN_RESULT", nodeInfos: cornerResults });
  }
  function buildPageIndex() {
    return __async(this, null, function* () {
      const pageId = figma.currentPage.id;
      if (pageId === indexedPageId) {
        postCurrentView();
        return;
      }
      teardownPageListener();
      post({ type: "SCANNING" });
      textIndex.clear();
      cornerIndex.clear();
      const [textInfos, cornerInfos] = yield Promise.all([
        scanTextNodes(figma.currentPage.children),
        scanCornerRadius(figma.currentPage.children)
      ]);
      for (const info of textInfos)
        textIndex.set(info.id, info);
      for (const info of cornerInfos)
        cornerIndex.set(info.id, info);
      indexedPageId = pageId;
      currentPageRef = figma.currentPage;
      setupPageListener();
      console.log(
        `[Style Binder] Page indexed: ${textIndex.size} text nodes, ${cornerIndex.size} corner nodes`
      );
      postCurrentView();
    });
  }
  var TEXT_PROPS = /* @__PURE__ */ new Set([
    "characters",
    "fontSize",
    "fontName",
    "lineHeight",
    "letterSpacing",
    "textAlignHorizontal",
    "textStyleId",
    "name",
    "textCase",
    "textDecoration"
  ]);
  var CORNER_PROPS = /* @__PURE__ */ new Set([
    "cornerRadius",
    "topLeftRadius",
    "topRightRadius",
    "bottomLeftRadius",
    "bottomRightRadius",
    "name"
  ]);
  function handleNodeChange(event) {
    let dirty = false;
    for (const change of event.nodeChanges) {
      const node = change.node;
      const isRemoved = !node || node.removed;
      if (change.type === "DELETE") {
        if (textIndex.delete(change.id))
          dirty = true;
        if (cornerIndex.delete(change.id))
          dirty = true;
        continue;
      }
      if (isRemoved)
        continue;
      if (change.type === "CREATE") {
        if (node.type === "TEXT") {
          const info = extractTextNodeInfo(node);
          if (info) {
            textIndex.set(info.id, info);
            dirty = true;
          }
        }
        if (hasCornerRadius(node) && hasNonZeroRadius(node)) {
          extractCornerRadiusInfo(node).then((info) => {
            cornerIndex.set(info.id, info);
            postCurrentView();
          });
        }
        if ("children" in node) {
          const textChildren = node.findAll(
            (n) => n.type === "TEXT"
          );
          for (const tn of textChildren) {
            const info = extractTextNodeInfo(tn);
            if (info) {
              textIndex.set(info.id, info);
              dirty = true;
            }
          }
          const cornerChildren = node.findAll(
            (n) => hasCornerRadius(n) && hasNonZeroRadius(n)
          );
          if (cornerChildren.length > 0) {
            Promise.all(cornerChildren.map(extractCornerRadiusInfo)).then(
              (infos) => {
                for (const info of infos)
                  cornerIndex.set(info.id, info);
                postCurrentView();
              }
            );
          }
        }
        continue;
      }
      if (change.type === "PROPERTY_CHANGE") {
        const props = change.properties || [];
        if (node.type === "TEXT" && props.some((p) => TEXT_PROPS.has(p))) {
          const info = extractTextNodeInfo(node);
          if (info) {
            textIndex.set(info.id, info);
            dirty = true;
          } else {
            if (textIndex.delete(change.id))
              dirty = true;
          }
        }
        if (hasCornerRadius(node) && props.some((p) => CORNER_PROPS.has(p))) {
          if (hasNonZeroRadius(node)) {
            extractCornerRadiusInfo(node).then((info) => {
              cornerIndex.set(info.id, info);
              postCurrentView();
            });
          } else {
            if (cornerIndex.delete(change.id))
              dirty = true;
          }
        }
      }
    }
    if (dirty)
      postCurrentView();
  }
  function handleStyleChange(event) {
    const changedStyleIds = /* @__PURE__ */ new Set();
    for (const change of event.styleChanges) {
      if (change.type === "PROPERTY_CHANGE" || change.type === "DELETE") {
        changedStyleIds.add(change.id);
      }
    }
    if (changedStyleIds.size === 0)
      return;
    let dirty = false;
    for (const [id, info] of textIndex) {
      if (info.textStyleId && changedStyleIds.has(info.textStyleId)) {
        figma.getStyleByIdAsync(info.textStyleId).then((style) => {
          if (style) {
            info.textStyleName = style.name;
          } else {
            info.textStyleId = null;
            info.textStyleName = null;
            info.isBound = false;
          }
          postCurrentView();
        });
        dirty = true;
      }
    }
    if (dirty)
      postCurrentView();
  }
  function setupPageListener() {
    if (currentPageRef) {
      currentPageRef.on("nodechange", handleNodeChange);
    }
    figma.on("stylechange", handleStyleChange);
  }
  function teardownPageListener() {
    if (currentPageRef) {
      currentPageRef.off("nodechange", handleNodeChange);
    }
    figma.off("stylechange", handleStyleChange);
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
      const seenIds = /* @__PURE__ */ new Set();
      try {
        const localStyles = yield figma.getLocalTextStylesAsync();
        for (const s of localStyles) {
          if (seenIds.has(s.id))
            continue;
          seenIds.add(s.id);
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
        console.error("[Style Binder] Failed to fetch local text styles:", e);
      }
      try {
        const libStyles = yield figma.teamLibrary.getAvailableLibraryTextStylesAsync();
        for (const ls of libStyles) {
          if (seenIds.has(ls.key))
            continue;
          seenIds.add(ls.key);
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
        console.log("[Style Binder] Library styles not available:", e);
      }
      for (const info of textIndex.values()) {
        if (info.textStyleId && !seenIds.has(info.textStyleId)) {
          seenIds.add(info.textStyleId);
          try {
            const style = yield figma.getStyleByIdAsync(info.textStyleId);
            if (style && style.type === "TEXT") {
              const ts = style;
              styles.push({
                id: ts.id,
                name: ts.name,
                source: "local",
                properties: {
                  fontFamily: ts.fontName.family,
                  fontStyle: ts.fontName.style,
                  fontSize: ts.fontSize,
                  lineHeight: formatLineHeight2(ts.lineHeight),
                  letterSpacing: formatLetterSpacing2(ts.letterSpacing),
                  textAlign: "LEFT"
                }
              });
            }
          } catch (e) {
          }
        }
      }
      console.log(`[Style Binder] Total text styles: ${styles.length}`);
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
            collections.push({ id, name: col.name, source: "local", variables: col.variables });
          }
        }
      } catch (e) {
        console.error("[Style Binder] Failed to fetch local variables:", e);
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
            collections.push({ id: lc.key, name: lc.name, source: "library", variables });
          }
        }
      } catch (e) {
        console.log("[Style Binder] Library variables not available:", e);
      }
      console.log(
        `[Style Binder] Total variables: ${collections.reduce((s, c) => s + c.variables.length, 0)}`
      );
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
          post({ type: "BIND_ERROR", message: "Failed to import library style" });
          return;
        }
      }
      let targetFont = null;
      try {
        const style = yield figma.getStyleByIdAsync(resolvedStyleId);
        if (style && style.type === "TEXT") {
          targetFont = style.fontName;
          yield figma.loadFontAsync(targetFont);
        }
      } catch (e) {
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
              yield figma.loadFontAsync(textNode.getRangeFontName(i, i + 1));
            }
          } else {
            yield figma.loadFontAsync(fontName);
          }
          yield textNode.setTextStyleIdAsync(resolvedStyleId);
          count++;
          const info = extractTextNodeInfo(textNode);
          if (info) {
            const style = yield figma.getStyleByIdAsync(resolvedStyleId);
            if (style)
              info.textStyleName = style.name;
            textIndex.set(info.id, info);
          }
        } catch (e) {
          console.error("[Style Binder] Failed to bind style to node:", id, e);
        }
      }
      post({ type: "BIND_COMPLETE", tab: "text", count });
      postCurrentView();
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
        return yield figma.variables.importVariableByKeyAsync(varIdOrKey);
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
      return { tl: config.tb, tr: config.tb, bl: config.lr, br: config.lr };
    }
    return { tl: config.tl, tr: config.tr, bl: config.bl, br: config.br };
  }
  function bindCornerRadius(nodeIds, config) {
    return __async(this, null, function* () {
      const corners = resolveCornerBindings(config);
      let count = 0;
      const varCache = /* @__PURE__ */ new Map();
      const uniqueIds = new Set(
        [corners.tl, corners.tr, corners.bl, corners.br].filter(Boolean)
      );
      yield Promise.all(
        [...uniqueIds].map((id) => __async(this, null, function* () {
          return varCache.set(id, yield resolveVariableForBinding(id));
        }))
      );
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
              if (variable)
                node.setBoundVariable(field, variable);
            }
          }
          count++;
          if (hasCornerRadius(node)) {
            const info = yield extractCornerRadiusInfo(node);
            cornerIndex.set(info.id, info);
          }
        } catch (e) {
          console.error("[Style Binder] Failed to bind corner radius:", id, e);
        }
      }
      post({ type: "BIND_COMPLETE", tab: "radius", count });
      postCurrentView();
    });
  }
  figma.ui.onmessage = (msg) => __async(void 0, null, function* () {
    switch (msg.type) {
      case "READY":
        yield Promise.all([fetchTextStyles(), fetchVariables()]);
        yield buildPageIndex();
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
  figma.on("selectionchange", () => {
    postCurrentView();
  });
  figma.on("currentpagechange", () => {
    indexedPageId = null;
    buildPageIndex();
  });
})();
