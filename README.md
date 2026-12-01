# GYZApp · 股宇宙静态站点集

财富在线「股宇宙」产品线的纯静态站点合集：个人主页、股票知识库、证券从业考试学习系统、技术博客与活动专题页。**零构建、零依赖**，直接托管于 GitHub Pages。

🔗 线上地址：**https://bayshier.github.io/GYZApp/**

## 站点矩阵

| 页面 | 入口 | 说明 |
|------|------|------|
| 🏠 Easin 主页 | [easin.html](https://bayshier.github.io/GYZApp/easin.html) | 编辑部风格个人主页：二进制数字雨背景、23 个技术 Logo 组成的 3D 星球（可拖拽/点击跳官网）、Works 时间线（全部可点击直达） |
| 📚 股宇宙知识库 | [knowledge.html](https://bayshier.github.io/GYZApp/knowledge.html) | 股票教学百科：33 篇教程、30 条名词表、25 个财经网址导航、3D 关键词星球、小白 6 步路线、AI 教学板块（吴恩达大模型系列 30 章 + 大模型应用开发 7 章 + Agent 底层逻辑全量版 35 讲） |
| ✍️ 证券从业考试学习 | [quiz.html](https://bayshier.github.io/GYZApp/quiz.html) | 两科完整备考系统（见下方详细功能） |
| 🙏 资料来源公示 | [sources.html](https://bayshier.github.io/GYZApp/sources.html) | 数据来源与致谢公示页 + 免责声明（新来源必须同步此页） |
| 🤖 AI 学堂 | [learningAI 仓库](https://github.com/bayshier/learningAI) · [在线访问](https://bayshier.github.io/learningAI/) | 团队 AI 课程 5 讲（大模型/Prompt/RAG/Agent/MCP/产品落地），课程体系参考 itshen/learn-ai（AGPL-3.0），独立仓库托管，知识库首页横幅直达 |
| 📜 MCP 博客 | [blog-kotlin-mcp.html](https://bayshier.github.io/GYZApp/blog-kotlin-mcp.html) | 《我给 AI 写了两个 Kotlin MCP 服务器》——kline-mcp + android-mcp 架构与踩坑 |
| ✍️ 技术博客（共 15 篇） | [easin.html#works](https://bayshier.github.io/GYZApp/easin.html) | MCP / Agent 基建 / Jenkins 双端打包 / AI 图像 / Three.js 小游戏等，入口统一在主页 Works 时间线；与掘金双向同步（见下方「博客与掘金同步」） |
| 🤖 Harness 博客 | [blog-harness-engineering.html](https://bayshier.github.io/GYZApp/blog-harness-engineering.html) | 企业级多 Agent 协同实战：OODA、fail-closed 沙箱、自进化 Skill |
| 📈 K线视觉博客 | [blog-kline-vision.html](https://bayshier.github.io/GYZApp/blog-kline-vision.html) | 多模态 AI 判读 K线形态：头肩顶/W底/旗形 3/3 盲测全对 |
| 🎉 27 周年庆 | [cfzx2027.html](https://bayshier.github.io/GYZApp/cfzx2027.html) | 财富在线 27 周年专题：视频、历程、留影墙 |
| 🚪 根入口 | [index.html](https://bayshier.github.io/GYZApp/index.html) | 站点根地址，统一跳转个人主页 |

APP 下载入口统一在[个人主页 Works](https://bayshier.github.io/GYZApp/easin.html)（应用宝渠道）。

## 证券从业考试学习系统

两场考试（证券市场基本法律法规 + 金融市场基础知识）的完整备考闭环：

- **知识点学习**：24 篇 PDF 全量提取文档（考点精讲×8、备考100条、口诀、章节讲义×8、应试笔记 2 部共 52 万字、新旧法条对照表、2021/2025 考试大纲），3156 个小节，按科目懒加载
- **9月押题**：[2026.09] LC 终极押题 6 套（法规×2 / 金融×2 / 投顾×2）共 710 题，单选/多选/判断/综合案例四题型，含名师解析
- **提分密训**：[2026.09] 乐橙网 5 套（法规密训×2 / 金融密训 / 金融模拟密卷 / 金融章节母题）共 646 题，含逐题解析
- **2026题库**：**重点押题×6**（[2026.11] LC 最后三套卷，法规/金融各三卷，独立聚合页 `#/focus` 分科连刷）+ 6月LC押题×4 + 9月LC300题×2 + 11月LC300题×5 + 6月真题汇编×2 共 2236 题（真题为考生回忆版、11月卷为扫描件 OCR，个别题干受限原始版面）
- **历年真题**：11 套试卷——2019-2024 六年考试真题（回忆版）+ 2021.12 两场机考真题 + 考前冲刺卷×3，按套刷题
- **重点速记**：370 张考点卡片（备考100条 98 / 记忆口诀 12 / 数字考点 260），三级智能高亮（数字红显 / 执法术语金线 / 口诀荧光），两科分栏展示
- **题库练习**：2456 题（2019-2024 真题 1753 + 在线补充 566 + 本地 PDF 137，含解析），顺序 / 随机 / 专项
- **模拟考试**：随机抽 50 题限时作答，答题卡跳题，交卷评分 + 错题回顾
- **艾宾浩斯间隔复习**：错题按 1/3/7/14 天调度，首页「今日待复习」提醒
- **薄弱章节雷达**：按模块统计正确率热力条（红<60% 金60-80% 绿≥80%），一键专项补强
- **答题内联知识点**：答完即在解析下方自动展示最相关考点小节
- **错题本 + 正确率统计**：localStorage 持久化，离线可用

## 技术要点

- **纯静态**：HTML + CSS + 原生 JS（ES5 风格），无框架、无构建、无外部 JS 依赖
- **SPA 路由**：知识库与学习系统使用 hash 路由（`#/learn/law/...`）
- **3D 效果**：Fibonacci 球面分布 + 旋转矩阵投影的 Logo/关键词星球（纯 CSS transform）
- **题库管线**：pypdf 提取 → 正则解析三种题源格式 → 去噪去重 → 生成 `js/quiz-data.js` 等数据文件
- **缓存策略**：静态资源引用带 `?v=` 版本号，发布时递增强制刷新
- **主题体系**：知识库系浅色（深蓝 #1a2b4a + 金 #d4a644 + 红涨绿跌）；个人主页深夜蓝编辑风 + 二进制数字雨

## 博客与掘金同步

博客文章与掘金（juejin.cn）双向同步，工具在 `tools/blog-sync/`，**零依赖 Node 脚本，不参与站点构建**，只在本地手动跑。

```bash
node tools/blog-sync/sync.js check          # 离线体检 15 篇：摘要长度/标签/图片/敏感词
node tools/blog-sync/sync.js whoami         # 验证掘金登录态
node tools/blog-sync/sync.js push --dry-run # 预演，不写任何东西
node tools/blog-sync/sync.js push           # 建草稿（不发布），逐篇给草稿链接
node tools/blog-sync/sync.js publish <slug> # 确认后发布；--all 一次全发
node tools/blog-sync/sync.js pull           # 把掘金上的新文章拉回博客（生成页面 + 主页卡片）
node tools/blog-sync/sync.js status         # 本地改没改 / 掘金什么状态 / 该做哪一步
```

规则：

- **每篇只有一个源**。手写的 `blog-*.html` 永远是源，推掘金只做单向转换，从不回写 HTML；从掘金拉回的文章以 `posts/<slug>.md` 为源。
- **凭证在仓库外**：`~/.config/juejin-sync/env` 里的 `JUEJIN_SESSIONID=...`（chmod 600）。`posts.json` 只存 article_id / 草稿 id / 内容指纹。
- **推送前三道门**：敏感词扫描（私有 IP、下载短链、密钥赋值、内部标记）、图片外链化（相对路径转 GitHub Pages 绝对地址）、文末附博客原文链接。
- **不自动覆盖**：两边都改过时 `status` 会标记冲突，需人工决定。
- **掘金侧手工版会被尊重**：`posts.json` 里 `sync_mode: keep_remote` 的文章（如 kline-vision，掘金版图片在掘金图床、排版不同），`push` 默认跳过，加 `--force` 才会覆盖。
- **机审敏感措辞可单独净化**：`taxonomy.json` 的 `sanitize` 段按文章配置「原文 → 替换」，只作用于推往掘金的那份，博客页原文不动（例：pelican-bicycle 里的「API 中转站 / 多把 key」改成「模型网关 / 额度池」，否则会被判未通过）。
- **审核口径**：新文发布会短暂 404，通常 1–3 分钟转公开；`audit_status` 2=通过、1=复审中、-1=拒绝。被拒的文章 `article/update` 改不动（实测报错），只能删掉重发净化版。
- 掘金侧表达不了的东西（内联 SVG、视频、合并单元格）在掘金那份里降级为链接/普通表，博客页原样保留。

## 数据来源与免责声明

> 线上公示页：[资料来源与致谢](https://bayshier.github.io/GYZApp/sources.html)（题目、知识点均来自网络公开数据，来源方可点击跳转）

- **证券学习系统题库**：整理自开源仓库 [zfabc/zhengquantest](https://github.com/zfabc/zhengquantest)（2019-2024 真题回忆版 + 章节练习）、[kawu98661-cell/card-batch-demo](https://github.com/kawu98661-cell/card-batch-demo)（章节分类补充题库）、公开流通的备考教材讲义 PDF 、[2026.09] LC 终极押题与乐橙网提分密训/章节母题/模拟卷（考前辅导材料，仅供内部学习）；官方信息以[中国证券业协会](https://www.sac.net.cn/)为准。
- **AI 教学板块**：两门 Datawhale 万星开源课程全文收录——[llm-cookbook](https://github.com/datawhalechina/llm-cookbook)（吴恩达系列中文版，30 章）、[llm-universe](https://github.com/datawhalechina/llm-universe)（大模型应用开发，7 章）与 [dev-edu/agent-core](https://gitee.com/dev-edu/agent-core)（《Agent 的底层逻辑》全量版 35 讲：课件+每章工程代码快照+附件，第 2 章由作者 xmind 还原，5 个薄章节含标注的编者增补），生成 `js/ai-courses-data.js`，图片直链原仓库。
- **权利与用途**：全部内容仅供个人学习交流，著作权归原作者所有，不作商业用途；权利人可联系 `lanchenyixin@cncfzx.com` 处理下架。
- **投资风险**：证券类内容仅用于从业资格考试备考，不构成任何投资建议；股市有风险，投资需谨慎。

## 目录结构

```
GYZApp/
├── easin.html / knowledge.html / quiz.html     # 三大主站
├── blog-*.html / cfzx2027.html / index.html    # 博客 / 专题 / 下载跳转
├── css/      # easin / knowledge / quiz / blog / anniversary 样式
├── js/
│   ├── knowledge-{data,links,app}.js           # 知识库数据与路由
│   ├── quiz-data.js / quiz-app.js              # 137 题题库 + 学习系统引擎
│   ├── learn-data-{law,basics}.js              # 知识点库（懒加载，按科目拆分）
│   └── exam-extra.js                           # 真题归档 + 370 张速记卡
├── image/    # 截图与配图
├── assets/   # 周年庆照片视频
├── posts/    # 从掘金拉回的文章 markdown 源（手写博客页不在这里）
├── tools/blog-sync/                            # 博客 ↔ 掘金 同步工具（本地跑，不入站点）
│   ├── sync.js / html2md.js / md2html.js       # CLI / HTML→MD / MD→博客页
│   ├── juejin.js                               # 掘金内容接口客户端
│   ├── taxonomy.json                           # 每篇的分类与标签映射
│   └── posts.json                              # 同步状态（id + 内容指纹，无凭证）
└── 证券从业考试/   # 原始备考 PDF 材料（题目/知识点提取来源）
```

## 本地开发

```bash
cd GYZApp
python3 -m http.server 8923
# 打开 http://localhost:8923/easin.html（或 quiz.html / knowledge.html）
```

## 部署

推送到 `main` 分支即自动发布到 GitHub Pages（等待约 1 分钟生效）。

## 历史

本仓库最初（2017）是一个二维码自动识别手机系统的下载跳转页教程（autodownload），该跳转逻辑现移至内部页保留；根入口已改为统一导向个人主页，其余站点为 2026 年陆续新增。

---

作者：[Easin](https://github.com/bayshier) · Built with ❤️ & AI
