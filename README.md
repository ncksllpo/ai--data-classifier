# AI 数据分类处理台

这是一个可直接运行的原型，用来把不同来源的数据自动识别、分类、给出处理步骤，并导出结果。

## 已实现

- 批量选择或拖入文件
- 自动识别 CSV、TSV、JSON、日志、文本、Markdown、代码、Word/PDF/Excel/PPT、图片、音频、视频、压缩包等类型
- 根据文件名、扩展名、MIME、字段名、文本抽样进行本地智能分类
- 支持自定义分类目标
- 按分类分组查看
- 按数据类型生成处理流程建议
- 导出 JSON 和 CSV
- 可选接入 OpenAI-compatible Chat Completions 风格的 AI 服务

## 直接打开

双击打开：

```text
ai-data-classifier/index.html
```

这种方式可以使用本地智能分类，但不会连接服务端 AI。

## 启动本地服务

```powershell
cd "C:\Users\niminghao\Documents\New project\ai-data-classifier"
node server.js
```

然后打开：

```text
http://localhost:4173
```

## 接入 AI

PowerShell 示例：

```powershell
$env:AI_API_KEY="你的密钥"
$env:AI_MODEL="你的模型名称"
node server.js
```

可选指定接口地址：

```powershell
$env:AI_API_URL="https://api.openai.com/v1/chat/completions"
```

没有配置 `AI_API_KEY` 和 `AI_MODEL` 时，系统会自动使用本地智能规则，不影响基本使用。

## 下一步可以扩展

- 用解析库读取 `.xlsx`、`.docx`、`.pdf` 的正文内容
- 接本地大模型，避免敏感数据出本机
- 增加数据库连接器
- 增加自动清洗、去重、字段映射和批量导出
- 增加用户登录、任务队列、历史记录和审计日志
