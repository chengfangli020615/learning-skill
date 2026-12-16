# 襄阳山药连作障碍 AI4S 项目与 Codex Skills

本仓库包含两部分内容：

- **Week 03 AI4S 项目**：面向襄阳山药连作障碍的数据分析与可视化工作流——自建 `yam-continuous-cropping` SKILL，调用它复现公开论文证据、评估试验功效、生成随机化布局与静态网站，并发布到 GitHub Pages。
- **既有研究技能与数据模板**：`xiangyang-yam-research` SKILL 与山药正式试验记录模板，见文末“既有技能与数据模板”。

面向襄阳山药连作障碍的真实科研数据分析与可视化项目。项目先把“公开证据复现 + 本地试验设计 + 本地数据接入”的流程沉淀为可复用自定义 SKILL，再调用该 SKILL 生成证据分析、Monte Carlo 功效评估、随机化区组布局、统计测试与静态网站，并通过 GitHub Actions 发布到 GitHub Pages。

> **数据身份**：本仓库当前**不含襄阳本地实测结果**。网站中的连作梯度与木霉试验数字来自已发表论文（山东菏泽、江苏南京），功效曲线与土地周转数字来自模拟规划；本地结论将由 2027 年起采集的小区数据检验。项目按委托口径使用品种名‘酒精黄’，公开报道多写作‘九斤黄’，正式材料需以种源档案核准名与别名。

## 科研问题与试验规划

| 阶段 | 设计 | 核心问题 | 关键终点 |
| --- | --- | --- | --- |
| 第一年 | 3 处理 × 4 区组 RCBD（可扩展至 6 区组）：垂直打孔（CK）、U 型槽 / 优型槽、斜槽 / 定向槽 | 浅生槽型在襄阳本地是否适配，能否缓解表层连作障碍并便于农户采纳 | 商品薯产量、商品率；畸形率、根结线虫病情指数、槽内高温、收获用工与成本作为 Go/No-Go 门槛 |
| 第二年起 | 2×3 析因 RCBD（4 区组 × 6 组合 = 24 小区）：消杀 D0/D1 × 菌肥 M0/M1/M2；另设 0、0.5×、1×、2× 剂量梯度 | 消杀后的土壤微生态如何重建，菌肥种类与剂量能否缩短休耕年限 | 商品薯产量与病害回弹；土壤理化、酶活、微生物 α 多样性与属水平组成 |
| 长期 | 连续多年连作障碍监测 + 种质创新 | 稳定产出、持续论文与项目成果；以‘酒精黄’为骨干改良品种 | 连作障碍回弹规律、微生态恢复轨迹、河南/山东种质配合力与杂交选育 |

消杀药剂、剂量与安全间隔必须由本地植保与安全负责人确认；本仓库不输出具体农药/熏蒸剂剂量。

## 核心复现与规划结论

- **连作不是单调下降**（Liu G et al., *Agronomy*, 2026, 16(1): 59）：C0→C3 真菌 ASV 由 827 降至 201（−75.7%）；细菌总 ASV 仅降 5.8%，但特有 ASV 降 44.5%。Mortierella 由 19.9% 降至 2.3%（−88.4%），Ilyonectria 由 0.5% 升至 2.6%。病原相关属合计在 C2 达 30.7% 峰值（C0 的 5.58 倍），C3 转为 Brunneochlamydosporium 占优。
- **连作压力指数是探索性综合指标**：C0 2.7、C1 25.4、C2 91.0、C3 75.1；留一敏感性分析中，一旦去掉“病原相关属负载”，C3（98.6）反超 C2（88.0）。更稳妥的结论是 C2–C3 同处高压平台，而非断言第 2 年一定比第 3 年更糟。
- **养分提升 ≠ 商品薯收益**（程欢欢等，《土壤》，2025，57(5): 1025–1033）：南京定向槽试验中仅复合菌 T4 商品薯产量指数 131.77（+31.77%）达到显著；土壤养分综合指数 T3 151.6 高于 T4 148.3，但 T3 产量指数仅 101.38。处理级相关 r = 0.39（n = 5，仅探索）。
- **功效规划**（Monte Carlo，固定种子，345,600 次模拟，不是观测结果）：默认 CV = 15%、提升 30%、α = 0.05、每情景 1200 次。首年 80% 功效需 7 个区组（4 区组仅 50.4%）；次年消杀主效应需 4 区组（4 区组功效 88.5%）、菌肥主效应需 5 区组、D×M 交互 > 8 区组（4 区组仅 9.0%）。因此次年 4–5 区组应把主效应作为确证目标、交互作为探索性假设。

## 自建 SKILL

SKILL 定义位于 `skills/yam-continuous-cropping/SKILL.md`，元数据在 `skills/yam-continuous-cropping/agents/openai.yaml`。

- **目标**：把 U 型槽试点 → 土壤消杀 + 微生态重建 → 多年连作与种质创新转化为可审计的数据工作流。
- **输入规范**：证据模式读取 `analysis/data/` 的 3 张 CSV 与 `context.json`；本地模式使用 `analysis/templates/` 的 4 张表头模板，禁止伪造或填补不存在的观测。
- **分析步骤**：数据导入与结构校验 → 描述统计、相对变化、探索性压力指数与留一敏感性、Hedges’ g（按 SD 假设）与 bootstrap、RCBD 线性模型、2×3 析因嵌套 F 检验、效应量与 Holm 校正两两比较、IQR 离群标记、Monte Carlo 功效与随机化布局。
- **解读护栏**：先报告数据身份，再报告结论；属级丰度不等于致病性；不把山东/江苏效应直接移植到襄阳；引用 NY/T 4796—2025 时注明适用范围不含湖北；品种名‘酒精黄’与公开报道‘九斤黄’需核对登记名。
- **质量门**：G1 来源、G2 结构、G3 数值、G4 统计、G5 解读、G6 可访问性，由 `validate-project.mjs` 逐项检查并写入 `validation_report.json`。
- **参考资源**：`references/data-sources.md`（来源与提取映射）、`references/trial-protocol.md`（试验方案与数据字典）、`references/interpretation-guardrails.md`（审稿式自查清单）。

## 工作流调用记录

完整调用记录见 [`workflow/invocation-log.md`](workflow/invocation-log.md)，网站内提供同内容下载 `assets/data/invocation-log.md`。记录包含实际命令、输出数值与检查结果：

- 调用 `analyze-literature.mjs`：复现 4 个连作处理、11 个展示属、5 个木霉处理；生成 144 + 144 个功效情景（共 345,600 次模拟）与首年/次年随机化布局。
- 调用 `analyze-trial.mjs --input analysis/templates --schema-only`：4/4 模板表头通过，空模板不产生伪造观测。
- 运行 `node --test tests/stats.test.mjs`：8/8 通过（分布函数、Hedges’ g、RCBD、2×3 析因、随机化布局、本地试验分析器与不平衡拦截）。
- 运行 `node skills/yam-continuous-cropping/scripts/validate-project.mjs`：重跑确定性、测试、链接、边界措辞与 6 道质量门检查；结果写入 `analysis/outputs/validation_report.json` 并同步到 `docs/assets/data/validation_report.json`。
- 本地浏览器冒烟测试 `tests/browser-smoke.mjs`（Edge CDP，可选）：17/17 通过，覆盖 6 联图、44 格热图、4 个敏感性小图、12 个布局小区、热图切换、路线图 tabs、土地周转演算、功效情景、种子 777/888 布局与 Node 统计函数一致性、移动端导航与无横向溢出。

## 仓库结构

```text
.
├─ .github/workflows/pages.yml
├─ analysis/
│  ├─ data/                  # 论文提取 CSV 与 context.json
│  ├─ outputs/               # 分析、QC、布局、模板检查与校验报告
│  └─ templates/             # 本地真实数据录入模板（仅表头）
├─ docs/                     # GitHub Pages 静态站点（发布目录）
│  ├─ index.html
│  └─ assets/{css,js,data}/
├─ skills/
│  ├─ yam-continuous-cropping/   # Week 03 AI4S 自建 SKILL
│  └─ xiangyang-yam-research/    # 既有山药课题研究助手 SKILL
├─ templates/xiangyang-yam-research/  # 既有正式试验记录模板（xlsx/csv/生成脚本）
├─ workflow/invocation-log.md
├─ tests/{stats.test.mjs,browser-smoke.mjs}
├─ README.md
└─ package.json
```

## 本地复现

环境要求：Node.js ≥ 20，零第三方依赖。以下命令在仓库根目录执行：

```bash
node skills/yam-continuous-cropping/scripts/analyze-literature.mjs
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input analysis/templates --schema-only
node --test tests/stats.test.mjs
node skills/yam-continuous-cropping/scripts/validate-project.mjs
```

本地预览静态网站（不要直接用 `file://` 打开，页面通过 `fetch` 读取 JSON）：

```bash
node scripts/serve.mjs 4173
# 浏览器打开 http://127.0.0.1:4173/
```

可选的本地浏览器交互冒烟测试（需要 Microsoft Edge 与 Node.js ≥ 22；先启动上面的本地服务）：

```powershell
$env:EDGE_PATH = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
$env:BASE_URL = "http://127.0.0.1:4173"
node tests/browser-smoke.mjs
```

## 接入本地真实试验数据

1. 将 `analysis/templates/` 复制到自己的数据目录（例如 `data/trial-2027/`），不要覆盖公开证据数据。
2. 按 `analysis/templates/README.md` 的数据字典填写 `field_observations.csv`（必填：`plot_id, block, treatment, year, marketable_yield_kg_per_mu, commodity_rate_pct, malformation_rate_pct, root_knot_index`），土壤与微生物表按需填写；缺失保留为空，不得补造。
3. 运行本地分析器：

```bash
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input path/to/trial-data --out analysis/outputs
```

4. 脚本会输出 `trial_analysis.json` 与 `trial_quality_report.json`：包含处理均值/标准差/95% CI、RCBD 处理与区组 F 检验、Holm 校正两两比较、偏 η²/ω²、2×3 析因嵌套检验及 IQR 离群标记（只标记不删除）。关键字段缺失、重复小区、处理×区组不平衡或超出合理范围时，质量状态为 fail 并以非零退出码阻断。
5. 在把本地结果写入网页或论文前，更新数据身份声明与 `context.json`，重新运行工作流与质量门；不要把本地数据与公开文献值混在同一张未标注来源的图中。

## 数据来源、假设与边界

- **Liu G, et al.** *Short-Term Continuous Cropping of Dioscorea polystachya Alters the Rhizosphere Soil Microbiome and Degrades Soil Fertility*. Agronomy, 2026, 16(1): 59. DOI: 10.3390/agronomy16010059（CC BY 4.0）。山东菏泽沙质土，C0–C3 各 n = 3 复合样，以空间序列替代时间追踪。
- **程欢欢, 等.** 促生木霉菌施用对山药生长及土壤微生物区系的影响. 土壤, 2025, 57(5): 1025–1033. DOI: 10.13758/j.cnki.tr.2025.05.009。江苏南京定向槽，每处理 n = 4 小区。
- **离散度假设**：两篇论文可检索表格未明确“±”是 SD 还是 SE；Hedges’ g、近似 95% CI 与参数 bootstrap 按 SD 假设执行，并在输出和页面中标注，仅用于效应量级参考。
- **NY/T 4796—2025**《山药连作障碍综合防控技术规程》（2025-12-09 发布，2026-05-01 实施）：适用于河北、山西、河南、山东等地沙质壤土，**未列湖北**；可作为技术参考，不能替代襄阳本地植保与合规审查。
- **产业背景**：襄阳市农业农村局《一根山药托起一座山药小镇》（2024-11-08）报道卧龙镇常年种植 2 万亩、带动 4800 户、年产 10 万吨、年销售 4.6 亿元，公开品种名为“九斤黄”。
- **不做的推断**：不把山东/江苏的效应量、最适菌株或剂量直接移植到襄阳；不把属级相对丰度直接等同于致病性；不把模拟功效当作确证证据；不把“缩短休耕”数学演算当作已实现的产量收益。

## GitHub Pages 部署

目标仓库：`chengfangli020615/learning-skill`；站点地址：`https://chengfangli020615.github.io/learning-skill/`。仓库根目录的 `.github/workflows/pages.yml` 会在推送 `main` 或手动触发时运行测试、校验并发布 `docs/`。

1. 将项目提交并推送到 `main` 分支；仓库原有的 `xiangyang-yam-research` 技能与山药数据模板保持不变。
2. 在仓库 **Settings → Pages → Build and deployment** 中将 Source 设为 **GitHub Actions**（或通过 API/工作流启用 Pages）。
3. 工作流安装 Node 20，运行 `node --test tests/stats.test.mjs` 与 `node skills/yam-continuous-cropping/scripts/validate-project.mjs`，任一失败即停止发布；校验通过后，`actions/upload-pages-artifact@v3` 上传 `docs/`，`actions/deploy-pages@v4` 完成部署。
4. 按课程要求，仓库需设为 **Public**；发布后的项目站点为 `https://chengfangli020615.github.io/learning-skill/`。
## 质量门

| 质量门 | 检查内容 | 主要实现 |
| --- | --- | --- |
| G1 来源 | SKILL 元数据与配套资源、参考文献映射、context 来源、README 与调用记录、Pages 工作流 | `validate-project.mjs` |
| G2 结构 | 证据表结构、11 属 × 4 处理矩阵、5 个木霉处理、4/4 本地模板表头、首年 12 小区与次年 24 小区平衡 | `analyze-literature.mjs`、`analyze-trial.mjs`、`validate-project.mjs` |
| G3 数值 | 固定种子重跑后输出逐字节一致；核心指数、功效网格、默认情景、相关系数与基线一致；仓库与站点产物同步 | `validate-project.mjs` |
| G4 统计 | 8 项统计/分析器测试；Hedges’ g 与 95% CI；6 项参数 bootstrap 与 SD 假设；功效模拟种子与 1200 次/情景 | `tests/stats.test.mjs`、`validate-project.mjs` |
| G5 解读 | 无占位文本；页面与摘要明确“不含襄阳本地实测结果”、SD 假设、NY/T 4796 范围、‘酒精黄’/‘九斤黄’核对 | `validate-project.mjs` |
| G6 可访问性 | 站点资源与站内链接可用；`lang`、`main/h1/nav`、ARIA、skip-link、focus-visible、tabs 键盘导航、移动端断点、减弱动效与打印样式 | `validate-project.mjs`、`tests/browser-smoke.mjs` |

## 引用与使用说明

引用公开数据时请同时引用原论文与标准；论文数据提取值以 `analysis/data/*.csv` 与 `references/data-sources.md` 为准。仓库代码用于科研规划与课程作业展示，不构成植保、农药登记或生产安全建议。

---

## 既有技能与数据模板：xiangyang-yam-research

### 当前包含

#### `xiangyang-yam-research`

襄阳山药连作障碍课题研究助手，覆盖：

- 文献检索、证据整理和创新点查新；
- 浅生定向槽田间试验设计；
- 土壤消毒与微生态重建；
- 山药种质资源和杂交选育；
- 田间、微生物组、多环境和经济数据分析；
- 中文开题、论文、汇报和进度报告。

技能目录：

```text
skills/xiangyang-yam-research/
├─ SKILL.md
├─ agents/
├─ references/
├─ assets/
└─ scripts/
```

主要数据分析内容见：

- `references/data-projects.md`
- `references/data-contracts.md`
- `assets/analysis-project-charter.md`
- `scripts/audit_research_data.py`

### 数据记录模板

正式田间、实验室和微生物分析数据模板位于：

```text
templates/xiangyang-yam-research/
├─ 山药正式试验数据记录模板.xlsx
├─ 山药正式试验变量字典.csv
└─ build_research_data_template.py
```

Excel 模板包含 17 个工作表和 246 个字段，覆盖试验信息、处理、随机化、播种、环境、病虫害、收获、土壤样本、实验室结果、微生物元数据、成本、数据变更和质量检查。

下载：

- [山药正式试验数据记录模板.xlsx](templates/xiangyang-yam-research/山药正式试验数据记录模板.xlsx)
- [山药正式试验变量字典.csv](templates/xiangyang-yam-research/山药正式试验变量字典.csv)
- [模板生成脚本](templates/xiangyang-yam-research/build_research_data_template.py)

### 安装

将技能文件夹复制到个人 Codex Skills 目录。

Windows PowerShell：

```powershell
$skillSource = ".\skills\xiangyang-yam-research"
$skillRoot = Join-Path $env:USERPROFILE ".codex\skills"
New-Item -ItemType Directory -Path $skillRoot -Force | Out-Null
Copy-Item -LiteralPath $skillSource -Destination $skillRoot -Recurse -Force
```

复制后，在 Codex 中按 `Ctrl+K`，选择 **Force Reload Skills**。

### 使用

显式调用：

```text
$xiangyang-yam-research 帮我设计第二年消毒、有机物料和菌剂联合试验的数据分析项目。
```

```text
$xiangyang-yam-research 检查这份田间CSV的数据质量，并列出建模前必须解决的问题。
```

```text
$xiangyang-yam-research 帮我查新，判断本地菌定殖时间窗这个研究点目前做到了什么程度。
```

### 数据说明

仓库只保存方法、模板和代码，不保存真实田间原始数据、账户凭据或其他敏感信息。

技能中的分析工具用于质量检查和可复现分析，不得替代试验设计审查、统计审核或导师确认。
