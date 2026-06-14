const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const root = __dirname;
const port = Number(process.env.PORT || 4173);
const aiKey = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
const aiModel = process.env.AI_MODEL || "";
const aiUrl = process.env.AI_API_URL || "https://api.openai.com/v1/chat/completions";
const aiEnabled = Boolean(aiKey && aiModel);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname === "/api/status") {
      return sendJson(res, {
        available: true,
        aiEnabled,
        model: aiModel || "未配置",
        provider: aiUrl,
      });
    }

    if (url.pathname === "/api/classify" && req.method === "POST") {
      const payload = await readJson(req);
      const items = aiEnabled ? await classifyWithAi(payload) : localClassify(payload);
      return sendJson(res, { items });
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

server.listen(port, () => {
  console.log(`AI data classifier running at http://localhost:${port}`);
  console.log(aiEnabled ? `AI service enabled with model: ${aiModel}` : "AI service disabled. Set AI_API_KEY and AI_MODEL to enable it.");
});

function sendJson(res, data, status = 200) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function serveStatic(requestPath, res) {
  const cleanPath = requestPath === "/" ? "/index.html" : decodeURIComponent(requestPath);
  const filePath = path.normalize(path.join(root, cleanPath));
  if (!filePath.startsWith(root)) {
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
    id: file.id,
    name: file.name,
    size: file.size,
    mime: file.mime,
    extension: file.extension,
    detectedType: file.detectedType,
    columns: file.columns,
    sample: String(file.sample || "").slice(0, 3000),
  }));

  const system = [
    "你是一个数据分类处理引擎。",
    "请根据文件名、MIME、扩展名、字段和内容抽样，把每个文件归入最合适的数据类别。",
    "只返回 JSON，不要返回 Markdown。",
    "JSON 结构必须是：{\"items\":[{\"id\":\"\",\"category\":\"\",\"confidence\":0.0,\"type\":\"\",\"summary\":\"\",\"reason\":\"\",\"actions\":[\"\"],\"tags\":[\"\"]}]}。",
    "confidence 必须是 0 到 1 之间的小数。",
  ].join("\n");

  const response = await fetch(aiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${aiKey}`,
    },
    body: JSON.stringify({
      model: aiModel,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: JSON.stringify({
            categories: payload.categories || [],
            autoCategory: Boolean(payload.autoCategory),
            files: compactFiles,
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`AI request failed: ${response.status} ${text.slice(0, 300)}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || "{}";
  const parsed = JSON.parse(content);
  return normalizeAiItems(parsed.items || [], compactFiles);
}

function normalizeAiItems(items, files) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return files.map((file) => {
    const item = byId.get(file.id) || {};
    return {
      id: file.id,
      category: String(item.category || "待人工确认"),
      confidence: clamp(Number(item.confidence) || 0.72, 0.1, 0.99),
      type: String(item.type || file.detectedType || "未知数据"),
      summary: String(item.summary || `${file.mime}; ${file.size} bytes`).slice(0, 220),
      reason: String(item.reason || "AI 根据文件特征给出分类").slice(0, 260),
      actions: cleanList(item.actions, ["类型识别", "内容抽样", "类别推断", "人工复核"]),
      tags: cleanList(item.tags, [file.extension, file.detectedType].filter(Boolean)),
    };
  });
}

function localClassify(payload) {
  const categories = payload.categories?.length ? payload.categories : ["待人工确认"];
  return (payload.files || []).map((file) => {
    const type = file.detectedType || detectType(file.name || "", file.mime || "");
    const category = chooseCategory(file, categories);
    return {
      id: file.id,
      category,
      confidence: 0.68,
      type,
      summary: `${file.mime || "未知 MIME"}; ${file.size || 0} bytes`,
      reason: "服务端未启用 AI，已使用本地规则完成分类",
      actions: actionsForType(type),
      tags: [category, type, file.extension].filter(Boolean),
    };
  });
}

function detectType(name, mime) {
  const extension = path.extname(name).slice(1).toLowerCase();
  if (["csv", "tsv", "xlsx", "xls"].includes(extension)) return "表格数据";
  if (["json", "jsonl"].includes(extension)) return "JSON 数据";
  if (["log"].includes(extension)) return "日志";
  if (["doc", "docx", "pdf", "md", "txt"].includes(extension)) return "文档";
  if (["png", "jpg", "jpeg", "gif", "webp", "mp3", "wav", "mp4"].includes(extension)) return "媒体";
  if (mime.startsWith("image/")) return "图片";
  return "未知数据";
}

function chooseCategory(file, categories) {
  const text = `${file.name || ""} ${file.detectedType || ""} ${file.sample || ""}`.toLowerCase();
  const rules = [
    ["客户与联系人", ["customer", "client", "email", "phone", "客户", "联系人", "电话", "邮箱"]],
    ["订单与交易", ["order", "payment", "product", "订单", "交易", "支付"]],
    ["财务与发票", ["invoice", "tax", "finance", "发票", "财务", "税"]],
    ["教学与学习", ["course", "student", "teacher", "experiment", "课程", "学生", "实验", "报告"]],
    ["日志与运维", ["error", "warn", "server", "日志", "错误", "告警"]],
    ["代码与技术", ["function", "class", "import", "代码", "函数"]],
    ["媒体与素材", ["image", "video", "audio", "图片", "视频", "音频"]],
  ];
  for (const [category, words] of rules) {
    if (categories.includes(category) && words.some((word) => text.includes(word))) return category;
  }
  return categories.includes("待人工确认") ? "待人工确认" : categories[0];
}

function actionsForType(type) {
  if (/表格/.test(type)) return ["字段识别", "空值清洗", "去重", "分组汇总"];
  if (/JSON/.test(type)) return ["结构校验", "键路径展开", "类型标准化"];
  if (/日志/.test(type)) return ["时间解析", "等级提取", "错误聚类"];
  if (/文档/.test(type)) return ["正文抽取", "关键词提取", "摘要生成"];
  if (/媒体|图片|音频|视频/.test(type)) return ["元数据提取", "OCR/转写", "素材标签"];
  return ["类型识别", "内容抽样", "类别推断"];
}

function cleanList(value, fallback) {
  if (!Array.isArray(value)) return fallback;
  const list = value.map((item) => String(item).trim()).filter(Boolean).slice(0, 8);
  return list.length ? list : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
