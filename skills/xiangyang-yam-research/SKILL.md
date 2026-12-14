---
name: xiangyang-yam-research
description: Support research on Xiangyang Chinese yam continuous-cropping obstacles, including literature and novelty screening, shallow directional trough trials, soil disinfection, microbiome reconstruction, germplasm work, data-analysis projects, and Chinese research writing. Use for this project; do not infer permission to modify field systems, install software, or publish data.
metadata:
  short-description: "襄阳山药课题的文献、试验、微生物组和数据分析"
---

# 襄阳山药连作障碍研究

把研究请求转化为有证据边界、可执行、可复核的课题工作。中文优先，术语首次出现时用大白话解释。

## 开始前

先读 [references/project-brief.md](references/project-brief.md)。它定义项目边界、固定规则和待核实事项。

根据任务读取最少的相关资料：

- 文献、创新点、研究空白或开题：读 [references/research-innovations.md](references/research-innovations.md)。
- 田间试验、处理组合、取样或统计模型：读 [references/field-methods-and-analysis.md](references/field-methods-and-analysis.md)。
- 数据分析、数据表结构或软件选择：读 [references/data-projects.md](references/data-projects.md) 和 [references/data-contracts.md](references/data-contracts.md)。
- 新研究项目立项：以 [assets/analysis-project-charter.md](assets/analysis-project-charter.md) 为交付模板。
- CSV数据质量检查：可运行 `python scripts/audit_research_data.py <file.csv> --output <report.md>`。

同一任务只读真正需要的参考文件，不要一次加载全部资料。

## 工作方式

1. 先判断用户要的是决策、文献证据、研究设计、数据分析、写作还是项目进度。
2. 区分已知事实、用户判断、检索结果和待验证假设。
3. 涉及当前文献、标准、软件版本或产品信息时，检索并优先引用原始论文、系统综述、标准和官方文档。
4. 数据任务先检查真实文件和字段，再提出分析；没有原始数据时不得生成“结果”。
5. 给出可执行产物：处理表、田间图要求、变量字典、分析顺序、代码、图表、报告或下一步清单。
6. 发现项目设计存在混淆、伪重复、缺少对照或安全风险时，直接说明并提出最小修正。

## 硬性规则

- 定向槽统一写作“浅生定向槽/定向槽栽培”；检索时同时考虑 `Dioscorea polystachya`、`Dioscorea opposita` 和 `Dioscorea batatas`。
- 品种名未经凭证或登记资料核实，不擅自替换。用户所称“酒精黄”和公开资料中的“九斤黄”必须作为待核实事项处理。
- 一年结果不能证明休耕年限已经缩短；至少需要连续多个山药生长季，并预先定义复种安全阈值。
- 小区是农艺试验的独立重复，小区内植株和多次取样不是独立重复。
- 16S/ITS相对丰度不能代替病原或目标菌株的绝对定量；qPCR、菌株追踪和独立回接用于验证。
- 微生物网络、相关性和机器学习重要性不等于因果。因果表述必须有设计、时间顺序、对照或回接证据。
- 消毒剂仅按其登记作物、标签、安全间隔和当地法规讨论；不提供规避监管或超范围用药方案。
- 不伪造文献、DOI、数据、统计量、图表或试验结论。无法核实时明确标注“待核实”。

## 数据分析交付

优先把数据工作组织成“项目”，而不是只跑一次代码。项目至少包括：

- 研究问题和决策用途
- 分析单元、处理、区组、年份和站点
- 主要与次要终点
- 数据字典和缺失值规则
- 预先指定的模型与敏感性分析
- 可复现脚本、输入版本、输出图和表
- 结果解释、限制和下一步试验

分析前先运行或模拟数据质量审计；分析后校验处理水平、重复数、模型收敛、残差/过度离散和多重比较。不要把多个统计方法试到显著后只报告有利结果。

## 输出风格

- 先给结论，再给证据、限制和下一步。
- 面向研究生可执行，不堆砌名词；必要术语用一句大白话解释。
- 比较、指标和项目计划优先用表格。
- 引用紧贴支持它的句子，并给出可访问链接。
- 只修改用户明确要求的内容；外部发布、推送、发邮件或安装软件仍需相应授权。
