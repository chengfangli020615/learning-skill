# 工作流调用记录

- **记录日期**：2026-12-16
- **工作流 / SKILL**：`yam-continuous-cropping` v1.0.0（`skills/yam-continuous-cropping/SKILL.md`）
- **运行环境**：Windows / PowerShell，Node.js v24（项目要求 Node.js ≥ 20），零第三方依赖
- **数据身份**：公开论文复现 + 本地试验设计与功效模拟 + 本地数据模板；**不含襄阳本地实测结果**。本地结论待 2027 年起采集的小区数据检验。

## 调用 1：公开证据复现、功效模拟与随机化布局

命令：

```bash
node skills/yam-continuous-cropping/scripts/analyze-literature.mjs
```

输入：`analysis/data/cropping_gradient.csv`、`fungal_genera.csv`、`trichoderma_trial.csv`、`context.json`。

实际输出：

```text
Yam literature workflow completed.
- Cropping rows: 4; fungal taxa: 14; Trichoderma treatments: 5
- Quality status: pass; simulations: 345,600
- Default scenario: CV 15%, max lift 30%; 80% power blocks -> Year1 7, Year2 D 4, M 5, D×M >8
```

生成文件：`analysis/outputs/analysis.json`、`quality_report.json`、`randomized_layouts.json`、`summary.md`，并同步写入 `docs/assets/data/`。

关键核对：

- 连作梯度 C0–C3 各 n = 3 复合样；C0→C3 pH 8.19→8.90，真菌 ASV 827→201（−75.7%），细菌特有 ASV −44.5%，Mortierella 19.9%→2.3%，Ilyonectria 0.5%→2.6%，病原相关属 C2 峰值 30.7%。
- 压力指数（探索性，0–100）：C0 2.7、C1 25.4、C2 91.0、C3 75.1；去掉“病原相关属负载”后 C3 98.6 反超 C2 88.0。
- 木霉试验（n = 4/处理，南京定向槽）：CK 100、T1 107.29、T2 126.37、T3 101.38、T4 131.77，仅 T4 显著；养分综合指数 T3 151.6 > T4 148.3，但 T3 产量指数仅 101.38；处理级相关 r = 0.39（n = 5，探索性）。
- 功效模拟：首年 144 个情景 + 次年 144 个情景，各 1200 次，共 345,600 次；默认情景（CV 15%、提升 30%、α = 0.05）下首年需 7 区组（4 区组功效 50.4%）；次年 D 主效应 4 区组（4 区组 88.5%）、M 主效应 5 区组、D×M 交互 > 8 区组（4 区组 9.0%）。
- 随机化布局：首年 seed 20261216，4 区组 × 3 处理 = 12 小区；次年 seed 20261217，4 区组 × 6 组合 = 24 小区；每个区组内处理完整且无重复。
- 假设标注：两篇论文可检索表格未明确 ± 为 SD 还是 SE，Hedges’ g 与参数 bootstrap 按 **SD 假设** 执行并在输出、摘要和页面中注明；NY/T 4796—2025 适用范围未列湖北；品种名按委托口径写‘酒精黄’，与公开报道‘九斤黄’的对应关系需种源档案核对。

## 调用 2：本地试验模板结构校验

命令：

```bash
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input analysis/templates --schema-only
```

实际输出：

```text
Trial template schema check: pass (4/4 files)
```

核对结果：`field_observations.csv`（17 列）、`soil_lab.csv`（17 列）、`microbiome_alpha.csv`（11 列）、`microbiome_taxa.csv`（12 列）表头齐全，无缺列或多列；模板仅含表头，不含伪造观测，报告写入 `analysis/outputs/trial_schema_report.json`。

## 调用 3：统计函数与本地试验分析器测试

命令：

```bash
node --test tests/stats.test.mjs
```

实际输出：**8/8 通过**，覆盖：

1. 描述统计精确性；
2. F / t 分布生存函数与临界值一致；
3. Hedges’ g 小样本校正与对称区间；
4. RCBD 单因素方差分析（处理效应与区组效应）；
5. 2×3 析因 Type III 嵌套检验；
6. 随机化区组与析因布局可复现且区组内平衡；
7. 本地试验分析器对合成平衡小区数据的 RCBD 结果；
8. 本地试验分析器对不平衡/不完整数据的阻断。

## 调用 4：网站渲染与交互验证（本地 Edge CDP）

命令（本地预览服务 + 可选浏览器冒烟测试，需要 Edge 与 Node.js ≥ 22）：

```bash
node scripts/serve.mjs 4173
node tests/browser-smoke.mjs
```

实际结果：**17/17 通过**，无未捕获异常、无 console error。覆盖：

- 6 个连作梯度小图、44 格热图（11 属 × 4 处理）、4 个留一敏感性小图、首年 12 个小区布局；
- QC 状态 `QC 通过`、默认功效 `7 个区组 / 50.4%`、土地演算默认 `1,067 吨`；
- 热图“原始占比 / 属内峰值归一”切换、路线图 tabs 切换、土地周转滑块计算、功效设计/水平/情景切换；
- 种子 777 首年布局、种子 888 次年布局与 Node `stats.mjs` 输出逐项一致；
- 桌面 1440 px 与移动 390 px 无横向溢出，移动导航可开合；
- 加载 `validation_report.json` 后显示质量门、测试与输出哈希状态。

## 调用 5：发布前项目验证

命令：

```bash
node skills/yam-continuous-cropping/scripts/validate-project.mjs
```

验证内容与结果：**6/6 质量门通过 · 测试 8/8 通过 · 输出哈希一致**。

| 质量门 | 结果 | 说明 |
| --- | --- | --- |
| G1 来源 | 通过 | SKILL 元数据与资源齐全；两篇论文 DOI、标准、README、调用记录与 Pages 工作流可追溯 |
| G2 结构 | 通过 | 分析包 QC pass；4/4 模板表头通过；11 属 × 4 处理矩阵完整；首年 12 小区、次年 24 小区区组平衡 |
| G3 数值 | 通过 | 重跑 `analyze-literature.mjs` 后 4 个输出 SHA-256 全部一致；压力指数、功效网格、默认情景读数与基线一致；仓库与站点 9 组共享产物逐字节一致 |
| G4 统计 | 通过 | 8/8 自动化测试通过；Hedges’ g 与 95% CI、6 项 bootstrap 与 SD 假设、345,600 次功效模拟种子与次数可查 |
| G5 解读 | 通过 | 无占位文本；页面与摘要均含“不含襄阳本地实测结果”、SD 假设、NY/T 4796 未列湖北、‘酒精黄’/‘九斤黄’核对说明 |
| G6 可访问性 | 通过 | 本地资源与页面锚点全部可解析；中文语义结构、ARIA、skip-link、focus-visible、tabs 键盘操作、移动端断点、减弱动效与打印样式齐全 |

报告文件：`analysis/outputs/validation_report.json`，同步副本 `docs/assets/data/validation_report.json`。

## 复现说明

- 全流程只依赖 Node.js 内置模块；`node skills/yam-continuous-cropping/scripts/validate-project.mjs --no-rerun` 可在不重跑分析的情况下做快速一致性检查。
- 本地真实数据就绪后，按 `README.md` 的“接入本地真实试验数据”一节执行 `analyze-trial.mjs --input <dir> --out analysis/outputs`，并在发布前更新数据身份与 `context.json`。
- GitHub Pages 发布由 `.github/workflows/pages.yml` 在推送到 `main` 后自动执行测试、校验并部署 `docs/`；部署前需在 GitHub 仓库 Settings → Pages 选择 GitHub Actions。
