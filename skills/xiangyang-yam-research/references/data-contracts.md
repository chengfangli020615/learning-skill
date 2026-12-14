# 数据约定

## 基本表

推荐把长表拆开，不要把所有内容塞进一个Excel表。

### experiments.csv

- experiment_id
- site_id
- year
- season
- design
- objective
- protocol_version

### treatments.csv

- treatment_id
- disinfection
- organic_amendment
- microbial_product
- target_cfu
- trough_type
- substrate
- cover
- notes

### plots.csv

- plot_id
- experiment_id
- site_id
- block
- row
- column
- treatment_id
- area_m2
- harvest_area_m2

### plant_samples.csv

- plant_sample_id
- plot_id
- sample_date
- growth_stage
- plants_count
- disease_incidence
- disease_index
- tuber_yield_kg
- marketable_yield_kg
- malformed_rate

### soil_samples.csv

- soil_sample_id
- plot_id
- sample_date
- timepoint
- compartment
- depth_cm
- composite_cores
- storage_id

### lab_results.csv

- result_id
- soil_sample_id或plant_sample_id
- variable
- value
- unit
- method
- lab_batch
- below_detection

### microbiome_metadata.csv

- sample_id
- soil_sample_id
- extraction_batch
- library_batch
- sequencing_run
- primer_set
- negative_control

## 统一规则

- 每个小区、样本和处理有唯一ID。
- 时间用 `YYYY-MM-DD`。
- 数值和单位分开保存。
- 缺失值用空值或统一代码 `NA`，绝不能用0代替缺失。
- 处理编码保持稳定，不因年份或语言改变。
- 原始导出只读，清洗和删除必须有日志。
- 测序样本ID与土壤/小区ID可以追溯。
- 随机化表和分析脚本一起保存。
- 所有排除、异常值处理和变量变换应在分析前记录理由。

## 分析项目启动清单

- 研究问题是比较、预测、机制还是决策？
- 分析单元是什么？
- 处理水平数量是否正确？
- 每个处理有多少独立小区？
- 站点和年份如何进入模型？
- 主要终点是什么？
- 哪些缺失或异常值需要处理？
- 结果要支持什么决策或论文图表？
- 哪些分析是预先指定的，哪些只是探索？

## 最小数据审计

1. 查看行列数和字段类型。
2. 检查唯一ID是否重复。
3. 检查处理、区组、站点和年份的实际水平。
4. 检查每个处理在每站点/区组中的小区数。
5. 检查缺失率和不可能值。
6. 检查单位冲突和编码冲突。
7. 检查日期和生长阶段是否合理。
8. 保存审计报告后再建模。

