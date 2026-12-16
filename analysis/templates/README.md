# 本地试验数据模板

这些 CSV 只包含表头，**故意不包含任何示例观测值**。真实试验数据请按以下规则填写；首次填写前复制模板到独立数据目录，不要直接覆盖模板。

## 文件说明

- `field_observations.csv`：小区级农艺、产量、商品率、畸形率、病情指数与用工记录；必填列为 `plot_id,block,treatment,year,marketable_yield_kg_per_mu,commodity_rate_pct,malformation_rate_pct,root_knot_index`。
- `soil_lab.csv`：土壤理化与酶活；每个样品一行，`sample_id` 唯一；`quality_flag` 可填 `ok`、`rerun`、`suspect`。
- `microbiome_alpha.csv`：样本级 α 多样性，`marker` 填 `16S` 或 `ITS`。
- `microbiome_taxa.csv`：属级长表，每个样品×类群一行，`rel_abundance` 为 0–1。

## 命令

先做表头校验（空模板应通过）：

```bash
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input analysis/templates --schema-only
```

导入真实小区数据：

```bash
node skills/yam-continuous-cropping/scripts/analyze-trial.mjs --input path/to/trial-data --out analysis/outputs
```

分析脚本不会自动删除离群值，只做标记；处理×区组不平衡或关键字段缺失会阻止输出确证性结果。

