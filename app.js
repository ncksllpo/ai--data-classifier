const defaultCategories = [
  "客户与联系人",
  "订单与交易",
  "财务与发票",
  "教学与学习",
  "日志与运维",
  "代码与技术",
  "文档与报告",
  "媒体与素材",
  "压缩包与备份",
  "待人工确认",
];

const keywordModel = [
  {
    category: "客户与联系人",
    words: ["customer", "client", "contact", "phone", "email", "address", "name", "客户", "联系人", "电话", "邮箱", "地址"],
  },
  {
    category: "订单与交易",
    words: ["order", "trade", "payment", "sku", "product", "amount", "订单", "交易", "支付", "商品", "数量", "金额"],
  },
  {
    category: "财务与发票",
    words: ["invoice", "receipt", "tax", "finance", "cost", "revenue", "发票", "税", "财务", "成本", "收入", "报销"],
  },
  {
    category: "教学与学习",
    words: ["course", "student", "teacher", "score", "homework", "experiment", "课程", "学生", "老师", "实验", "报告", "成绩"],
  },
  {
    category: "日志与运维",
    words: ["error", "warn", "info", "trace", "server", "request", "latency", "日志", "错误", "告警", "服务器", "请求"],
  },
  {
    category: "代码与技术",
    words: ["function", "class", "import", "const", "return", "include", "代码", "接口", "函数", "数据库", "算法"],
  },
  {
    category: "文档与报告",
    words: ["summary", "report", "proposal", "contract", "chapter", "摘要", "报告", "方案", "合同", "说明", "论文"],
  },
  {
    category: "媒体与素材",
    words: ["image", "video", "audio", "photo", "asset", "素材", "图片", "视频", "音频", "录音"],
  },
  {
    category: "压缩包与备份",
    words: ["zip", "rar", "backup", "archive", "dump", "压缩", "备份", "归档"],
  },
];

const typeMap = {
  csv: "表格 CSV",
  tsv: "表格 TSV",
  xlsx: "电子表格",
  xls: "电子表格",
  json: "JSON 数据",
  jsonl: "JSON Lines",
  txt: "文本",
  md: "Markdown 文档",
  log: "日志",
  doc: "Word 文档",
  docx: "Word 文档",
  pdf: "PDF 文档",
  ppt: "演示文稿",
  pptx: "演示文稿",
  js: "代码 JavaScript",
  ts: "代码 TypeScript",
  py: "代码 Python",
  java: "代码 Java",
  c: "代码 C",
  cpp: "代码 C++",
  h: "代码头文件",
  html: "网页 HTML",
  css: "样式 CSS",
  png: "图片",
  jpg: "图片",
  jpeg: "图片",
  gif: "图片",
  webp: "图片",
  svg: "矢量图片",
  mp3: "音频",
  wav: "音频",
  aac: "音频",
  mp4: "视频",
  mov: "视频",
  h264: "视频",
  zip: "压缩包",
  rar: "压缩包",
  "7z": "压缩包",
  sql: "数据库脚本",
};

const pipelineByType = {
  table: ["字段识别", "空值清洗", "去重", "分组汇总", "导出表格"],
  json: ["结构校验", "键路径展开", "类型标准化", "异常记录标注"],
  log: ["时间解析", "等级提取", "错误聚类", "趋势统计"],
  code: ["语言识别", "结构扫描", "依赖提取", "风险标注"],
  document: ["正文抽取", "关键词提取", "摘要生成", "主题分类"],
  media: ["元数据提取", "OCR/转写", "素材标签", "按主题归档"],
  archive: ["清单生成", "重复检测", "安全扫描", "分包归档"],
  generic: ["类型识别", "内容抽样", "类别推断", "人工复核"],
};

const state = {
  files: [],
  results: [],
  server: { available: false, aiEnabled: false, model: "", provider: "" },
};

const $ = (selector) => document.querySelector(selector);

const elements = {
  fileInput: $("#file-input"),
  dropZone: $("#drop-zone"),
  fileHint: $("#file-hint"),
  categoryInput: $("#category-input"),
  resetCategories: $("#reset-categories"),
  sampleButton: $("#sample-button"),
  analyzeButton: $("#analyze-button"),
  testAiButton: $("#test-ai-button"),
  aiTestResult: $("#ai-test-result"),
  serverStatus: $("#server-status"),
  serverLabel: $("#server-label"),
  autoCategory: $("#auto-category"),
  deepSample: $("#deep-sample"),
  resultBody: $("#result-body"),
  resultPanel: $(".results-panel"),
  resultView: $("#result-view"),
  groupView: $("#groups-view"),
  pipelineView: $("#pipeline-view"),
  groupList: $("#group-list"),
  pipelineList: $("#pipeline-list"),
  exportCsv: $("#export-csv"),
  exportJson: $("#export-json"),
  metricFiles: $("#metric-files"),
  metricTypes: $("#metric-types"),
  metricCategories: $("#metric-categories"),
  metricConfidence: $("#metric-confidence"),
};

init();

function init() {
  elements.categoryInput.value = defaultCategories.join("\n");
  bindEvents();
  checkServer();
  render();
}

function bindEvents() {
  elements.fileInput.addEventListener("change", (event) => {
    ingestFiles([...event.target.files]);
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.add("dragging");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    elements.dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      elements.dropZone.classList.remove("dragging");
    });
  });

  elements.dropZone.addEventListener("drop", (event) => {
    ingestFiles([...event.dataTransfer.files]);
  });

  elements.resetCategories.addEventListener("click", () => {
    elements.categoryInput.value = defaultCategories.join("\n");
  });

  elements.sampleButton.addEventListener("click", loadSamples);
  elements.analyzeButton.addEventListener("click", analyze);
  elements.testAiButton.addEventListener("click", testAiConnection);
  elements.exportCsv.addEventListener("click", exportCsv);
  elements.exportJson.addEventListener("click", exportJson);

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });
}

async function checkServer() {
  try {
    const response = await fetch("./api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("status not available");
    const data = await response.json();
    state.server = data;
    elements.serverStatus.classList.toggle("online", Boolean(data.aiEnabled));
    elements.serverLabel.textContent = data.aiEnabled ? `AI 服务已连接：${data.model}` : "服务已启动，AI 未配置";
    elements.testAiButton.disabled = false;
    setAiTestMessage(data.aiEnabled ? `${data.provider} 已配置` : "需要配置 .env 后启用 AI", data.aiEnabled ? "ok" : "warn");
  } catch {
    state.server = { available: false, aiEnabled: false, model: "", provider: "" };
    elements.serverStatus.classList.remove("online");
    elements.serverLabel.textContent = "本地智能模式";
    elements.testAiButton.disabled = true;
    setAiTestMessage("启动服务后可测试 AI 连接", "");
  }
}

async function testAiConnection() {
  elements.testAiButton.disabled = true;
  elements.testAiButton.textContent = "测试中...";
  setAiTestMessage("正在请求 AI 服务...", "");

  try {
    const response = await fetch("./api/ai-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      throw new Error(data.error || "AI 连接测试失败");
    }
    setAiTestMessage(`连接成功：${data.model}，${data.latencyMs}ms`, "ok");
  } catch (error) {
    setAiTestMessage(error.message || "AI 连接测试失败", "warn");
  } finally {
    elements.testAiButton.disabled = !state.server.available;
    elements.testAiButton.textContent = "测试 AI";
  }
}

function setAiTestMessage(message, tone) {
  elements.aiTestResult.textContent = message;
  elements.aiTestResult.classList.toggle("ok", tone === "ok");
  elements.aiTestResult.classList.toggle("warn", tone === "warn");
}

async function ingestFiles(files) {
  if (!files.length) return;
  const parsed = await Promise.all(files.map(readFileSummary));
  const existing = new Map(state.files.map((file) => [file.id, file]));
  parsed.forEach((file) => existing.set(file.id, file));
  state.files = [...existing.values()];
  elements.fileHint.textContent = `已选择 ${state.files.length} 个文件`;
  state.results = [];
  render();
}

async function readFileSummary(file) {
  const extension = getExtension(file.name);
  const id = `${file.name}-${file.size}-${file.lastModified}`;
  const summary = {
    id,
    name: file.name,
    size: file.size,
    mime: file.type || "未知",
    extension,
    sample: "",
    columns: [],
    detectedType: detectTypeFromName(file.name, file.type),
  };

  if (!elements.deepSample.checked || !shouldReadText(file, extension)) {
    return summary;
  }

  try {
    const text = await file.slice(0, 96 * 1024).text();
    summary.sample = sanitizeSample(text);
    summary.detectedType = refineType(summary.detectedType, summary.sample, extension);
    summary.columns = extractColumns(summary.sample, extension);
  } catch {
    summary.sample = "";
  }

  return summary;
}

function getExtension(name) {
  const dot = name.lastIndexOf(".");
  return dot > -1 ? name.slice(dot + 1).toLowerCase() : "";
}

function shouldReadText(file, extension) {
  if (file.type.startsWith("text/")) return true;
  return ["csv", "tsv", "json", "jsonl", "txt", "md", "log", "js", "ts", "py", "java", "c", "cpp", "h", "html", "css", "sql", "xml", "yaml", "yml"].includes(extension);
}

function sanitizeSample(text) {
  const printable = text
    .replace(/\u0000/g, "")
    .replace(/[^\S\r\n]+/g, " ")
    .trim();
  return printable.slice(0, 8000);
}

function detectTypeFromName(name, mime) {
  const extension = getExtension(name);
  if (typeMap[extension]) return typeMap[extension];
  if (mime.startsWith("image/")) return "图片";
  if (mime.startsWith("audio/")) return "音频";
  if (mime.startsWith("video/")) return "视频";
  if (mime.includes("pdf")) return "PDF 文档";
  return "未知数据";
}

function refineType(currentType, sample, extension) {
  if (!sample) return currentType;
  if (extension === "json" || looksLikeJson(sample)) return "JSON 数据";
  if (extension === "jsonl" || looksLikeJsonLines(sample)) return "JSON Lines";
  if (extension === "csv" || looksLikeDelimited(sample, ",")) return "表格 CSV";
  if (extension === "tsv" || looksLikeDelimited(sample, "\t")) return "表格 TSV";
  if (/\b(error|warn|info|debug|trace)\b/i.test(sample) && /\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(sample)) return "日志";
  return currentType;
}

function looksLikeJson(sample) {
  try {
    JSON.parse(sample);
    return true;
  } catch {
    return false;
  }
}

function looksLikeJsonLines(sample) {
  const lines = sample.split(/\r?\n/).filter(Boolean).slice(0, 5);
  if (lines.length < 2) return false;
  return lines.every((line) => {
    try {
      JSON.parse(line);
      return true;
    } catch {
      return false;
    }
  });
}

function looksLikeDelimited(sample, delimiter) {
  const lines = sample.split(/\r?\n/).filter(Boolean).slice(0, 5);
  if (lines.length < 2) return false;
  const counts = lines.map((line) => line.split(delimiter).length);
  return counts[0] > 1 && counts.every((count) => Math.abs(count - counts[0]) <= 1);
}

function extractColumns(sample, extension) {
  if (!sample) return [];
  const firstLine = sample.split(/\r?\n/).find(Boolean) || "";
  const delimiter = extension === "tsv" || firstLine.includes("\t") ? "\t" : ",";
  if (!firstLine.includes(delimiter)) return [];
  return firstLine
    .split(delimiter)
    .map((item) => item.trim().replace(/^"|"$/g, ""))
    .filter(Boolean)
    .slice(0, 20);
}

function categories() {
  return elements.categoryInput.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function analyze() {
  if (!state.files.length) return;
  elements.analyzeButton.disabled = true;
  elements.analyzeButton.textContent = "识别中...";

  const mode = document.querySelector('input[name="mode"]:checked')?.value || "local";
  const payload = {
    categories: categories(),
    autoCategory: elements.autoCategory.checked,
    files: state.files,
  };

  try {
    if (mode === "ai") {
      await checkServer();
      if (state.server.aiEnabled) {
        const response = await fetch("./api/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error("AI 服务返回异常");
        const data = await response.json();
        state.results = normalizeAiResults(data.items || [], state.files);
      } else {
        state.results = localClassifyAll(payload);
      }
    } else {
      state.results = localClassifyAll(payload);
    }
  } catch (error) {
    console.warn(error);
    state.results = localClassifyAll(payload).map((item) => ({
      ...item,
      reason: `${item.reason}。AI 服务不可用，已自动回退到本地智能。`,
    }));
  } finally {
    elements.analyzeButton.disabled = false;
    elements.analyzeButton.textContent = "开始识别分类";
    render();
  }
}

function localClassifyAll(payload) {
  return payload.files.map((file) => classifyOne(file, payload.categories, payload.autoCategory));
}

function classifyOne(file, targetCategories, autoCategory) {
  const text = `${file.name}\n${file.mime}\n${file.extension}\n${file.detectedType}\n${file.columns.join(" ")}\n${file.sample}`.toLowerCase();
  const typeFamily = familyForType(file.detectedType, file.extension);
  const scores = new Map(targetCategories.map((category) => [category, 0]));

  for (const model of keywordModel) {
    let score = 0;
    for (const word of model.words) {
      const needle = word.toLowerCase();
      if (text.includes(needle)) score += needle.length > 2 ? 2 : 1;
    }
    if (scores.has(model.category)) scores.set(model.category, scores.get(model.category) + score);
    if (!scores.has(model.category) && autoCategory && score >= 3) scores.set(model.category, score);
  }

  if (["图片", "音频", "视频", "矢量图片"].includes(file.detectedType) && scores.has("媒体与素材")) {
    scores.set("媒体与素材", scores.get("媒体与素材") + 4);
  }
  if (file.detectedType.includes("代码") && scores.has("代码与技术")) {
    scores.set("代码与技术", scores.get("代码与技术") + 4);
  }
  if (file.detectedType.includes("表格") && scores.has("订单与交易")) {
    scores.set("订单与交易", scores.get("订单与交易") + 1);
  }
  if (file.detectedType.includes("压缩") && scores.has("压缩包与备份")) {
    scores.set("压缩包与备份", scores.get("压缩包与备份") + 5);
  }
  if (file.detectedType.includes("文档") && scores.has("文档与报告")) {
    scores.set("文档与报告", scores.get("文档与报告") + 3);
  }

  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [category, rawScore] = sorted[0] || ["待人工确认", 0];
  const confidence = Math.max(0.42, Math.min(0.96, 0.48 + rawScore * 0.06 + (file.sample ? 0.08 : 0)));
  const safeCategory = rawScore > 0 ? category : targetCategories.includes("待人工确认") ? "待人工确认" : targetCategories[0] || "待人工确认";

  return {
    id: file.id,
    name: file.name,
    size: file.size,
    type: file.detectedType,
    typeFamily,
    category: safeCategory,
    confidence: Number(confidence.toFixed(2)),
    columns: file.columns,
    summary: buildSummary(file),
    reason: buildReason(file, safeCategory, rawScore),
    actions: pipelineByType[typeFamily] || pipelineByType.generic,
    tags: buildTags(file, safeCategory, typeFamily),
  };
}

function familyForType(type, extension) {
  if (/CSV|TSV|电子表格/.test(type)) return "table";
  if (/JSON/.test(type)) return "json";
  if (/日志/.test(type)) return "log";
  if (/代码|HTML|CSS|数据库脚本/.test(type)) return "code";
  if (/文档|演示文稿|Markdown|文本|PDF|Word/.test(type)) return "document";
  if (/图片|音频|视频/.test(type)) return "media";
  if (/压缩包/.test(type) || ["zip", "rar", "7z"].includes(extension)) return "archive";
  return "generic";
}

function buildSummary(file) {
  const parts = [`${formatBytes(file.size)}`, file.mime];
  if (file.columns.length) parts.push(`字段：${file.columns.slice(0, 6).join("、")}`);
  if (file.sample) parts.push("已读取内容抽样");
  return parts.filter(Boolean).join("；");
}

function buildReason(file, category, score) {
  if (score <= 0) return `未找到强特征，建议先归入“${category}”并人工复核`;
  const columnText = file.columns.length ? `，字段包含 ${file.columns.slice(0, 4).join("、")}` : "";
  return `根据文件名、类型“${file.detectedType}”${columnText}和内容关键词推断为“${category}”`;
}

function buildTags(file, category, typeFamily) {
  const tags = [category, file.detectedType, typeFamily];
  if (file.columns.length) tags.push("有字段结构");
  if (!file.sample && shouldReadText({ type: file.mime }, file.extension)) tags.push("未读取内容");
  return tags;
}

function normalizeAiResults(items, files) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return files.map((file) => {
    const ai = byId.get(file.id);
    if (!ai) return classifyOne(file, categories(), true);
    const typeFamily = familyForType(ai.type || file.detectedType, file.extension);
    return {
      id: file.id,
      name: file.name,
      size: file.size,
      type: ai.type || file.detectedType,
      typeFamily,
      category: ai.category || "待人工确认",
      confidence: clamp(Number(ai.confidence) || 0.72, 0.2, 0.99),
      columns: file.columns,
      summary: ai.summary || buildSummary(file),
      reason: ai.reason || "AI 服务返回分类结果",
      actions: Array.isArray(ai.actions) && ai.actions.length ? ai.actions.slice(0, 6) : pipelineByType[typeFamily],
      tags: Array.isArray(ai.tags) ? ai.tags.slice(0, 8) : buildTags(file, ai.category || "待人工确认", typeFamily),
    };
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function render() {
  renderMetrics();
  renderResults();
  renderGroups();
  renderPipeline();
  const hasData = state.results.length > 0;
  elements.resultPanel.classList.toggle("has-data", hasData);
  elements.exportCsv.disabled = !hasData;
  elements.exportJson.disabled = !hasData;
}

function renderMetrics() {
  const typeCount = new Set(state.results.map((item) => item.type)).size;
  const categoryCount = new Set(state.results.map((item) => item.category)).size;
  const avg = state.results.length ? state.results.reduce((sum, item) => sum + item.confidence, 0) / state.results.length : 0;
  elements.metricFiles.textContent = String(state.files.length);
  elements.metricTypes.textContent = String(typeCount);
  elements.metricCategories.textContent = String(categoryCount);
  elements.metricConfidence.textContent = `${Math.round(avg * 100)}%`;
}

function renderResults() {
  elements.resultBody.innerHTML = "";
  for (const item of state.results) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>
        <span class="file-name">${escapeHtml(item.name)}</span>
        <span class="subtle">${escapeHtml(item.summary)}</span>
      </td>
      <td><span class="pill">${escapeHtml(item.type)}</span></td>
      <td>
        <strong>${escapeHtml(item.category)}</strong>
        <span class="subtle">${escapeHtml(item.reason)}</span>
      </td>
      <td>
        <span class="confidence">
          <span>${Math.round(item.confidence * 100)}%</span>
          <span class="bar"><span style="width: ${Math.round(item.confidence * 100)}%"></span></span>
        </span>
      </td>
      <td><span class="steps">${item.actions.map((step) => `<span class="step">${escapeHtml(step)}</span>`).join("")}</span></td>
    `;
    elements.resultBody.appendChild(row);
  }
}

function renderGroups() {
  const groups = groupBy(state.results, "category");
  elements.groupList.innerHTML = "";
  for (const [category, items] of groups) {
    const node = document.createElement("article");
    node.className = "group-item";
    node.innerHTML = `
      <div class="group-heading">
        <span>${escapeHtml(category)}</span>
        <span>${items.length} 个文件</span>
      </div>
      <div class="group-files">
        ${items.map((item) => `<span class="mini-file">${escapeHtml(item.name)}</span>`).join("")}
      </div>
    `;
    elements.groupList.appendChild(node);
  }
}

function renderPipeline() {
  const groups = groupBy(state.results, "typeFamily");
  elements.pipelineList.innerHTML = "";
  for (const [family, items] of groups) {
    const steps = pipelineByType[family] || pipelineByType.generic;
    const node = document.createElement("article");
    node.className = "pipeline-item";
    node.innerHTML = `
      <div class="pipeline-heading">
        <span>${escapeHtml(labelForFamily(family))}</span>
        <span>${items.length} 个文件</span>
      </div>
      <div class="steps">${steps.map((step) => `<span class="step">${escapeHtml(step)}</span>`).join("")}</div>
      <div class="group-files">${items.map((item) => `<span class="mini-file">${escapeHtml(item.name)}</span>`).join("")}</div>
    `;
    elements.pipelineList.appendChild(node);
  }
}

function groupBy(items, key) {
  const map = new Map();
  for (const item of items) {
    const value = item[key] || "其他";
    if (!map.has(value)) map.set(value, []);
    map.get(value).push(item);
  }
  return map;
}

function labelForFamily(family) {
  const labels = {
    table: "表格数据处理流",
    json: "JSON 数据处理流",
    log: "日志数据处理流",
    code: "代码数据处理流",
    document: "文档数据处理流",
    media: "媒体素材处理流",
    archive: "压缩备份处理流",
    generic: "通用处理流",
  };
  return labels[family] || labels.generic;
}

function switchView(view) {
  document.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.view === view;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  elements.resultView.classList.toggle("active", view === "results");
  elements.groupView.classList.toggle("active", view === "groups");
  elements.pipelineView.classList.toggle("active", view === "pipeline");
}

async function loadSamples() {
  const samples = [
    new File(["name,email,phone,city\n张三,zhang@example.com,13800000000,上海\n李四,li@example.com,13900000000,无锡"], "customers.csv", { type: "text/csv" }),
    new File(["2026-06-13 10:20:11 ERROR api timeout request_id=88\n2026-06-13 10:21:45 WARN retry payment service"], "server.log", { type: "text/plain" }),
    new File(['{"order_id":"A1024","product":"sensor","amount":3699,"payment":"paid"}'], "order.json", { type: "application/json" }),
    new File(["# 数据结构实验报告\n顺序表、队列、二叉树实验过程与结果截图。"], "experiment_report.md", { type: "text/markdown" }),
  ];
  await ingestFiles(samples);
  analyze();
}

function exportJson() {
  download("classification-results.json", JSON.stringify(state.results, null, 2), "application/json");
}

function exportCsv() {
  const header = ["文件名", "大小", "识别类型", "分类", "置信度", "原因", "建议处理"];
  const rows = state.results.map((item) => [
    item.name,
    item.size,
    item.type,
    item.category,
    `${Math.round(item.confidence * 100)}%`,
    item.reason,
    item.actions.join(" / "),
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  download("classification-results.csv", csv, "text/csv;charset=utf-8");
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "未知大小";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
