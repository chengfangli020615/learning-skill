#!/usr/bin/env python3
"""Audit a CSV research dataset before statistical analysis.

The audit is intentionally dataset-agnostic. It checks identifiers, missing
values, treatment-by-replicate structure, duplicate rows, and numeric ranges.
It does not modify the input data.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Iterable


MISSING_TOKENS = {"", "na", "n/a", "null", "none", ".", "nan"}
TREATMENT_ALIASES = (
    "treatment",
    "treatment_id",
    "trt",
    "group",
    "处理",
    "处理编号",
)
REPLICATE_ALIASES = (
    "replicate",
    "rep",
    "block",
    "block_id",
    "区组",
    "重复",
)
ID_ALIASES = (
    "id",
    "plot_id",
    "sample_id",
    "record_id",
    "小区",
    "小区编号",
    "样本编号",
)
UNIT_ALIASES = ("unit", "units", "单位", "site", "site_id", "站点", "地点")


def normalize(value: str) -> str:
    return value.strip().lower().replace("-", "_").replace(" ", "_")


def detect_column(columns: list[str], aliases: Iterable[str]) -> str | None:
    normalized = {normalize(column): column for column in columns}
    for alias in aliases:
        if normalize(alias) in normalized:
            return normalized[normalize(alias)]
    return None


def is_missing(value: str | None) -> bool:
    return value is None or value.strip().lower() in MISSING_TOKENS


def numeric_value(value: str) -> float | None:
    if is_missing(value):
        return None
    try:
        result = float(value.strip().replace(",", "."))
    except ValueError:
        return None
    return result if math.isfinite(result) else None


def read_csv(path: Path) -> tuple[list[str], list[dict[str, str]], str]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        sample = handle.read(8192)
        handle.seek(0)
        try:
            dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        except csv.Error:
            dialect = csv.excel
        reader = csv.DictReader(handle, dialect=dialect)
        columns = reader.fieldnames or []
        rows = [{key: value or "" for key, value in row.items()} for row in reader]
    return columns, rows, repr(dialect.delimiter)


def markdown_escape(value: object) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


def format_number(value: float) -> str:
    if value == 0:
        return "0"
    if abs(value) >= 1000 or (abs(value) < 0.01 and value != 0):
        return f"{value:.4g}"
    return f"{value:.4f}".rstrip("0").rstrip(".")


def build_report(
    path: Path,
    columns: list[str],
    rows: list[dict[str, str]],
    delimiter: str,
    id_column: str | None,
    treatment_column: str | None,
    replicate_column: str | None,
    unit_column: str | None,
) -> str:
    lines = [
        f"# 数据审计报告：{path.name}",
        "",
        "## 文件概况",
        "",
        f"- 文件：`{path}`",
        f"- 行数：{len(rows)}",
        f"- 列数：{len(columns)}",
        f"- 分隔符：`{delimiter}`",
        "",
        "## 列名",
        "",
        "、".join(f"`{markdown_escape(column)}`" for column in columns) or "没有识别到列名。",
        "",
        "## 自动识别",
        "",
        f"- 唯一ID列：{f'`{id_column}`' if id_column else '未识别'}",
        f"- 处理列：{f'`{treatment_column}`' if treatment_column else '未识别'}",
        f"- 区组/重复列：{f'`{replicate_column}`' if replicate_column else '未识别'}",
        f"- 站点/单位列：{f'`{unit_column}`' if unit_column else '未识别'}",
        "",
        "## 缺失数据",
        "",
        "| 列 | 缺失数 | 缺失率 | 建议 |",
        "|---|---:|---:|---|",
    ]

    for column in columns:
        missing = sum(is_missing(row.get(column)) for row in rows)
        rate = (missing / len(rows) * 100) if rows else 0
        advice = "检查记录" if missing else "无"
        lines.append(
            f"| {markdown_escape(column)} | {missing} | {rate:.1f}% | {advice} |"
        )

    lines.extend(["", "## 唯一性与重复", ""])

    if id_column:
        identifiers = [
            row.get(id_column, "").strip()
            for row in rows
            if not is_missing(row.get(id_column))
        ]
        duplicate_ids = sorted(
            value for value, count in Counter(identifiers).items() if count > 1
        )
        if duplicate_ids:
            preview = "、".join(f"`{value}`" for value in duplicate_ids[:20])
            extra = "" if len(duplicate_ids) <= 20 else f" 等{len(duplicate_ids)}个"
            lines.append(f"- **发现重复ID**：{preview}{extra}。")
        else:
            lines.append("- 未发现重复ID。")
    else:
        lines.append("- 未指定唯一ID列，无法可靠检查重复样本。")

    row_keys = [json.dumps(row, ensure_ascii=False, sort_keys=True) for row in rows]
    exact_duplicates = sum(count - 1 for count in Counter(row_keys).values() if count > 1)
    lines.append(f"- 完全重复行：{exact_duplicates}")

    lines.extend(["", "## 处理与重复结构", ""])
    if treatment_column and replicate_column:
        counts: dict[str, Counter[str]] = defaultdict(Counter)
        for row in rows:
            treatment = row.get(treatment_column, "").strip()
            replicate = row.get(replicate_column, "").strip()
            if not is_missing(treatment) and not is_missing(replicate):
                counts[treatment][replicate] += 1

        replicates = sorted({value for counter in counts.values() for value in counter})
        lines.append(
            "| 处理 | " + " | ".join(markdown_escape(value) for value in replicates) + " | 总数 |"
        )
        lines.append("|---|" + "---:|" * len(replicates) + "---:|")
        for treatment in sorted(counts):
            values = [counts[treatment][replicate] for replicate in replicates]
            total = sum(values)
            lines.append(
                "| "
                + markdown_escape(treatment)
                + " | "
                + " | ".join(str(value) for value in values)
                + f" | {total} |"
            )

        totals = [sum(counts[treatment].values()) for treatment in counts]
        if totals and len(set(totals)) > 1:
            lines.append("")
            lines.append("- **警告**：不同处理的总观测数不一致，检查是否缺区或重复录入。")
        if any(
            count > 1
            for counter in counts.values()
            for count in counter.values()
        ):
            lines.append("")
            lines.append(
                "- **警告**：同一处理在同一区组出现多次记录；请确认是子样本、多次测产还是误重复。"
            )
    else:
        lines.append("- 需要同时提供处理和区组/重复列才能检查试验结构。")

    if unit_column and treatment_column and replicate_column:
        unit_keys = Counter(
            (
                row.get(unit_column, "").strip(),
                row.get(treatment_column, "").strip(),
                row.get(replicate_column, "").strip(),
            )
            for row in rows
        )
        incomplete_units = [
            key for key, count in unit_keys.items() if count == 1 and all(key)
        ]
        lines.append(
            f"- 站点×处理×区组的组合数：{len(unit_keys)}；仅出现一次的组合：{len(incomplete_units)}"
        )

    lines.extend(["", "## 数值变量概况", ""])
    numeric_columns: list[str] = []
    for column in columns:
        present = [row.get(column, "") for row in rows if not is_missing(row.get(column))]
        parsed = [numeric_value(value) for value in present]
        valid = [value for value in parsed if value is not None]
        if present and len(valid) / len(present) >= 0.8:
            numeric_columns.append(column)
            values = [value for value in valid if value is not None]
            if values:
                q1, _, q3 = statistics.quantiles(values, n=4, method="inclusive")
                outliers = sum(value < q1 - 1.5 * (q3 - q1) or value > q3 + 1.5 * (q3 - q1) for value in values)
                lines.append(
                    f"- `{markdown_escape(column)}`：最小值 {format_number(min(values))}，"
                    f"中位数 {format_number(statistics.median(values))}，最大值 {format_number(max(values))}；"
                    f"IQR规则候选异常值 {outliers} 个。"
                )

    if not numeric_columns:
        lines.append("- 未识别到数值列。")

    lines.extend(
        [
            "",
            "## 建模前必须人工确认",
            "",
            "- 处理编码是否与随机化表一致。",
            "- 每个处理是否达到设计重复数。",
            "- 缺失是真正未测、未收获，还是录入错误。",
            "- 数值单位是否一致。",
            "- 同一小区内是否混入了子样本记录。",
            "- 异常值是合理极端值、记录错误还是需要按预设规则排除。",
            "- 主要终点、分析单元和排除规则是否在分析前已经确定。",
            "",
            "> 本报告只做数据质量筛查，不代替试验设计审查或统计分析。",
        ]
    )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="UTF-8 CSV file to audit")
    parser.add_argument("--output", type=Path, help="Optional Markdown report path")
    parser.add_argument("--id-column", help="Identifier column")
    parser.add_argument("--treatment-column", help="Treatment column")
    parser.add_argument("--replicate-column", help="Block/replicate column")
    parser.add_argument("--unit-column", help="Site/location/unit column")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"Input file not found: {args.input}", file=sys.stderr)
        return 2
    if args.input.suffix.lower() != ".csv":
        print("Only CSV is supported. Export the relevant Excel sheet to UTF-8 CSV first.", file=sys.stderr)
        return 2

    columns, rows, delimiter = read_csv(args.input)
    id_column = args.id_column or detect_column(columns, ID_ALIASES)
    treatment_column = args.treatment_column or detect_column(columns, TREATMENT_ALIASES)
    replicate_column = args.replicate_column or detect_column(columns, REPLICATE_ALIASES)
    unit_column = args.unit_column or detect_column(columns, UNIT_ALIASES)

    if args.id_column and args.id_column not in columns:
        print(f"Missing ID column: {args.id_column}", file=sys.stderr)
        return 2
    if args.treatment_column and args.treatment_column not in columns:
        print(f"Missing treatment column: {args.treatment_column}", file=sys.stderr)
        return 2
    if args.replicate_column and args.replicate_column not in columns:
        print(f"Missing replicate column: {args.replicate_column}", file=sys.stderr)
        return 2
    if args.unit_column and args.unit_column not in columns:
        print(f"Missing unit column: {args.unit_column}", file=sys.stderr)
        return 2

    report = build_report(
        args.input,
        columns,
        rows,
        delimiter,
        id_column,
        treatment_column,
        replicate_column,
        unit_column,
    )
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report, encoding="utf-8")
        print(args.output)
    else:
        sys.stdout.write(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
