# AI 数据分类处理台

一个本地优先的数据分类处理原型：可以批量识别文件类型、推断分类、生成处理流程，并可选接入云端 AI 或本地大模型。

## 功能

- 批量选择或拖入文件
- 识别 CSV、TSV、JSON、日志、文本、Markdown、代码、Word/PDF/Excel/PPT、图片、音频、视频、压缩包等类型
- 本地智能规则分类，不配置 AI 也能使用
- 可自定义分类目标
- 查看结果、分组和处理流程
- 导出 JSON / CSV
- 后端安全读取 `.env`，避免把 AI 密钥暴露到浏览器或 GitHub
- 支持 OpenAI-compatible 接口和 Ollama 本地模型

## 直接打开

双击打开：

```text
index.html
```

这种方式只使用浏览器本地智能分类，不会连接后端，也不会调用 AI。

## 启动本地服务

```powershell
cd "C:\Users\niminghao\Documents\New project\ai-data-classifier"
node server.js
```

然后打开：

```text
http://localhost:4173
```

如果你安装了 Node.js，也可以使用：

```powershell
npm start
```

## 配置云端 AI

复制 `.env.example` 为 `.env`：

```powershell
copy .env.example .env
```

编辑 `.env`：

```env
AI_PROVIDER=openai-compatible
AI_API_URL=https://api.openai.com/v1/chat/completions
AI_API_KEY=你的密钥
AI_MODEL=gpt-4.1-mini
```

重新启动：

```powershell
node server.js
```

页面顶部会显示 AI 状态。点击左侧“测试 AI”可以确认连接是否正常。

## 配置 Ollama 本地模型

先启动 Ollama，并确保模型已经下载，例如：

```powershell
ollama pull qwen2.5:7b
ollama serve
```

`.env` 示例：

```env
AI_PROVIDER=ollama
AI_API_URL=http://localhost:11434/api/chat
AI_MODEL=qwen2.5:7b
```

Ollama 模式不需要云端 API 密钥。

## 安全提醒

- 不要把 `.env` 提交到 GitHub。
- 不要把密钥写进 `index.html`、`app.js` 或任何前端文件。
- 云端 AI 会收到文件名、字段名和内容抽样；处理敏感数据时建议使用本地模型。

## 开发检查

```powershell
npm run check
```
