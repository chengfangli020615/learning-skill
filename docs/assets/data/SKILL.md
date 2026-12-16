---
name: yam-continuous-cropping
description: 复现山药连作障碍与微生态调控的公开证据，并设计、质控和分析 U 型槽、土壤消杀及菌肥田间试验。适用于襄阳山药连作障碍的文献数据再分析、试验功效评估、随机化区组布局和本地小区数据汇总；不用于替代本地农技部门的药剂登记与安全审查。
metadata:
  domain: agricultural-science
  language: zh-CN
  version: "1.0"
---

# 山药连作障碍试验与证据分析

## 目标

把“U 型槽试点 → 土壤消杀 + 微生态重建 → 多年连作与种质创新”转化为一条可审计的数据工作流。每次执行必须同时产出：可追溯的数据、明确的统计量、带不确定性的图表、质量检查报告，以及区分“文献证据”与“本地结论”的解读。

## 适用与不适用

- 适用：山药连作障碍文献证据再分析；首年槽型对比试验；次年消杀 × 菌肥析因试验；剂量梯度试验；本地田间记录质控与统计。
- 不适用：替代本地植保部门确定农药/熏蒸剂登记、剂量和安全间隔；用 PubMed/论文中的菌株结果直接给本地产品背书；把文献效应写成襄阳已实现的结果。

## 输入数据

### A. 文献证据模式（默认）

读取 `analysis/data/` 下四个文件：

- `cropping_gradient.csv`：处理、连作年限、样本量、pH/有机质/CEC 均值与离散度、真菌/细菌 ASV 数。
- `fungal_genera.csv`：长表，字段为 `treatment,taxon,guild,mean,sd`；`guild` 仅取 `pathogen_associated`、`potential_beneficial`、`context`。
- `trichoderma_trial.csv`：处理、菌株、重复数、商品薯产量指数、论文报告增幅、显著性、土壤理化指标、生长指标增幅。
- `context.json`：襄阳产业背景、试验规划、来源、局限与情景参数。

任何新文献数据必须先写入 `references/data-sources.md` 的来源与提取记录，再进入分析。

### B. 本地试验模式

使用 `analysis/templates/` 的模板：

- `field_observations.csv`：小区级必填 `plot_id,block,treatment,year,marketable_yield_kg_per_mu,commodity_rate_pct,malformation_rate_pct,root_knot_index`；推荐同时记录 `cultivar,cultivation_mode,disinfection,inoculant,inoculant_dose,total_yield_kg_per_mu,plant_height_cm,harvest_labor_h,notes`。
- `soil_lab.csv`：`sample_id,plot_id,block,treatment,date,compartment,ph,ec,om,an,ap,ak,urease,sucrase,cat,alp,quality_flag`。
- `microbiome_alpha.csv`：`sample_id,plot_id,block,treatment,date,compartment,marker,shannon,chao1,observed_asv,quality_flag`。
- `microbiome_taxa.csv`：`sample_id,plot_id,block,treatment,date,compartment,marker,kingdom,phylum,genus,rel_abundance,quality_flag`。

模板只含表头，不含伪造观测。正式数据不得填补不存在的实测值；缺失值保留为空并进入 QC 报告。

## 工作流

### 1. 锁定问题与数据来源

明确当前运行属于“公开证据复现”“试验设计功效评估”还是“本地真实数据分析”。记录数据来源、采样点、重复数、单位、试验设计、统计软件与许可。禁止把模拟值、示例值或文献值标为本地观测。

### 2. 数据导入与结构校验

- 检查表头、行数、处理与区组平衡、重复数、数值范围（pH 0–14、相对丰度 0–1、产量和比率非负）。
- 本地数据检查 `plot_id` 唯一、每处理每区组一个小区、区组内处理完整、关键字段缺失率。
- 所有异常写入 `quality_report.json`；阻塞级问题必须修复后重跑。

### 3. 统计与定量分析

文献模式执行：

1. 连作梯度相对变化、C1 峰值后回落、真菌/细菌 ASV 丰富度变化。
2. 生态相关属合计：`pathogen_associated` 与 `potential_beneficial` 仅作探索性分组，必须同时展示单个属曲线，不能把“属”直接等同于致病菌或生防菌。
3. 连作压力指数：pH 碱化、真菌丰富度损失、Mortierella 损失、病原相关属负载四项分别做 0–100 方向化极差标准化后等权平均；同时做留一指标敏感性分析。指数只用于同一数据集内相对比较。
4. 木霉试验：商品薯产量指数与报告增幅；土壤养分相对 CK 变化；按 n=4 与论文表格离散度计算 Hedges' g 及近似 95% CI（离散度按 SD 假设）；土壤养分综合指数 = OM、TN、AP、AK 相对 CK 百分比的平均，pH 不纳入。
5. 功效规划：用固定随机种子做 Monte Carlo 模拟。首年 3 处理 RCBD；次年 2×3 析因 RCBD（D 主效应、M 主效应、D×M 交互）。报告 80% 功效所需区组数，不把模拟当确证证据。
6. 用固定种子生成可复现随机区组布局。

本地试验模式执行：

1. 数据质控与 IQR 离群标记（只标记，不自动删除）。
2. 按 `plot_id` 汇总，计算处理均值、标准差、标准误与 95% CI。
3. RCBD 线性模型：处理效应 F 检验、区组效应、处理间经 Holm 校正的合并方差两两比较；报告偏 η² 或 ω² 与效应量，不只报 p 值。
4. 若含 `disinfection × inoculant` 因子，执行析因模型及主效应/交互项嵌套 F 检验。
5. 导出 `trial_analysis.json` 与 `trial_quality_report.json`；图表数据必须与 JSON 一致。

### 4. 解读护栏

- 先报告数据身份，再报告结论：文献证据、本地试验、模拟规划三种标签不可混用。
- 效应量、置信区间或离散度与 p 值一起报告；n=4 或 n=5 的处理级相关仅作探索。
- 不把山东、江苏的效应量和最适菌株/剂量直接移植到襄阳；只把其转化为待验证假设和功效参数。
- 引用 NY/T 4796—2025 时必须注明其适用范围为河北、山西、河南、山东等地沙质壤土，未列湖北。
- 品种名按项目口径写“酒精黄”，同时提示与公开报道中“九斤黄”的对应关系需由基地种源档案确认。
- 消杀方案必须由本地植保与安全负责人确认；本技能不输出具体农药/熏蒸剂剂量。

### 5. 可视化与输出

网页至少包含：数据身份标识、核心结论、连作梯度与真菌属热图、木霉田间响应、首年/次年/长期路线图、功效曲线、可复现区组布局、工作流调用记录、来源与局限。

默认命令（在仓库根目录，Node.js ≥ 20）：

```bash
node skills/yam-continuous-cropping/scripts/analyze-literature.mjs
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input analysis/templates --schema-only
node skills/yam-continuous-cropping/scripts/validate-project.mjs
```

本地数据就绪后：

```bash
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input path/to/trial-data --out analysis/outputs
```

## 质量门

- **G1 来源**：每个数值都能追溯到 CSV 行与文献/原始记录。
- **G2 结构**：必需字段齐全、无重复 ID、处理与区组平衡（或明确记录缺失）。
- **G3 数值**：核心派生指标可由脚本重现；相同种子下结果逐字节一致。
- **G4 统计**：同时报告效应量/描述统计与不确定性；功效模拟种子与次数可查。
- **G5 解读**：页面和摘要中不存在把文献值/模拟值写成襄阳实测值的表述。
- **G6 可访问性**：中文页面含语义结构、键盘可操作控件、足够对比度与移动端布局。

## 资源索引

- `references/data-sources.md`：数据来源、提取映射、单位与注意点。
- `references/trial-protocol.md`：首年、次年与长期种质试验方案和数据字典。
- `references/interpretation-guardrails.md`：报告与审稿式自查清单。
- `scripts/analyze-literature.mjs`：公开证据复现、功效模拟、随机化布局。
- `scripts/analyze-trial.mjs`：本地田间数据校验与 RCBD 分析。
- `scripts/lib/stats.mjs`：统计与模拟函数。
- `scripts/validate-project.mjs`：输出、来源、站点与质量门检查。
- `analysis/templates/`：本地试验数据模板。

