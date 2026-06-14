const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const root = __dirname;
loadEnvFile(path.join(root, ".env"));

const config = readConfig();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    if (url.pathname === "/api/status") {
      return sendJson(res, statusPayload());
    }

    if (url.pathname === "/api/ai-test" && req.method === "POST") {
      if (!config.aiEnabled) {
        return sendJson(res, { ok: false, error: "AI service is not configured." }, 400);
      }

      const startedAt = Date.now();
      const result = await requestAiJson({
        system: "Return JSON only. Use this schema: {\"ok\":true,\"message\":\"short text\"}.",
        user: "Reply with a tiny JSON object to confirm that the AI connection works.",
      });

      return sendJson(res, {
        ok: true,
        latencyMs: Date.now() - startedAt,
        model: config.aiModel,
        provider: config.aiProvider,
        result,
      });
    }

    if (url.pathname === "/api/classify" && req.method === "POST") {
      const payload = await readJson(req);
      const items = config.aiEnabled ? await classifyWithAi(payload) : localClassify(payload);
      return sendJson(res, { items, mode: config.aiEnabled ? "ai" : "local" });
    }

    if (url.pathname.startsWith("/api/")) {
      return sendJson(res, { error: "Not found" }, 404);
    }

    return serveStatic(url.pathname, res);
  } catch (error) {
    console.error(error);
    return sendJson(res, { error: error.message || "Server error", items: [] }, 500);
  }
});

server.listen(config.port, () => {
  console.log(`AI data classifier running at http://localhost:${config.port}`);
  console.log(config.aiEnabled ? `AI service enabled: ${config.aiProvider} / ${config.aiModel}` : "AI service disabled. Configure .env to enable it.");
});

function readConfig() {
  const aiProvider = (process.env.AI_PROVIDER || "openai-compatible").trim().toLowerCase();
  const defaultUrl = aiProvider === "ollama" ? "http://localhost:11434/api/chat" : "https://api.openai.com/v1/chat/completions";
  const aiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
  const aiModel = process.env.AI_MODEL || "";
  const aiUrl = process.env.AI_API_URL || defaultUrl;
  const sampleLimit = readNumber(process.env.AI_SAMPLE_LIMIT, 3000);
  const timeoutMs = readNumber(process.env.AI_REQUEST_TIMEOUT_MS, 30000);
  const port = readNumber(process.env.PORT, 4173);
  const aiEnabled = Boolean(aiModel && (aiProvider === "ollama" || aiKey));

  return {
    aiEnabled,
    aiKey,
    aiModel,
    aiProvider,
    aiUrl,
    port,
    sampleLimit,
    timeoutMs,
  };
}

function statusPayload() {
  return {
    available: true,
    aiEnabled: config.aiEnabled,
    provider: config.aiProvider,
    model: config.aiModel || "not configured",
    url: config.aiUrl,
    hasKey: Boolean(config.aiKey),
    keyPreview: config.aiKey ? maskSecret(config.aiKey) : "",
    sampleLimit: config.sampleLimit,
    timeoutMs: config.timeoutMs,
  };
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const equals = trimmed.indexOf("=");
    if (equals <= 0) continue;

    const key = trimmed.slice(0, equals).trim();
    let value = trimmed.slice(equals + 1).trim();
    value = value.replace(/^["']|["']$/g, "");
    if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
      process.env[key] = value;
    }
  }
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function serveStatic(requestPath, res) {
  const cleanPath = requestPath === "/" ? "/index.html" : decodeURIComponent(requestPath);
  const filePath = path.resolve(root, `.${cleanPath}`);
  const rootPath = path.resolve(root);

  if (filePath !== rootPath && !filePath.startsWith(`${rootPath}${path.sep}`)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      return res.end("Not found");
    }
    const type = mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type });
    res.end(data);
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

async function classifyWithAi(payload) {
  const compactFiles = (payload.files || []).map((file) => ({
    id: String(file.id || ""),
    name: String(file.name || ""),
    size: Number(file.size || 0),
    mime: String(file.mime || ""),
    extension: String(file.extension || ""),
    detectedType: String(file.detectedType || ""),
    columns: Array.isArray(file.columns) ? file.columns.slice(0, 30) : [],
    sample: String(file.sample || "").slice(0, config.sampleLimit),
  }));

  const system = [
    "You are a data classification engine.",
    "Classify every file into the best matching category.",
    "Prefer the categories provided by the user. If autoCategory is true, you may create a short new category.",
    "Return JSON only. Do not return markdown.",
    "Required schema: {\"items\":[{\"id\":\"\",\"category\":\"\",\"confidence\":0.0,\"type\":\"\",\"summary\":\"\",\"reason\":\"\",\"actions\":[\"\"],\"tags\":[\"\"]}]}",
    "confidence must be a number from 0 to 1.",
  ].join("\n");

  const result = await requestAiJson({
    system,
    user: JSON.stringify({
      categories: payload.categories || [],
      autoCategory: Boolean(payload.autoCategory),
      files: compactFiles,
    }),
  });

  return normalizeAiItems(result.items || [], compactFiles);
}

async function requestAiJson({ system, user }) {
  if (config.aiProvider === "ollama") {
    return requestOllamaJson({ system, user });
  }
  return requestOpenAiCompatibleJson({ system, user });
}

async function requestOpenAiCompatibleJson({ system, user }) {
  const response = await fetchWithTimeout(config.aiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.aiKey}`,
    },
    body: JSON.stringify({
      model: config.aiModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  const data = await parseAiResponse(response);
  const content = data.choices?.[0]?.message?.content || data.output_text || "{}";
  return parseJsonFromText(content);
}

async function requestOllamaJson({ system, user }) {
  const response = await fetchWithTimeout(config.aiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.aiModel,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      options: { temperature: 0.1 },
    }),
  });

  const data = await parseAiResponse(response);
  const content = data.message?.content || data.response || "{}";
  return parseJsonFromText(content);
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function parseAiResponse(response) {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`AI request failed: ${response.status} ${text.slice(0, 300)}`);
  }
  return response.json();
}

function parseJsonFromText(text) {
  const value = String(text || "").trim();
  try {
    return JSON.parse(value);
  } catch {
    const match = value.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI response did not contain JSON.");
    return JSON.parse(match[0]);
  }
}

function normalizeAiItems(items, files) {
  const byId = new Map(items.map((item) => [String(item.id || ""), item]));
  return files.map((file) => {
    const item = byId.get(file.id) || {};
    const type = String(item.type || file.detectedType || t("unknownData"));
    const category = String(item.category || t("manualReview"));
    return {
      id: file.id,
      category,
      confidence: clamp(Number(item.confidence) || 0.72, 0.1, 0.99),
      type,
      summary: String(item.summary || `${file.mime}; ${file.size} bytes`).slice(0, 220),
      reason: String(item.reason || "AI classified this file from its metadata and content sample.").slice(0, 260),
      actions: cleanList(item.actions, actionsForType(type)),
      tags: cleanList(item.tags, [category, type, file.extension].filter(Boolean)),
    };
  });
}

function localClassify(payload) {
  const categories = Array.isArray(payload.categories) && payload.categories.length ? payload.categories : [t("manualReview")];
  return (payload.files || []).map((file) => {
    const type = file.detectedType || detectType(file.name || "", file.mime || "");
    const category = chooseCategory(file, categories);
    return {
      id: String(file.id || ""),
      category,
      confidence: 0.68,
      type,
      summary: `${file.mime || "unknown MIME"}; ${file.size || 0} bytes`,
      reason: "Server AI is not configured, so local rules were used.",
      actions: actionsForType(type),
      tags: [category, type, file.extension].filter(Boolean),
    };
  });
}

function detectType(name, mime) {
  const extension = path.extname(name).slice(1).toLowerCase();
  if (["csv", "tsv", "xlsx", "xls"].includes(extension)) return t("tableData");
  if (["json", "jsonl"].includes(extension)) return t("jsonData");
  if (["log"].includes(extension)) return t("logData");
  if (["doc", "docx", "pdf", "md", "txt"].includes(extension)) return t("documentData");
  if (["zip", "rar", "7z"].includes(extension)) return t("archiveData");
  if (["png", "jpg", "jpeg", "gif", "webp", "mp3", "wav", "mp4", "mov"].includes(extension)) return t("mediaData");
  if (mime.startsWith("image/")) return t("imageData");
  return t("unknownData");
}

function chooseCategory(file, categories) {
  const text = `${file.name || ""} ${file.detectedType || ""} ${file.sample || ""}`.toLowerCase();
  const scored = CATEGORY_RULES.map((rule) => ({
    rule,
    score: rule.keywords.reduce((sum, keyword) => sum + (text.includes(keyword.toLowerCase()) ? 1 : 0), 0),
  })).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (best && best.score > 0) {
    return resolveCategory(best.rule.labels, categories);
  }
  return categories.includes(t("manualReview")) ? t("manualReview") : categories[0];
}

function resolveCategory(labels, categories) {
  for (const label of labels) {
    const exact = categories.find((category) => category === label);
    if (exact) return exact;
  }
  for (const label of labels) {
    const fuzzy = categories.find((category) => category.includes(label) || label.includes(category));
    if (fuzzy) return fuzzy;
  }
  return labels[0] || t("manualReview");
}

function actionsForType(type) {
  if (/CSV|TSV|spreadsheet|\u8868\u683c|\u7535\u5b50\u8868\u683c/i.test(type)) {
    return [t("detectFields"), t("cleanEmpty"), t("dedupe"), t("groupSummary")];
  }
  if (/JSON/i.test(type)) {
    return [t("validateStructure"), t("expandPaths"), t("normalizeTypes")];
  }
  if (/log|\u65e5\u5fd7/i.test(type)) {
    return [t("parseTime"), t("extractLevel"), t("clusterErrors")];
  }
  if (/document|pdf|word|markdown|\u6587\u6863|\u6587\u672c/i.test(type)) {
    return [t("extractText"), t("extractKeywords"), t("generateSummary")];
  }
  if (/media|image|audio|video|\u5a92\u4f53|\u56fe\u7247|\u97f3\u9891|\u89c6\u9891/i.test(type)) {
    return [t("extractMetadata"), "OCR/STT", t("tagAssets")];
  }
  if (/archive|zip|rar|\u538b\u7f29/i.test(type)) {
    return [t("listFiles"), t("detectDuplicates"), t("archive")];
  }
  return [t("detectType"), t("sampleContent"), t("inferCategory")];
}

function cleanList(value, fallback) {
  if (!Array.isArray(value)) return fallback;
  const list = value.map((item) => String(item).trim()).filter(Boolean).slice(0, 8);
  return list.length ? list : fallback;
}

function readNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function maskSecret(secret) {
  if (secret.length <= 8) return "****";
  return `${secret.slice(0, 4)}...${secret.slice(-4)}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function t(key) {
  return TEXT[key] || key;
}

const TEXT = {
  manualReview: "\u5f85\u4eba\u5de5\u786e\u8ba4",
  unknownData: "\u672a\u77e5\u6570\u636e",
  tableData: "\u8868\u683c\u6570\u636e",
  jsonData: "JSON \u6570\u636e",
  logData: "\u65e5\u5fd7",
  documentData: "\u6587\u6863",
  archiveData: "\u538b\u7f29\u5305",
  mediaData: "\u5a92\u4f53",
  imageData: "\u56fe\u7247",
  detectFields: "\u5b57\u6bb5\u8bc6\u522b",
  cleanEmpty: "\u7a7a\u503c\u6e05\u6d17",
  dedupe: "\u53bb\u91cd",
  groupSummary: "\u5206\u7ec4\u6c47\u603b",
  validateStructure: "\u7ed3\u6784\u6821\u9a8c",
  expandPaths: "\u952e\u8def\u5f84\u5c55\u5f00",
  normalizeTypes: "\u7c7b\u578b\u6807\u51c6\u5316",
  parseTime: "\u65f6\u95f4\u89e3\u6790",
  extractLevel: "\u7b49\u7ea7\u63d0\u53d6",
  clusterErrors: "\u9519\u8bef\u805a\u7c7b",
  extractText: "\u6b63\u6587\u62bd\u53d6",
  extractKeywords: "\u5173\u952e\u8bcd\u63d0\u53d6",
  generateSummary: "\u6458\u8981\u751f\u6210",
  extractMetadata: "\u5143\u6570\u636e\u63d0\u53d6",
  tagAssets: "\u7d20\u6750\u6807\u7b7e",
  listFiles: "\u6e05\u5355\u751f\u6210",
  detectDuplicates: "\u91cd\u590d\u68c0\u6d4b",
  archive: "\u5f52\u6863",
  detectType: "\u7c7b\u578b\u8bc6\u522b",
  sampleContent: "\u5185\u5bb9\u62bd\u6837",
  inferCategory: "\u7c7b\u522b\u63a8\u65ad",
};

const CATEGORY_RULES = [
  {
    labels: ["\u5ba2\u6237\u4e0e\u8054\u7cfb\u4eba", "Customer & Contacts"],
    keywords: ["customer", "client", "contact", "phone", "email", "address", "\u5ba2\u6237", "\u8054\u7cfb\u4eba", "\u7535\u8bdd", "\u90ae\u7bb1"],
  },
  {
    labels: ["\u8ba2\u5355\u4e0e\u4ea4\u6613", "Orders & Transactions"],
    keywords: ["order", "trade", "payment", "sku", "product", "amount", "\u8ba2\u5355", "\u4ea4\u6613", "\u652f\u4ed8", "\u5546\u54c1"],
  },
  {
    labels: ["\u8d22\u52a1\u4e0e\u53d1\u7968", "Finance & Invoices"],
    keywords: ["invoice", "receipt", "tax", "finance", "cost", "revenue", "\u53d1\u7968", "\u7a0e", "\u8d22\u52a1", "\u62a5\u9500"],
  },
  {
    labels: ["\u6559\u5b66\u4e0e\u5b66\u4e60", "Teaching & Learning"],
    keywords: ["course", "student", "teacher", "score", "homework", "experiment", "\u8bfe\u7a0b", "\u5b66\u751f", "\u8001\u5e08", "\u5b9e\u9a8c", "\u62a5\u544a"],
  },
  {
    labels: ["\u65e5\u5fd7\u4e0e\u8fd0\u7ef4", "Logs & Operations"],
    keywords: ["error", "warn", "info", "trace", "server", "request", "latency", "\u65e5\u5fd7", "\u9519\u8bef", "\u544a\u8b66", "\u670d\u52a1\u5668"],
  },
  {
    labels: ["\u4ee3\u7801\u4e0e\u6280\u672f", "Code & Technology"],
    keywords: ["function", "class", "import", "const", "return", "include", "\u4ee3\u7801", "\u63a5\u53e3", "\u51fd\u6570", "\u7b97\u6cd5"],
  },
  {
    labels: ["\u6587\u6863\u4e0e\u62a5\u544a", "Documents & Reports"],
    keywords: ["summary", "report", "proposal", "contract", "chapter", "\u6458\u8981", "\u62a5\u544a", "\u65b9\u6848", "\u5408\u540c", "\u8bba\u6587"],
  },
  {
    labels: ["\u5a92\u4f53\u4e0e\u7d20\u6750", "Media & Assets"],
    keywords: ["image", "video", "audio", "photo", "asset", "\u7d20\u6750", "\u56fe\u7247", "\u89c6\u9891", "\u97f3\u9891"],
  },
  {
    labels: ["\u538b\u7f29\u5305\u4e0e\u5907\u4efd", "Archives & Backups"],
    keywords: ["zip", "rar", "backup", "archive", "dump", "\u538b\u7f29", "\u5907\u4efd", "\u5f52\u6863"],
  },
];
