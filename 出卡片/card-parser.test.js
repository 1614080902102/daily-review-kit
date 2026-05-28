const test = require("node:test");
const assert = require("node:assert");
const { buildCard } = require("./card-parser.js");

const learningMd = `# 2026-03-17 日记录

> 每日一句：稳步推进的一天

## 身体状态

| 项目 | 记录 |
|------|------|
| 睡眠 | 8h11min |
| 运动 | 散步 30min |

---

## 今日完成

### 学习
- 理解 Tool Calling
- 接入 LangChain

### 工作 / 项目
- 重命名日报文件

### 生活事务
- 盒马采购

---

## 学习记录（有则填）

| 概念 | 说明 |
|------|------|
| Tool Calling | 模型只返回 JSON |

**卡点**：
- StructuredTool not callable

**明日继续**：
- 理解 ReAct

---

## 心情与感受

> 今天整体状态：心情舒畅。
> 让我开心的事：散步。

---

## 明日三件事

1. 学习 ReAct
2. 添加工具
3. 早点睡
`;

const genericMd = `# 2026-05-28 日记录

> 每日一句：平稳的一天

## 身体状态

| 项目 | 记录 |
|------|------|
| 睡眠 | 7h |

---

## 今日完成

### 工作 / 项目
- 开了个会

### 生活事务
- 买菜

---

## 心情与感受

> 今天还行。

---

## 明日三件事

1. 写周报
2. 锻炼
3. 早睡
`;

test("身体状态渲染成表格行", () => {
  const html = buildCard(learningMd, {});
  assert.match(html, /<td>睡眠<\/td><td>8h11min<\/td>/);
  assert.match(html, /<td>运动<\/td><td>散步 30min<\/td>/);
});

test("身体状态表格单元含冒号（如时间 23:51）不被误拆", () => {
  const md = `# 2026-03-17 日记录

> 每日一句：测试

## 身体状态

| 项目 | 记录 |
|------|------|
| 睡眠 | 入睡 23:51 / 起床 08:02 |
| 运动 | 散步 30min（12:30） |

## 明日三件事

1. a
`;
  const html = buildCard(md, {});
  assert.match(html, /<td>睡眠<\/td><td>入睡 23:51 \/ 起床 08:02<\/td>/);
  assert.match(html, /<td>运动<\/td><td>散步 30min（12:30）<\/td>/);
});

test("今日完成各子项渲染为 li", () => {
  const html = buildCard(learningMd, {});
  assert.match(html, /<li>理解 Tool Calling<\/li>/);
  assert.match(html, /<li>重命名日报文件<\/li>/);
});

test("学习记录概念表 / 卡点 / 明日继续渲染", () => {
  const html = buildCard(learningMd, {});
  assert.match(html, /<td>Tool Calling<\/td><td>模型只返回 JSON<\/td>/);
  assert.match(html, /<li>StructuredTool not callable<\/li>/);
  assert.match(html, /<li>理解 ReAct<\/li>/);
});

test("心情去掉引用/列表前缀并保留换行", () => {
  const html = buildCard(learningMd, {});
  assert.match(html, /今天整体状态：心情舒畅。/);
  assert.ok(!/^&gt;/.test(html), "不应残留 > 前缀");
});

test("明日三件事渲染为有序列表项", () => {
  const html = buildCard(learningMd, {});
  assert.match(html, /<li>学习 ReAct<\/li>/);
  assert.match(html, /<li>早点睡<\/li>/);
});

test("通用版（无学习记录）不渲染学习记录段，且编号连续无跳号", () => {
  const html = buildCard(genericMd, {});
  assert.ok(!html.includes("学习记录"), "通用版不应出现学习记录段标题");
  assert.match(html, /data-num="§03">心情与感受/, "无学习段时心情应顺延为 §03，不留空号");
});

test("空的今日完成子项不渲染该 h3", () => {
  const html = buildCard(genericMd, {});
  assert.ok(!/>学习<\/h3>/.test(html), "通用版无学习项时不应出现『学习』h3");
  assert.match(html, />工作 \/ 项目<\/h3>/);
});

test("署名为空时不渲染 footer / watermark", () => {
  const html = buildCard(genericMd, {});
  assert.ok(!html.includes("class=\"footer\""), "无署名不应有 footer");
  assert.ok(!html.includes("class=\"watermark\""), "无署名不应有 watermark");
});

test("署名非空时渲染 footer 与 watermark", () => {
  const html = buildCard(genericMd, { sign: "小明" });
  assert.match(html, /class="footer">@ 小明</);
  assert.match(html, /class="watermark"/);
});

test("HTML 特殊字符被转义、反引号转 code", () => {
  const md = `# 2026-05-28 日记录

> 每日一句：测试 <b> 与 \`code\`

## 身体状态

| 项目 | 记录 |
|------|------|
| 备注 | a<b |

## 心情与感受

> ok

## 明日三件事

1. a
`;
  const html = buildCard(md, {});
  assert.match(html, /a&lt;b/);
  assert.match(html, /<code>code<\/code>/);
});
