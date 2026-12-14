# Learning Skill

个人 Codex Skills 集合，用于把重复的研究和数据分析工作整理成可复用的操作手册。

## 当前包含

### `xiangyang-yam-research`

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

## 数据记录模板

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

## 安装

将技能文件夹复制到个人 Codex Skills 目录。

Windows PowerShell：

```powershell
$skillSource = ".\skills\xiangyang-yam-research"
$skillRoot = Join-Path $env:USERPROFILE ".codex\skills"
New-Item -ItemType Directory -Path $skillRoot -Force | Out-Null
Copy-Item -LiteralPath $skillSource -Destination $skillRoot -Recurse -Force
```

复制后，在 Codex 中按 `Ctrl+K`，选择 **Force Reload Skills**。

## 使用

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

## 数据说明

仓库只保存方法、模板和代码，不保存真实田间原始数据、账户凭据或其他敏感信息。

技能中的分析工具用于质量检查和可复现分析，不得替代试验设计审查、统计审核或导师确认。
