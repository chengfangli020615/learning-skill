from __future__ import annotations

import csv
from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation


ROOT = Path(__file__).resolve().parent
WORKBOOK_PATH = ROOT / "山药正式试验数据记录模板.xlsx"
DICTIONARY_CSV_PATH = ROOT / "山药正式试验变量字典.csv"


def f(
    name: str,
    cn: str,
    dtype: str = "文本",
    unit: str = "",
    required: str = "是",
    enum: str | None = None,
    definition: str = "",
    example: str = "",
    role: str = "",
) -> dict:
    return {
        "name": name,
        "cn": cn,
        "dtype": dtype,
        "unit": unit,
        "required": required,
        "enum": enum,
        "definition": definition,
        "example": example,
        "role": role,
    }


LISTS = {
    "yes_no_unknown": {
        "values": [("yes", "是"), ("no", "否"), ("unknown", "不清楚")],
        "description": "二分类结果；不清楚时不要猜。",
    },
    "season": {
        "values": [("spring", "春季"), ("autumn", "秋季"), ("other", "其他")],
        "description": "试验季节。",
    },
    "growth_stage": {
        "values": [
            ("preplanting", "播种前"),
            ("emergence", "出苗期"),
            ("seedling", "苗期"),
            ("vine_growth", "甩蔓期"),
            ("tuber_initiation", "块茎形成期"),
            ("tuber_expansion", "块茎膨大期"),
            ("maturity", "成熟期"),
            ("harvest", "收获期"),
            ("other", "其他"),
        ],
        "description": "统一生育时期，避免各人使用不同叫法。",
    },
    "trough_type": {
        "values": [
            ("conventional", "传统粉垄/深沟"),
            ("directional_trough", "浅生定向槽"),
            ("other", "其他"),
        ],
        "description": "种植模式。",
    },
    "substrate_type": {
        "values": [
            ("local_topsoil", "本地表土"),
            ("standardized_substrate", "标准化基质"),
            ("mixture", "混合基质"),
            ("none", "无"),
            ("other", "其他"),
        ],
        "description": "槽内或根域填充类型。",
    },
    "cover_type": {
        "values": [
            ("none", "无覆盖"),
            ("straw", "秸秆"),
            ("thermal_blanket", "保温毯"),
            ("fabric", "土工布/防草布"),
            ("film", "地膜"),
            ("other", "其他"),
        ],
        "description": "坡面或畦面覆盖类型。",
    },
    "disinfection_method": {
        "values": [
            ("none", "不消毒"),
            ("chemical_fumigation", "化学熏蒸"),
            ("anaerobic_soil_disinfestation", "厌氧土壤消毒"),
            ("solarization", "太阳能消毒"),
            ("steam", "蒸汽消毒"),
            ("biological", "生物消毒"),
            ("other", "其他"),
        ],
        "description": "只填写符合当地登记和安全要求的措施。",
    },
    "timepoint": {
        "values": [
            ("T0_pre_treatment", "处理前"),
            ("T1_post_disinfection", "消毒后、播种前"),
            ("T2_7_14d_post_inoculation", "补菌后7—14天"),
            ("T3_tuber_expansion", "块茎膨大期"),
            ("T4_harvest", "收获期"),
            ("other", "其他"),
        ],
        "description": "土壤和微生物时间序列统一编码。",
    },
    "compartment": {
        "values": [
            ("trough_root_zone", "槽内根域"),
            ("bulk_soil", "槽外背景土"),
            ("rhizosphere", "根际土"),
            ("root_surface", "根表"),
            ("tuber_tissue", "块茎组织"),
            ("other", "其他"),
        ],
        "description": "取样部位不能混在一起分析。",
    },
    "sample_type": {
        "values": [
            ("soil", "土壤"),
            ("plant", "植株"),
            ("tuber", "块茎"),
            ("other", "其他"),
        ],
        "description": "实验室结果对应的样本类型。",
    },
    "cost_category": {
        "values": [
            ("trough", "定向槽材料"),
            ("substrate", "基质"),
            ("cover", "覆盖物"),
            ("seed_tuber", "种薯"),
            ("fertilizer", "肥料"),
            ("irrigation", "灌溉"),
            ("pesticide", "农药"),
            ("labour", "人工"),
            ("machine", "机械"),
            ("lab_testing", "检测"),
            ("transport", "运输"),
            ("other", "其他"),
        ],
        "description": "成本分类保持稳定，便于部分预算分析。",
    },
    "result_status": {
        "values": [
            ("pass", "通过"),
            ("fail", "未通过"),
            ("review", "待复核"),
        ],
        "description": "质量检查状态。",
    },
    "change_status": {
        "values": [
            ("planned", "计划修改"),
            ("applied", "已修改"),
            ("reviewed", "已审核"),
            ("rejected", "未采用"),
        ],
        "description": "数据变更状态。",
    },
}


SCHEMAS = [
    (
        "02_试验信息",
        [
            f("experiment_id", "试验编号", required="是", definition="一个完整试验的唯一编号。", example="YAM2027-Y1", role="主键"),
            f("project_name", "项目名称", required="是", definition="课题或年度项目名称。", example="襄阳山药浅生定向槽适配试验"),
            f("objective", "主要目的", required="是", definition="一句话说明该试验要支持的决策。", example="比较三种根域模式的商品薯产量和收益"),
            f("site_id", "田块编号", required="是", definition="同一试验内保持唯一。", example="XY-S01", role="主键"),
            f("site_name", "田块名称", required="是", definition="便于识别的村庄、基地或农户名称。", example="卧龙镇A田"),
            f("latitude", "纬度", dtype="数值", unit="°", required="否", definition="WGS84或其他明确坐标系。", example="32.05"),
            f("longitude", "经度", dtype="数值", unit="°", required="否", definition="与纬度使用同一坐标系。", example="112.14"),
            f("elevation_m", "海拔", dtype="数值", unit="m", required="否", definition="田块海拔。", example="120"),
            f("year", "年份", dtype="整数", required="是", definition="种植年份。", example="2027"),
            f("season", "季节", required="是", enum="season", definition="使用统一代码。", example="spring"),
            f("design_type", "设计类型", required="是", definition="如随机完全区组、裂区或增广区组。", example="RCBD"),
            f("variety_name", "品种名称", required="是", definition="品种登记名或经核实的地方名。", example="九斤黄（待核实）"),
            f("variety_source", "品种来源", required="是", definition="种薯来源、农户、单位或资源库。", example="当地合作社"),
            f("continuous_yam_years", "此前连续种山药年数", dtype="整数", unit="年", required="条件必填", definition="无法确认时填写NA并在备注说明。", example="2"),
            f("previous_crop", "前茬作物", required="是", definition="上一季实际作物。", example="玉米"),
            f("soil_texture", "土壤质地", required="否", definition="砂土、砂壤、壤土、黏壤等。", example="砂壤土"),
            f("irrigation_type", "灌溉方式", required="否", definition="滴灌、喷灌、沟灌、雨养等。", example="滴灌"),
            f("drainage_condition", "排水条件", required="否", definition="良好、一般、易积水等。", example="良好"),
            f("protocol_version", "方案版本", required="是", definition="与分析对应的方案版本。", example="v1.0"),
            f("responsible_person", "负责人", required="是", definition="负责该田块试验和数据的人。", example="张三"),
            f("start_date", "开始日期", dtype="日期", required="是", definition="使用YYYY-MM-DD。", example="2027-03-01"),
            f("end_date", "结束日期", dtype="日期", required="否", definition="计划或实际结束日期。", example="2027-11-30"),
            f("notes", "备注", required="否", definition="记录不能放入结构化字段的特殊情况。", example="田块东侧略低"),
        ],
    ),
    (
        "03_处理设计",
        [
            f("treatment_id", "处理编号", required="是", definition="如T0、T1，不要随年份改名。", example="T1", role="主键"),
            f("treatment_name", "处理名称", required="是", definition="人类可读名称。", example="定向槽加本地表土"),
            f("factor_level", "析因水平", required="否", definition="如D0A1M1；不适用可空白。", example="D0A1M1"),
            f("description", "处理说明", required="是", definition="完整说明处理内容。", example="槽内填充本地表土"),
            f("trough_type", "种植模式", required="是", enum="trough_type", definition="传统或浅生定向槽。", example="directional_trough"),
            f("trough_width_cm", "槽宽", dtype="数值", unit="cm", required="条件必填", definition="传统处理可空白。", example="7"),
            f("trough_depth_cm", "槽深", dtype="数值", unit="cm", required="条件必填", definition="记录实际值。", example="10"),
            f("trough_length_cm", "槽长", dtype="数值", unit="cm", required="条件必填", definition="记录实际值。", example="600"),
            f("trough_slope_deg", "槽坡度", dtype="数值", unit="°", required="条件必填", definition="记录实际坡度。", example="18"),
            f("substrate_type", "填充类型", required="是", enum="substrate_type", definition="本地表土、标准基质或无。", example="local_topsoil"),
            f("substrate_recipe", "基质配方", required="条件必填", definition="按体积或质量记录所有成分。", example="表土100%"),
            f("cover_type", "覆盖类型", required="是", enum="cover_type", definition="无覆盖填none。", example="none"),
            f("disinfection_method", "消毒方式", required="是", enum="disinfection_method", definition="第一年无消毒填none。", example="none"),
            f("disinfection_product", "消毒产品", required="条件必填", definition="产品名称、登记号和剂型。", example="不适用"),
            f("disinfectant_dose", "消毒剂量", dtype="数值", unit="按产品登记", required="条件必填", definition="同时记录剂量单位。", example=""),
            f("disinfectant_unit", "消毒剂量单位", required="条件必填", definition="如g/m2或mL/m2。", example=""),
            f("organic_amendment_type", "有机物料", required="否", definition="秸秆、堆肥、商品有机肥等。", example="无"),
            f("organic_amendment_rate", "有机物料用量", dtype="数值", unit="按实际", required="条件必填", definition="必须同时记录单位。", example=""),
            f("organic_amendment_unit", "有机物料单位", required="条件必填", definition="如kg/m2、t/ha。", example=""),
            f("microbial_product", "菌剂产品", required="否", definition="产品名、菌种和登记信息。", example="无"),
            f("target_strain", "目标菌株", required="否", definition="已知时记录菌株编号。", example=""),
            f("product_batch", "产品批号", required="否", definition="用于追溯货架期和活菌质量。", example=""),
            f("viable_cfu_at_application", "施用日实测活菌数", dtype="数值", unit="CFU/g或CFU/mL", required="条件必填", definition="不能只写产品标称值。", example=""),
            f("cfu_unit", "活菌数单位", required="条件必填", definition="记录是CFU/g还是CFU/mL。", example=""),
            f("application_method", "施用方法", required="否", definition="灌根、拌土、滴灌等。", example=""),
            f("application_date", "施用日期", dtype="日期", required="条件必填", definition="YYYY-MM-DD。", example=""),
            f("notes", "备注", required="否", definition="安全间隔、特殊操作等。", example=""),
        ],
    ),
    (
        "04_小区与随机化",
        [
            f("plot_id", "小区编号", required="是", definition="全项目唯一，建议基地-区组-小区。", example="XY1-B01-P03", role="主键"),
            f("experiment_id", "试验编号", required="是", definition="对应02_试验信息。", example="YAM2027-Y1", role="外键"),
            f("site_id", "田块编号", required="是", definition="对应02_试验信息。", example="XY-S01", role="外键"),
            f("block_id", "区组编号", required="是", definition="同一田块内唯一。", example="B01"),
            f("row_position", "行位置", dtype="整数", required="是", definition="田间行坐标。", example="3"),
            f("column_position", "列位置", dtype="整数", required="是", definition="田间列坐标。", example="7"),
            f("treatment_id", "处理编号", required="是", definition="对应03_处理设计。", example="T1", role="外键"),
            f("plot_area_m2", "小区总面积", dtype="数值", unit="m2", required="是", definition="含边行或隔离带的总面积。", example="20"),
            f("harvest_area_m2", "净测产面积", dtype="数值", unit="m2", required="是", definition="只包括实际收获计产区域。", example="16"),
            f("trough_count", "槽数", dtype="整数", unit="条", required="条件必填", definition="传统处理可空白。", example="2"),
            f("planting_slots", "理论播种穴数", dtype="整数", unit="穴", required="是", definition="设计密度对应的穴数。", example="40"),
            f("latitude", "纬度", dtype="数值", unit="°", required="否", definition="小区中心点，坐标系与试验信息一致。", example=""),
            f("longitude", "经度", dtype="数值", unit="°", required="否", definition="小区中心点。", example=""),
            f("randomization_seed", "随机种子/抽签记录", required="是", definition="软件种子或纸质抽签记录编号。", example="draw-2027-01"),
            f("layout_version", "布局版本", required="是", definition="布局修改后必须升版。", example="v1.0"),
            f("layout_date", "布局日期", dtype="日期", required="是", definition="完成随机化的日期。", example="2027-03-10"),
            f("notes", "备注", required="否", definition="位置调整、边界树木等。", example=""),
        ],
    ),
    (
        "05_播种与出苗",
        [
            f("observation_id", "观察记录编号", required="是", definition="每次观察唯一编号。", example="OBS-Y1-S01-001", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应04_小区与随机化。", example="XY1-B01-P03", role="外键"),
            f("observation_date", "观察日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-04-01"),
            f("growth_stage", "生育时期", required="是", enum="growth_stage", definition="统一使用选项库。", example="emergence"),
            f("seed_tuber_count", "播种种薯数", dtype="整数", unit="个", required="是", definition="该小区实际播种数量。", example="40"),
            f("seed_tuber_total_mass_g", "种薯总质量", dtype="数值", unit="g", required="是", definition="实际称量。", example="6000"),
            f("seed_tuber_avg_mass_g", "平均种薯质量", dtype="数值", unit="g", required="否", definition="总质量/数量，可在分析阶段计算。", example="150"),
            f("planting_spacing_cm", "株距", dtype="数值", unit="cm", required="是", definition="实际株距。", example="20"),
            f("planting_depth_cm", "播种覆土深度", dtype="数值", unit="cm", required="是", definition="实际覆土厚度。", example="8"),
            f("emergence_start_date", "出苗起始日期", dtype="日期", required="条件必填", definition="首次发现出苗。", example="2027-04-12"),
            f("emergence_count", "累计出苗数", dtype="整数", unit="株", required="条件必填", definition="截至观察日。", example="36"),
            f("plant_stand_count", "当前存活株数", dtype="整数", unit="株", required="条件必填", definition="包括正常和弱苗。", example="35"),
            f("dead_plant_count", "累计死苗数", dtype="整数", unit="株", required="条件必填", definition="死亡或完全失去生产能力。", example="1"),
            f("missing_plant_count", "缺苗数", dtype="整数", unit="株", required="条件必填", definition="从未出苗的数量。", example="4"),
            f("percent_cover", "地面覆盖度", dtype="数值", unit="%", required="否", definition="目测0—100，固定同一人。", example="55"),
            f("vigor_score", "长势评分", dtype="整数", unit="1—5", required="否", definition="1极差、5极好；标准必须固定。", example="4"),
            f("lodging_score", "倒伏评分", dtype="整数", unit="0—3", required="否", definition="0无、3严重。", example="0"),
            f("waterlogging_score", "积水评分", dtype="整数", unit="0—3", required="否", definition="0无、3严重。", example="0"),
            f("observer", "观察人", required="是", definition="实际记录人员。", example="李四"),
            f("notes", "备注", required="否", definition="异常情况。", example=""),
        ],
    ),
    (
        "06_环境监测",
        [
            f("observation_id", "监测编号", required="是", definition="每次测量唯一编号。", example="ENV-S01-001", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应小区表。", example="XY1-B01-P03", role="外键"),
            f("observation_date", "日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-07-20"),
            f("observation_time", "时间", dtype="时间", required="是", definition="24小时制。", example="14:00"),
            f("days_after_planting", "播种后天数", dtype="整数", unit="天", required="否", definition="由播种日期计算或人工核对。", example="100"),
            f("air_temp_c", "气温", dtype="数值", unit="℃", required="否", definition="同一高度测量。", example="34.5"),
            f("soil_temp_5cm_c", "5厘米土温", dtype="数值", unit="℃", required="否", definition="在根域固定点测量。", example="36.0"),
            f("soil_temp_10cm_c", "10厘米土温", dtype="数值", unit="℃", required="否", definition="在根域固定点测量。", example="34.2"),
            f("soil_temp_15cm_c", "15厘米土温", dtype="数值", unit="℃", required="否", definition="在根域固定点测量。", example="32.8"),
            f("soil_moisture_pct", "土壤含水量", dtype="数值", unit="%", required="否", definition="必须注明体积或质量含水量。", example="22.5"),
            f("ec_us_cm", "电导率", dtype="数值", unit="μS/cm", required="否", definition="记录浸提比例。", example="180"),
            f("rainfall_mm", "降雨量", dtype="数值", unit="mm", required="否", definition="来自固定气象源。", example="0"),
            f("waterlogging_hours", "积水持续时长", dtype="数值", unit="小时", required="否", definition="雨后逐区记录。", example="0"),
            f("irrigation_event", "是否灌溉", required="否", enum="yes_no_unknown", definition="本条记录前是否发生灌溉。", example="no"),
            f("measurement_method", "测量方法", required="是", definition="仪器型号或人工方法。", example="手持土壤温湿度计"),
            f("observer", "测量人", required="是", definition="实际测量人员。", example="张三"),
            f("notes", "备注", required="否", definition="仪器异常、强风等。", example=""),
        ],
    ),
    (
        "07_病害与虫害巡田",
        [
            f("observation_id", "巡查编号", required="是", definition="每次巡查唯一编号。", example="PEST-S01-001", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应小区表。", example="XY1-B01-P03", role="外键"),
            f("observation_date", "巡查日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-07-25"),
            f("growth_stage", "生育时期", required="是", enum="growth_stage", definition="统一使用选项库。", example="tuber_expansion"),
            f("target_issue", "目标问题", required="是", definition="病害、线虫或虫害的标准名称；未知写待鉴定。", example="Fusarium wilt"),
            f("assessed_plant_count", "调查株数", dtype="整数", unit="株", required="是", definition="实际检查的总株数。", example="40"),
            f("affected_plant_count", "发病株数", dtype="整数", unit="株", required="是", definition="有目标症状的株数。", example="5"),
            f("severity_sum", "病情级别总和", dtype="数值", required="是", definition="各发病株严重度级别之和。", example="9"),
            f("severity_scale_max", "最高病情级别", dtype="整数", required="是", definition="分级标准最高级。", example="5"),
            f("disease_index_pct", "病情指数", dtype="数值", unit="%", required="否", definition="公式：级别总和/(调查株数×最高级别)×100。", example="4.5"),
            f("root_gall_count", "根结数量", dtype="整数", unit="个/株或小区", required="否", definition="必须注明单位。", example=""),
            f("root_lesion_score", "根部病斑评分", dtype="数值", required="否", definition="使用固定分级标准。", example=""),
            f("pest_count", "害虫数量", dtype="整数", required="否", definition="注明单位。", example=""),
            f("photo_id", "照片编号", required="否", definition="与照片文件名一致。", example="IMG-20270725-01"),
            f("observer", "巡查人", required="是", definition="实际记录人员。", example="李四"),
            f("notes", "备注", required="否", definition="天气、施药等影响。", example=""),
        ],
    ),
    (
        "08_收获汇总",
        [
            f("harvest_id", "收获记录编号", required="是", definition="每小区每次收获唯一编号。", example="HAR-S01-001", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应小区表。", example="XY1-B01-P03", role="外键"),
            f("harvest_date", "收获日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-11-05"),
            f("harvest_method", "收获方式", required="是", definition="人工、机械或人机结合。", example="人工"),
            f("harvest_start_time", "开始时间", dtype="时间", required="否", definition="24小时制。", example="08:10"),
            f("harvest_end_time", "结束时间", dtype="时间", required="否", definition="24小时制。", example="09:40"),
            f("worker_count", "参与人数", dtype="整数", unit="人", required="是", definition="用于计算人工效率。", example="2"),
            f("harvest_minutes", "总用时", dtype="数值", unit="分钟", required="是", definition="全小区实际用时。", example="90"),
            f("total_tuber_count", "总块茎数", dtype="整数", unit="根", required="是", definition="净测产区内全部可收获块茎。", example="40"),
            f("total_yield_kg", "总鲜薯产量", dtype="数值", unit="kg", required="是", definition="商品薯和等外薯总质量。", example="42.5"),
            f("marketable_count", "商品薯数", dtype="整数", unit="根", required="是", definition="按预先定义的商品标准。", example="34"),
            f("marketable_yield_kg", "商品薯产量", dtype="数值", unit="kg", required="是", definition="商品薯总质量。", example="38.2"),
            f("cull_count", "等外薯数", dtype="整数", unit="根", required="是", definition="不符合商品标准但可收获。", example="6"),
            f("cull_yield_kg", "等外薯产量", dtype="数值", unit="kg", required="是", definition="等外薯总质量。", example="4.3"),
            f("malformed_count", "畸形薯数", dtype="整数", unit="根", required="是", definition="按统一形态标准。", example="2"),
            f("branched_count", "分叉薯数", dtype="整数", unit="根", required="是", definition="出现分叉的块茎数。", example="1"),
            f("broken_count", "断裂薯数", dtype="整数", unit="根", required="是", definition="收获或搬运造成断裂。", example="3"),
            f("tuber_measured_count", "测量块茎数", dtype="整数", unit="根", required="是", definition="代表样本数量。", example="10"),
            f("mean_tuber_length_cm", "平均薯长", dtype="数值", unit="cm", required="是", definition="代表块茎长度均值。", example="68.3"),
            f("mean_tuber_diameter_mm", "平均薯径", dtype="数值", unit="mm", required="是", definition="固定测量位置。", example="56.2"),
            f("mean_tuber_mass_g", "平均单薯质量", dtype="数值", unit="g", required="否", definition="可从总量和数量计算。", example="1062.5"),
            f("quality_sample_id", "品质样本编号", required="否", definition="对应实验室结果。", example="Q-S01-001"),
            f("observer", "记录人", required="是", definition="实际记录人员。", example="张三"),
            f("notes", "备注", required="否", definition="天气、断薯、异常等。", example=""),
        ],
    ),
    (
        "09_块茎个体测量",
        [
            f("measurement_id", "测量编号", required="是", definition="每个块茎一条记录。", example="TUB-S01-001", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应小区表。", example="XY1-B01-P03", role="外键"),
            f("harvest_id", "收获编号", required="是", definition="对应收获汇总。", example="HAR-S01-001", role="外键"),
            f("tuber_id", "块茎序号", required="是", definition="小区内样本序号。", example="T01"),
            f("tuber_length_cm", "薯长", dtype="数值", unit="cm", required="是", definition="自然伸展长度。", example="70.1"),
            f("tuber_diameter_mm", "薯径", dtype="数值", unit="mm", required="是", definition="固定部位测量。", example="55.6"),
            f("tuber_fresh_mass_g", "单薯鲜质量", dtype="数值", unit="g", required="是", definition="清理泥土后称量。", example="1050"),
            f("shape_code", "薯形代码", required="是", definition="按项目统一薯形分级。", example="straight"),
            f("malformed", "是否畸形", required="是", enum="yes_no_unknown", definition="统一形态标准。", example="no"),
            f("branched", "是否分叉", required="是", enum="yes_no_unknown", definition="出现明显分叉。", example="no"),
            f("broken", "是否断裂", required="是", enum="yes_no_unknown", definition="收获后是否断裂。", example="no"),
            f("skin_defect", "表皮缺陷", required="否", definition="分级或描述。", example="none"),
            f("notes", "备注", required="否", definition="照片编号等。", example=""),
        ],
    ),
    (
        "10_土壤样本",
        [
            f("soil_sample_id", "土壤样本编号", required="是", definition="全项目唯一。", example="XY1-B01-P03-S-T0", role="主键"),
            f("plot_id", "小区编号", required="是", definition="对应小区表。", example="XY1-B01-P03", role="外键"),
            f("sample_date", "采样日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-03-05"),
            f("sample_time", "采样时间", dtype="时间", required="否", definition="24小时制。", example="09:30"),
            f("timepoint", "采样时点", required="是", enum="timepoint", definition="统一使用T0—T4。", example="T0_pre_treatment"),
            f("compartment", "取样部位", required="是", enum="compartment", definition="槽内根域与背景土不能混合。", example="trough_root_zone"),
            f("depth_from_cm", "起始深度", dtype="数值", unit="cm", required="是", definition="取样层上界。", example="0"),
            f("depth_to_cm", "终止深度", dtype="数值", unit="cm", required="是", definition="取样层下界。", example="20"),
            f("composite_cores", "混合点数", dtype="整数", unit="点", required="是", definition="本样本混合的独立土芯数。", example="5"),
            f("sampling_tool", "采样工具", required="是", definition="土钻、铲等；工具需记录清洁方式。", example="土钻"),
            f("fresh_mass_g", "鲜土质量", dtype="数值", unit="g", required="否", definition="混合后分装质量。", example="500"),
            f("storage_type", "保存方式", required="是", definition="4℃、-20℃、-80℃、风干等。", example="-80℃"),
            f("storage_location", "保存位置", required="是", definition="冰箱、柜号和盒号。", example="M1-01"),
            f("chemistry_archive", "是否有化学分析副样", required="是", enum="yes_no_unknown", definition="用于后续复核。", example="yes"),
            f("dna_archive", "是否有DNA副样", required="是", enum="yes_no_unknown", definition="无低温条件时不能假装有。", example="yes"),
            f("collector", "采样人", required="是", definition="实际采样人员。", example="张三"),
            f("notes", "备注", required="否", definition="降雨、施肥、异常等。", example=""),
        ],
    ),
    (
        "11_实验室结果",
        [
            f("assay_id", "检测记录编号", required="是", definition="每个指标每个重复一条记录。", example="ASSAY-0001", role="主键"),
            f("sample_id", "样本编号", required="是", definition="对应土壤、植株或块茎样本。", example="XY1-B01-P03-S-T0", role="外键"),
            f("sample_type", "样本类型", required="是", enum="sample_type", definition="土壤、植株或块茎。", example="soil"),
            f("variable", "检测指标", required="是", definition="统一英文缩写并在方案中定义。", example="soil_pH"),
            f("value", "检测值", dtype="数值", required="条件必填", definition="低于检出限时留空并填below_detection。", example="7.2"),
            f("unit", "单位", required="是", definition="与检测方法一致。", example="unitless"),
            f("method", "检测方法", required="是", definition="标准号或仪器方法。", example="NY/T 1121.2"),
            f("lab_name", "实验室", required="是", definition="具体检测机构。", example="校分析中心"),
            f("batch_id", "检测批次", required="是", definition="用于批次效应分析。", example="PH-20270601"),
            f("replicate_id", "技术重复编号", required="否", definition="同一生物样本的重复测量。", example="R1"),
            f("detection_limit", "检出限", dtype="数值", required="否", definition="与value同单位。", example="0.01"),
            f("below_detection", "是否低于检出限", required="是", enum="yes_no_unknown", definition="不能将未检出直接当作0。", example="no"),
            f("qc_pass", "质控是否通过", required="是", enum="yes_no_unknown", definition="按实验室规则。", example="yes"),
            f("analysis_date", "检测日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-06-03"),
            f("operator", "检测人", required="是", definition="实际检测人员。", example="王五"),
            f("notes", "备注", required="否", definition="异常、重复原因等。", example=""),
        ],
    ),
    (
        "12_微生物元数据",
        [
            f("library_id", "文库记录编号", required="是", definition="每个测序文库唯一编号。", example="LIB-0001", role="主键"),
            f("sample_id", "原始样本编号", required="是", definition="对应土壤样本或植株样本。", example="XY1-B01-P03-S-T0", role="外键"),
            f("soil_sample_id", "土壤样本编号", required="条件必填", definition="土壤来源时必填。", example="XY1-B01-P03-S-T0"),
            f("extraction_batch", "DNA提取批次", required="是", definition="同批提取样本共同编号。", example="EXT-20270601"),
            f("dna_concentration_ng_ul", "DNA浓度", dtype="数值", unit="ng/μL", required="否", definition="实测值。", example="18.2"),
            f("dna_quality_260_280", "DNA 260/280", dtype="数值", required="否", definition="纯度指标。", example="1.82"),
            f("pcr_batch", "PCR批次", required="是", definition="引物和PCR条件一致的一批样本。", example="PCR-20270602"),
            f("primer_set", "引物组合", required="是", definition="记录引物名称和序列版本。", example="338F/806R"),
            f("region", "扩增区域", required="是", definition="如16S V3-V4、ITS1。", example="16S V3-V4"),
            f("library_batch", "建库批次", required="是", definition="建库试剂和板号。", example="PLATE-01"),
            f("sequencing_run", "测序批次", required="是", definition="同一次上机运行。", example="RUN-20270610"),
            f("platform", "测序平台", required="是", definition="仪器型号。", example="Illumina MiSeq"),
            f("negative_control", "是否阴性对照", required="是", enum="yes_no_unknown", definition="提取、PCR和建库空白都要标注。", example="no"),
            f("read_count", "原始reads数", dtype="整数", unit="reads", required="否", definition="未过滤总数。", example="50000"),
            f("file_prefix", "原始文件前缀", required="否", definition="用于查找到原始测序文件。", example="XY1B01P03S0"),
            f("qc_pass", "是否通过质控", required="是", enum="yes_no_unknown", definition="按测序项目规则。", example="yes"),
            f("notes", "备注", required="否", definition="异常样本等。", example=""),
        ],
    ),
    (
        "13_成本与用工",
        [
            f("cost_id", "成本记录编号", required="是", definition="每次支出或用工唯一编号。", example="COST-0001", role="主键"),
            f("experiment_id", "试验编号", required="是", definition="对应试验信息。", example="YAM2027-Y1", role="外键"),
            f("plot_id", "小区编号", required="条件必填", definition="可分摊到小区时填写；共享支出可空白。", example="XY1-B01-P03"),
            f("treatment_id", "处理编号", required="条件必填", definition="可归到处理时填写。", example="T1"),
            f("date", "发生日期", dtype="日期", required="是", definition="采购、用工或作业日期。", example="2027-03-12"),
            f("cost_category", "成本类别", required="是", enum="cost_category", definition="统一使用选项库。", example="trough"),
            f("item", "项目", required="是", definition="具体材料或工作内容。", example="U型塑料槽"),
            f("quantity", "数量", dtype="数值", required="是", definition="与unit配套。", example="40"),
            f("unit", "单位", required="是", definition="米、个、小时、人日等。", example="条"),
            f("unit_price_cny", "单价", dtype="数值", unit="元", required="是", definition="不能见单价时记录总价并在notes说明。", example="12"),
            f("total_cost_cny", "总成本", dtype="数值", unit="元", required="是", definition="数量×单价或实际发票金额。", example="480"),
            f("labour_hours", "人工小时", dtype="数值", unit="小时", required="否", definition="用于计算人工效率。", example=""),
            f("machine_hours", "机械小时", dtype="数值", unit="小时", required="否", definition="用于机械成本。", example=""),
            f("amortization_years", "摊销年数", dtype="数值", unit="年", required="条件必填", definition="槽等耐用品必填。", example="5"),
            f("included_in_economic_analysis", "纳入经济分析", required="是", enum="yes_no_unknown", definition="明确哪些成本纳入主分析。", example="yes"),
            f("receipt_id", "票据编号", required="否", definition="用于审计，不直接放敏感凭证照片。", example="R-20270312"),
            f("notes", "备注", required="否", definition="价格来源、共享分摊等。", example=""),
        ],
    ),
    (
        "14_数据变更日志",
        [
            f("change_id", "变更编号", required="是", definition="每次修改唯一编号。", example="CHG-0001", role="主键"),
            f("dataset_sheet", "数据表", required="是", definition="被修改的工作表名。", example="05_播种与出苗"),
            f("record_id", "记录编号", required="是", definition="被修改记录的主键。", example="OBS-Y1-S01-001"),
            f("field_name", "字段", required="是", definition="被修改字段的英文名。", example="plant_stand_count"),
            f("old_value", "原值", required="条件必填", definition="新增记录可写NEW。", example="34"),
            f("new_value", "新值", required="是", definition="修改后值。", example="35"),
            f("change_date", "修改日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-05-01"),
            f("reason", "修改原因", required="是", definition="说明错录、复核或补充。", example="复核照片后更正"),
            f("evidence_file", "证据文件", required="否", definition="照片、原始记录扫描件或备注。", example="IMG-20270430-02"),
            f("changed_by", "修改人", required="是", definition="实际操作者。", example="张三"),
            f("approved_by", "审核人", required="否", definition="重要修改需审核。", example="导师"),
            f("status", "状态", required="是", enum="change_status", definition="计划、已改、已审或拒绝。", example="reviewed"),
        ],
    ),
    (
        "15_质量检查",
        [
            f("check_id", "检查编号", required="是", definition="每个检查项唯一编号。", example="QC-01", role="主键"),
            f("check_item", "检查项目", required="是", definition="要检查的数据或流程。", example="小区ID唯一"),
            f("expected_rule", "预期规则", required="是", definition="可执行的判定标准。", example="plot_id不得重复"),
            f("actual_result", "实际结果", required="否", definition="检查后的数量或描述。", example="重复0个"),
            f("result_status", "检查状态", required="是", enum="result_status", definition="通过、未通过或待复核。", example="pass"),
            f("issue_description", "问题描述", required="否", definition="未通过时填写。", example=""),
            f("action_taken", "处理措施", required="否", definition="纠正或核查过程。", example=""),
            f("responsible_person", "负责人", required="是", definition="负责检查或整改的人。", example="张三"),
            f("check_date", "检查日期", dtype="日期", required="是", definition="YYYY-MM-DD。", example="2027-05-02"),
            f("notes", "备注", required="否", definition="补充信息。", example=""),
        ],
    ),
]


QC_ROWS = [
    ("QC-01", "小区ID唯一", "plot_id不得重复"),
    ("QC-02", "样本ID唯一", "各样本表主键不得重复"),
    ("QC-03", "处理编码一致", "plot/plant/environment/cost中的treatment_id必须对应处理表"),
    ("QC-04", "区组与处理完整", "每个站点、区组、处理只应有一个独立小区"),
    ("QC-05", "日期格式", "所有日期使用YYYY-MM-DD"),
    ("QC-06", "缺失值规则", "未测为空或NA，不得用0代替"),
    ("QC-07", "单位一致", "同一变量不得混用g/kg和%、mL和L等"),
    ("QC-08", "收获总量关系", "总产量应约等于商品薯加等外薯产量"),
    ("QC-09", "样本链路完整", "微生物元数据能追溯到土壤样本和小区"),
    ("QC-10", "检测低于检出限", "不得把未检出直接记为0"),
    ("QC-11", "数据变更留痕", "修改原始记录必须写变更日志"),
    ("QC-12", "分析前冻结版本", "主要结果对应唯一的分析数据版本"),
]


HEADER_FILL = PatternFill("solid", fgColor="1F4E78")
HEADER_FONT = Font(color="FFFFFF", bold=True, name="微软雅黑", size=10)
BODY_FONT = Font(name="微软雅黑", size=10)
TITLE_FONT = Font(name="微软雅黑", size=18, bold=True, color="1F4E78")
SECTION_FONT = Font(name="微软雅黑", size=12, bold=True, color="1F4E78")
THIN_BORDER = Border(
    left=Side(style="thin", color="D9E2F3"),
    right=Side(style="thin", color="D9E2F3"),
    top=Side(style="thin", color="D9E2F3"),
    bottom=Side(style="thin", color="D9E2F3"),
)


def style_header(ws, columns: int, color: str = "1F4E78") -> None:
    fill = PatternFill("solid", fgColor=color)
    for cell in ws[1][:columns]:
        cell.fill = fill
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[1].height = 32
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(columns)}1"
    ws.sheet_view.zoomScale = 90


def add_field_validation(ws, fields: list[dict]) -> None:
    for index, field in enumerate(fields, start=1):
        enum_name = field["enum"]
        if not enum_name:
            continue
        values = [code for code, _ in LISTS[enum_name]["values"]]
        formula = '"' + ",".join(values) + '"'
        validation = DataValidation(type="list", formula1=formula, allow_blank=True)
        validation.promptTitle = field["cn"]
        validation.prompt = "请从下拉选项选择；未测请留空或按项目规则填写NA。"
        validation.error = "该字段使用了受控选项，请从下拉列表选择。"
        validation.errorTitle = "选项不符合规范"
        validation.showErrorMessage = True
        validation.showInputMessage = True
        column = get_column_letter(index)
        ws.add_data_validation(validation)
        validation.add(f"{column}2:{column}1001")


def build_data_sheet(wb: Workbook, name: str, fields: list[dict], tab_color: str) -> None:
    ws = wb.create_sheet(name)
    ws.sheet_properties.tabColor = tab_color
    ws.append([field["name"] for field in fields])

    for index, field in enumerate(fields, start=1):
        cell = ws.cell(row=1, column=index)
        required = field["required"]
        unit = field["unit"]
        definition = field["definition"]
        example = field["example"]
        text = (
            f"{field['cn']}\\n"
            f"类型：{field['dtype']}；必填：{required}"
            + (f"；单位：{unit}" if unit else "")
            + f"\\n定义：{definition}"
            + (f"\\n示例：{example}" if example else "")
        )
        cell.comment = Comment(text, "数据模板")
        column = get_column_letter(index)
        width = min(max(len(field["name"]) + 4, 14), 30)
        ws.column_dimensions[column].width = width
        if field["dtype"] == "日期":
            for row in range(2, 1002):
                ws.cell(row=row, column=index).number_format = "yyyy-mm-dd"
        elif field["dtype"] == "时间":
            for row in range(2, 1002):
                ws.cell(row=row, column=index).number_format = "hh:mm"
        elif field["dtype"] in {"数值", "整数"}:
            for row in range(2, 1002):
                ws.cell(row=row, column=index).number_format = "0.####"

    style_header(ws, len(fields))
    add_field_validation(ws, fields)
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.print_title_rows = "1:1"
    for row in ws.iter_rows(min_row=2, max_row=1001, max_col=len(fields)):
        for cell in row:
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=False)


def build_instructions(wb: Workbook) -> None:
    ws = wb.create_sheet("00_使用说明", 0)
    ws.sheet_properties.tabColor = "70AD47"
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 4
    ws.column_dimensions["B"].width = 26
    ws.column_dimensions["C"].width = 88

    rows = [
        ("title", "襄阳山药课题正式试验数据记录模板"),
        ("blank", ""),
        ("section", "这是什么"),
        ("pair", ("用途", "记录正式田间试验的原始数据，保证后期统计和论文复现。")),
        ("pair", ("原则", "一张表只做一类事情；每次观察新增一行，不把日期做成很多列。")),
        ("pair", ("必须先读", "01_变量字典、02_试验信息、03_处理设计、04_小区与随机化。")),
        ("blank", ""),
        ("section", "填写顺序"),
        ("step", ("1", "先建试验信息，确定experiment_id和site_id。")),
        ("step", ("2", "填写处理表和小区随机化表，确定plot_id。")),
        ("step", ("3", "田间记录使用05—07表，每次观察新增一行。")),
        ("step", ("4", "收获使用08—09表，先记汇总，再测个体薯。")),
        ("step", ("5", "土壤、实验室和测序使用10—12表，靠sample_id追溯。")),
        ("step", ("6", "成本和修订分别使用13—14表，不能直接覆盖原记录。")),
        ("blank", ""),
        ("section", "ID规则"),
        ("pair", ("试验", "YAM2027-Y1")),
        ("pair", ("田块", "XY-S01；XY为襄阳，S01为田块序号。")),
        ("pair", ("小区", "XY1-B01-P03；田块-区组-小区位置。")),
        ("pair", ("土壤样本", "XY1-B01-P03-S-T0；S代表soil，T0代表采样时点。")),
        ("pair", ("关键原则", "ID一旦发给田间人员就不得因处理变化而重写。")),
        ("blank", ""),
        ("section", "缺失值和原始数据规则"),
        ("pair", ("未测/漏测", "留空或统一填写NA；绝不能用0代替。")),
        ("pair", ("低于检出限", "保留空缺，在below_detection填yes，并记录检出限。")),
        ("pair", ("原始数据", "原始表只读；清洗表另存，所有改值写14_数据变更日志。")),
        ("pair", ("单位", "数值和单位分开；同一变量不得混用。")),
        ("pair", ("日期", "所有日期使用YYYY-MM-DD。")),
        ("blank", ""),
        ("section", "Excel填写注意"),
        ("pair", ("不要合并单元格", "合并单元格会破坏筛选、导入和统计。")),
        ("pair", ("不要插入小计行", "小计和均值在分析时计算，不写入原始长表。")),
        ("pair", ("不要把多株写成一行", "个体测量需要逐株一行。")),
        ("pair", ("不要把一个处理拆成多列", "处理放treatment_id一列，便于分析。")),
        ("pair", ("不要用颜色代替数据", "颜色只能辅助，状态必须在字段中记录。")),
        ("blank", ""),
        ("section", "正式分析前"),
        ("pair", ("导出", "将每张工作表另存为UTF-8 CSV，文件名与工作表一致。")),
        ("pair", ("审计", "先运行数据质量检查脚本，检查唯一ID、处理重复、缺失和单位。")),
        ("pair", ("冻结", "确定分析版本后不再修改原始表，之后更正写入变更日志。")),
        ("pair", ("分析单位", "农艺分析的独立重复是小区，不是单株或单次取样。")),
        ("blank", ""),
        ("section", "工作表说明"),
        ("pair", ("02—04", "不随时间变化的试验、处理、布局基础表。")),
        ("pair", ("05—09", "田间观察、环境、病虫害、产量和个体薯长表。")),
        ("pair", ("10—12", "土壤样本、实验室结果和微生物测序元数据。")),
        ("pair", ("13—15", "成本、变更日志和质量检查。")),
        ("pair", ("16", "受控选项库，保证代码和含义一致。")),
    ]

    current_row = 1
    for kind, content in rows:
        if kind == "title":
            ws.merge_cells(start_row=current_row, start_column=2, end_row=current_row, end_column=3)
            cell = ws.cell(current_row, 2, content)
            cell.font = TITLE_FONT
            cell.alignment = Alignment(vertical="center")
            ws.row_dimensions[current_row].height = 36
            current_row += 1
        elif kind == "section":
            ws.merge_cells(start_row=current_row, start_column=2, end_row=current_row, end_column=3)
            cell = ws.cell(current_row, 2, content)
            cell.font = SECTION_FONT
            cell.fill = PatternFill("solid", fgColor="E2F0D9")
            cell.alignment = Alignment(vertical="center")
            current_row += 1
        elif kind == "pair":
            left, right = content
            ws.cell(current_row, 2, left).font = Font(name="微软雅黑", bold=True, size=10)
            ws.cell(current_row, 3, right).font = BODY_FONT
            ws.cell(current_row, 3).alignment = Alignment(wrap_text=True, vertical="top")
            current_row += 1
        elif kind == "step":
            left, right = content
            ws.cell(current_row, 2, left).font = Font(name="微软雅黑", bold=True, size=10)
            ws.cell(current_row, 3, right).font = BODY_FONT
            current_row += 1
        else:
            current_row += 1

    for row in ws.iter_rows():
        for cell in row:
            if cell.value is not None:
                cell.border = Border(bottom=Side(style="hair", color="D9E2F3"))
                cell.alignment = Alignment(vertical="top", wrap_text=True)

    ws.page_setup.orientation = "portrait"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0


def build_dictionary(wb: Workbook, variables: list[dict]) -> None:
    ws = wb.create_sheet("01_变量字典", 1)
    ws.sheet_properties.tabColor = "7F7F7F"
    headers = [
        "sheet_name",
        "field_name",
        "chinese_name",
        "data_type",
        "unit_or_allowed_values",
        "required",
        "definition",
        "example",
        "analysis_role",
    ]
    ws.append(headers)
    for variable in variables:
        if variable["enum"]:
            unit_allowed = " | ".join(
                [f"{code}={cn}" for code, cn in LISTS[variable["enum"]]["values"]]
            )
        else:
            unit_allowed = variable["unit"]
        ws.append(
            [
                variable["sheet"],
                variable["name"],
                variable["cn"],
                variable["dtype"],
                unit_allowed,
                variable["required"],
                variable["definition"],
                variable["example"],
                variable["role"],
            ]
        )

    style_header(ws, len(headers), color="595959")
    widths = [22, 30, 24, 12, 38, 12, 56, 24, 18]
    for index, width in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(index)].width = width
    for row in ws.iter_rows(min_row=2, max_row=ws.max_row, max_col=len(headers)):
        for cell in row:
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0


def build_options(wb: Workbook) -> None:
    ws = wb.create_sheet("16_选项库")
    ws.sheet_properties.tabColor = "A5A5A5"
    headers = ["list_name", "code_value", "chinese_label", "description"]
    ws.append(headers)
    for list_name, data in LISTS.items():
        for code, label in data["values"]:
            ws.append([list_name, code, label, data["description"]])
    style_header(ws, len(headers), color="7F7F7F")
    for index, width in enumerate([26, 34, 22, 52], start=1):
        ws.column_dimensions[get_column_letter(index)].width = width
    for row in ws.iter_rows(min_row=2, max_row=ws.max_row, max_col=len(headers)):
        for cell in row:
            cell.font = BODY_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(vertical="top", wrap_text=True)


def prefill_qc(wb: Workbook) -> None:
    ws = wb["15_质量检查"]
    for index, (check_id, item, rule) in enumerate(QC_ROWS, start=2):
        ws.cell(index, 1, check_id)
        ws.cell(index, 2, item)
        ws.cell(index, 3, rule)
        ws.cell(index, 5, "review")
        ws.cell(index, 8, "")


def write_dictionary_csv(variables: list[dict]) -> None:
    with DICTIONARY_CSV_PATH.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(
            [
                "sheet_name",
                "field_name",
                "chinese_name",
                "data_type",
                "unit_or_allowed_values",
                "required",
                "definition",
                "example",
                "analysis_role",
            ]
        )
        for variable in variables:
            if variable["enum"]:
                unit_allowed = " | ".join(
                    [f"{code}={cn}" for code, cn in LISTS[variable["enum"]]["values"]]
                )
            else:
                unit_allowed = variable["unit"]
            writer.writerow(
                [
                    variable["sheet"],
                    variable["name"],
                    variable["cn"],
                    variable["dtype"],
                    unit_allowed,
                    variable["required"],
                    variable["definition"],
                    variable["example"],
                    variable["role"],
                ]
            )


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    wb.remove(wb.active)
    wb.properties.title = "襄阳山药正式试验数据记录模板"
    wb.properties.subject = "正式试验前数据采集、追溯和分析用表"
    wb.properties.creator = "Codex for xiangyang-yam-research"
    wb.properties.description = "用于襄阳山药连作障碍课题的田间、实验室、成本和数据治理模板。"

    build_instructions(wb)

    variables: list[dict] = []
    tab_colors = {
        "02_试验信息": "4472C4",
        "03_处理设计": "4472C4",
        "04_小区与随机化": "4472C4",
        "05_播种与出苗": "70AD47",
        "06_环境监测": "70AD47",
        "07_病害与虫害巡田": "70AD47",
        "08_收获汇总": "70AD47",
        "09_块茎个体测量": "70AD47",
        "10_土壤样本": "ED7D31",
        "11_实验室结果": "ED7D31",
        "12_微生物元数据": "ED7D31",
        "13_成本与用工": "A5A5A5",
        "14_数据变更日志": "A5A5A5",
        "15_质量检查": "A5A5A5",
    }
    for sheet_name, fields in SCHEMAS:
        for field in fields:
            variables.append({"sheet": sheet_name, **field})
        build_data_sheet(wb, sheet_name, fields, tab_colors[sheet_name])

    build_dictionary(wb, variables)
    build_options(wb)
    prefill_qc(wb)

    ordered_sheets = [
        "00_使用说明",
        "01_变量字典",
        "02_试验信息",
        "03_处理设计",
        "04_小区与随机化",
        "05_播种与出苗",
        "06_环境监测",
        "07_病害与虫害巡田",
        "08_收获汇总",
        "09_块茎个体测量",
        "10_土壤样本",
        "11_实验室结果",
        "12_微生物元数据",
        "13_成本与用工",
        "14_数据变更日志",
        "15_质量检查",
        "16_选项库",
    ]
    wb._sheets = [wb[name] for name in ordered_sheets]

    # Make instructions the active sheet and add a visible legend.
    wb.active = 0
    instructions = wb["00_使用说明"]
    instructions.sheet_properties.pageSetUpPr.fitToPage = True

    # Put a note in each data sheet's A1 comment.
    sheet_descriptions = {
        "02_试验信息": "每个试验与田块组合一行，记录不会随每次观察变化的信息。",
        "03_处理设计": "每个处理一行，完整记录槽、基质、消毒和菌剂参数。",
        "04_小区与随机化": "每个小区一行，这是后续所有田间和实验室数据的主索引。",
        "05_播种与出苗": "长表：每次观察新增一行，同一小区会有多行。",
        "06_环境监测": "长表：每次温度、水分或降雨异常记录新增一行。",
        "07_病害与虫害巡田": "长表：每次巡查某一个目标问题新增一行。",
        "08_收获汇总": "每个小区每次收获一行，记录总量和商品分级。",
        "09_块茎个体测量": "长表：每根代表块茎一行。",
        "10_土壤样本": "每个物理样本一行；根域、背景土和不同时点分开。",
        "11_实验室结果": "长表：每个样本的每个指标一行，便于合并分析。",
        "12_微生物元数据": "每个文库或测序样本一行，必须能追溯到原始土壤样本。",
        "13_成本与用工": "每项材料、人工或机械支出一行。",
        "14_数据变更日志": "任何原始值修改都必须在此留痕。",
        "15_质量检查": "分析前逐项检查并签字/记录日期。",
    }
    for sheet_name, description in sheet_descriptions.items():
        ws = wb[sheet_name]
        ws["A1"].comment = Comment(description + "\\n\\n" + str(ws["A1"].comment.text), "数据模板")

    wb.save(WORKBOOK_PATH)
    write_dictionary_csv(variables)
    print(WORKBOOK_PATH)
    print(DICTIONARY_CSV_PATH)
    print(f"Sheets={len(wb.sheetnames)} Fields={len(variables)}")


if __name__ == "__main__":
    main()
