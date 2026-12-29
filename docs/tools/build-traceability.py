"""Builds docs/{zh,en}/09-traceability-matrix.md from 02 (requirements), 08 (test cases)
and the hand-written design references below.

Run after changing 02 or 08:  python docs/tools/build-traceability.py
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

DOCS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]

DESIGN = {
    "CON-01": "03 §1.2", "CON-02": "03 §3.3", "CON-03": "03 §6.2", "CON-04": "03 §3.2",
    "CON-05": "03 §3.3", "CON-06": "05 §8", "CON-07": "07 §7.1", "CON-08": "04 §2.3",
    "FR-BLOG-01": "06 P01; 07 §3.2", "FR-BLOG-02": "05 §2.4; 06 P02; 07 §3.2",
    "FR-BLOG-03": "06 P03; 07 §3.3", "FR-BLOG-04": "06 P03; 07 §1",
    "FR-BLOG-05": "05 §2.4; 06 P03; 07 §2.3", "FR-BLOG-06": "05 §2.4; 07 §2.3",
    "FR-BLOG-07": "07 §3.3", "FR-BLOG-08": "06 P04; 07 §3.2",
    "FR-BLOG-09": "04 §2.2; 05 §2.5; 06 P05, P06", "FR-BLOG-10": "05 §2.6; 06 P07, P08",
    "FR-BLOG-11": "05 §2.9; 06 P09", "FR-BLOG-12": "05 §2.8; 06 P10; 07 §2.4, §3.4",
    "FR-BLOG-13": "06 §1.1", "FR-BLOG-14": "06 §1.1; 07 §3.7", "FR-BLOG-15": "06 P11",
    "FR-BLOG-16": "03 §2.3", "FR-BLOG-17": "—", "FR-BLOG-18": "—",
    "FR-ADM-01": "03 §5.3; 05 §2.3; 06 A01; 07 §2.2", "FR-ADM-02": "04 §2.2; 07 §2.1",
    "FR-ADM-03": "05 §2.3; 06 A10", "FR-ADM-04": "06 A02",
    "FR-ADM-05": "05 §2.4; 06 A03; 07 §3.5", "FR-ADM-06": "06 A04, A05; 07 §3.3, §3.6",
    "FR-ADM-07": "04 §2.3; 05 §2.4; 07 §2.3", "FR-ADM-08": "04 §2.3; 07 §2.3",
    "FR-ADM-09": "03 §5.4; 05 §3, §5; 06 A04", "FR-ADM-10": "05 §2.6; 06 A07",
    "FR-ADM-11": "05 §2.7; 06 A08", "FR-ADM-12": "04 §2.3; 05 §2.5; 06 A06",
    "FR-ADM-13": "05 §2.9; 06 A09", "FR-ADM-14": "05 §4; 07 §3.5",
    "FR-SHR-01": "03 §2.3; 07 §4.3", "FR-SHR-02": "05 §6; 06 S01; 07 §4.3",
    "FR-SHR-03": "03 §5.6, §6.2; 07 §4.2", "FR-SHR-04": "05 §6; 07 §4.2",
    "FR-SHR-05": "06 S02; 07 §4.1", "FR-SHR-06": "06 S02; 07 §4.3",
    "FR-SHR-07": "07 §3.4, §4.3", "FR-SHR-08": "06 S03; 07 §4.3",
    "FR-SHR-09": "04 §4.5; 06 S03", "FR-SHR-10": "06 S03; 07 §4.3", "FR-SHR-11": "07 §3.3",
    "FR-SHR-12": "04 §3; 05 §6; 07 §4.2, §4.3", "FR-SHR-13": "04 §5; 07 §4.1",
    "FR-SHR-14": "07 §4.1", "FR-SHR-15": "03 §6.2; 07 §4.2",
    "FR-SHR-16": "04 §3; 05 §6; 06 S02, S03; 07 §4.1, §4.2, §4.3",
    "FR-DLY-01": "03 §5.5; 07 §6.4", "FR-DLY-02": "07 §6.3", "FR-DLY-03": "05 §12; 07 §6.2",
    "FR-DLY-04": "04 §4.2; 07 §6.3", "FR-DLY-05": "07 §6.3", "FR-DLY-06": "05 §11; 07 §6.3",
    "FR-DLY-07": "07 §6.3", "FR-DLY-08": "05 §10; 07 §6.2", "FR-DLY-09": "04 §4.1; 07 §6.2",
    "FR-DLY-10": "07 §6.2, §8", "FR-DLY-11": "07 §6.3",
    "FR-PIP-01": "04 §4.3; 07 §6.2", "FR-PIP-02": "04 §4.4; 07 §7.1", "FR-PIP-03": "07 §7.1",
    "FR-PIP-04": "07 §7.1", "FR-PIP-05": "07 §7.2", "FR-PIP-06": "07 §7.1", "FR-PIP-07": "07 §7.3",
    "FR-PIP-08": "04 §4.4; 07 §7.4", "FR-PIP-09": "07 §7.1", "FR-PIP-10": "04 §4.5; 05 §8; 07 §7.5",
    "FR-PIP-11": "03 §5.5; 05 §9", "FR-PIP-12": "05 §10; 07 §7.1", "FR-PIP-13": "07 §7.1",
    "FR-PIP-14": "07 §7.6", "FR-PIP-15": "—",
    "FR-OPS-01": "03 §5.5; 07 §5.2", "FR-OPS-02": "07 §5.1", "FR-OPS-03": "07 §5.2",
    "FR-OPS-04": "05 §7; 07 §5.2", "FR-OPS-05": "07 §5.2", "FR-OPS-06": "03 §3.1",
    "FR-OPS-07": "04 §2.4; 07 §2.1", "FR-OPS-08": "04 §5; 07 §5.3", "FR-OPS-09": "07 §5.1",
    "NFR-PERF-01": "03 §2.3, §7", "NFR-PERF-02": "03 §7", "NFR-PERF-03": "03 §7",
    "NFR-AVL-01": "03 §7", "NFR-AVL-02": "03 §7", "NFR-AVL-03": "07 §6.2", "NFR-AVL-04": "07 §8",
    "NFR-ACC-01": "03 §3.2", "NFR-ACC-02": "03 §3.2, §8",
    "NFR-SEC-01": "03 §6.1", "NFR-SEC-02": "07 §2.1", "NFR-SEC-03": "03 §5.3; 07 §2.2",
    "NFR-SEC-04": "03 §6.3; 07 §2.2", "NFR-SEC-05": "07 §4.2", "NFR-SEC-06": "03 §6.1; 07 §4.2",
    "NFR-SEC-07": "05 §3, §5", "NFR-SEC-08": "07 §3.3", "NFR-SEC-09": "03 §6.1", "NFR-SEC-10": "03 §8",
    "NFR-PRV-01": "03 §6.2", "NFR-PRV-02": "06 S03", "NFR-PRV-03": "07 §5.3",
    "NFR-MNT-01": "03 §7", "NFR-MNT-02": "07 §6.2", "NFR-MNT-03": "03 §7", "NFR-MNT-04": "03 §8",
    "NFR-MNT-05": "05 §8; 07 §7.5", "NFR-PRT-01": "04 §5",
    "NFR-CST-01": "03 §3.3", "NFR-CST-02": "07 §7.4", "NFR-CAP-01": "07 §4.1", "NFR-CAP-02": "03 §7",
    "NFR-OBS-01": "07 §5.2, §8", "NFR-OBS-02": "04 §4.1",
}
# Requirements a case checks without naming them in its requirement column.
EXTRA_CASES = {
    "NFR-AVL-04": ["TC-DLY-03", "TC-PIP-04", "TC-PIP-07"],
    "NFR-PRV-02": ["TC-SHR-18"],
    "NFR-OBS-02": ["TC-DLY-09"],
    "CON-08": ["TC-ADM-07", "TC-BLOG-02"],
}
# Requirements with no test case on purpose, and why.
NO_CASE = {
    "zh": {
        "NFR-PERF-02": "接受的限制，不测试",
        "NFR-ACC-02": "部分实现：子域名已用，VPN 兜底不需要测试，迁移预案未开发",
        "NFR-SEC-10": "未实现（已知不足）",
        "NFR-MNT-03": "自动化测试本身，见 08 §2.3",
        "NFR-MNT-04": "未实现（已知不足）",
        "NFR-CST-01": "每月看账单，不写用例",
        "NFR-CAP-02": "每月看 Actions 用量，不写用例",
        "CON-01": "范围约束，由设计保证", "CON-02": "每月看账单", "CON-04": "部署约束，由设计保证",
        "CON-05": "平台条款",
    },
    "en": {
        "NFR-PERF-02": "An accepted limitation, not tested",
        "NFR-ACC-02": "Partly implemented: the subdomain is in use, the VPN fallback needs no test, the migration plan is not built",
        "NFR-SEC-10": "Not implemented (known gap)",
        "NFR-MNT-03": "The automated tests themselves, see 08 §2.3",
        "NFR-MNT-04": "Not implemented (known gap)",
        "NFR-CST-01": "Checked on the monthly bills, no case",
        "NFR-CAP-02": "Checked on monthly Actions usage, no case",
        "CON-01": "A scope constraint, ensured by the design", "CON-02": "Checked on the monthly bills",
        "CON-04": "A deployment constraint, ensured by the design", "CON-05": "Platform terms",
    },
}

GROUPS = [
    ("CON", {"zh": "约束", "en": "Constraints"}),
    ("FR-BLOG", {"zh": "公开博客", "en": "Public blog"}),
    ("FR-ADM", {"zh": "后台", "en": "Admin"}),
    ("FR-SHR", {"zh": "好文共享", "en": "Shared Reading"}),
    ("FR-DLY", {"zh": "AI 日报", "en": "AI Daily"}),
    ("FR-PIP", {"zh": "好文流水线", "en": "Shared-article pipeline"}),
    ("FR-OPS", {"zh": "部署与运维", "en": "Deployment and operations"}),
    ("NFR", {"zh": "非功能需求", "en": "Non-functional requirements"}),
]


def requirements(lang):
    """id -> (priority, status) from 02; constraints have neither."""
    out = {}
    for line in (DOCS / lang / "02-requirements.md").read_text(encoding="utf-8").splitlines():
        m = re.match(r"\| ((?:N?FR|CON)-[A-Z0-9-]+) \|(.*)\|\s*$", line)
        if not m:
            continue
        cells = [c.strip() for c in m.group(2).split("|")]
        rid = m.group(1)
        if rid.startswith("FR-"):
            out[rid] = (cells[1], cells[2])
        elif rid.startswith("NFR-"):
            out[rid] = ("", cells[1])
        else:
            out[rid] = ("", "")
    return out


def cases():
    """requirement id -> [case ids], read from the requirement column of 08 (zh)."""
    found = defaultdict(list)
    all_cases = []
    for line in (DOCS / "zh" / "08-test-cases.md").read_text(encoding="utf-8").splitlines():
        m = re.match(r"\| (TC-[A-Z]+-\d+) \| ([^|]+) \|", line)
        if not m:
            continue
        tc = m.group(1)
        all_cases.append(tc)
        prefix = None
        for token in re.split(r"[、,]\s*", m.group(2).strip()):
            token = token.strip()
            if re.fullmatch(r"\d{2}", token) and prefix:
                token = f"{prefix}-{token}"
            prefix = token.rsplit("-", 1)[0]
            found[token].append(tc)
    for rid, extra in EXTRA_CASES.items():
        found[rid].extend(extra)
    return found, all_cases


def build(lang):
    reqs = requirements(lang)
    by_req, all_cases = cases()
    unknown = sorted(set(by_req) - set(reqs))
    assert not unknown, f"08 names requirements missing from 02: {unknown}"
    assert set(DESIGN) == set(reqs), sorted(set(DESIGN) ^ set(reqs))
    zh = lang == "zh"
    t = {
        "head": ("| 编号 | 优先级 | 状态 | 设计 | 测试用例 | 备注 |" if zh else
                 "| ID | Priority | Status | Design | Test cases | Notes |"),
        "headc": ("| 编号 | 设计 | 测试用例 | 备注 |" if zh else "| ID | Design | Test cases | Notes |"),
        "headn": ("| 编号 | 状态 | 设计 | 测试用例 | 备注 |" if zh else "| ID | Status | Design | Test cases | Notes |"),
    }
    lines = []
    covered = defaultdict(lambda: [0, 0])
    for prefix, names in GROUPS:
        ids = [r for r in reqs if r.startswith(prefix + "-")]
        lines += [f"### {names[lang]}", ""]
        kind = "c" if prefix == "CON" else ("n" if prefix == "NFR" else "f")
        lines += [t["headc"] if kind == "c" else t["headn"] if kind == "n" else t["head"]]
        lines += ["|" + "---|" * (4 if kind == "c" else 5 if kind == "n" else 6)]
        for rid in ids:
            prio, status = reqs[rid]
            tcs = sorted(set(by_req.get(rid, [])), key=all_cases.index)
            note = NO_CASE[lang].get(rid, "")
            assert not (tcs and note), f"{rid} has cases and a no-case note"
            not_built = status.startswith("未实现") or status.startswith("Not implemented")
            if not tcs and not note:
                note = ("未实现，没有用例" if zh else "Not implemented, no cases") if not_built else None
            assert note is not None, f"{rid} has no case and no reason"
            covered[prefix][0] += 1
            covered[prefix][1] += bool(tcs)
            cells = [rid] + ([] if kind == "c" else [status] if kind == "n" else [prio, status])
            cells += [DESIGN[rid], "、".join(tcs) if zh else ", ".join(tcs) or "—", note]
            if zh and not tcs:
                cells[-2] = "—"
            lines.append("| " + " | ".join(cells) + " |")
        lines.append("")
    # Reverse check: every case traces back to a requirement.
    traced = {tc for v in by_req.values() for tc in v}
    assert traced == set(all_cases), set(all_cases) - traced
    summary = []
    total = [0, 0]
    for prefix, names in GROUPS:
        n, c = covered[prefix]
        total[0] += n
        total[1] += c
        summary.append(f"| {names[lang]} | {n} | {c} | {n - c} |")
    summary.append(f"| {'合计' if zh else 'Total'} | {total[0]} | {total[1]} | {total[0] - total[1]} |")
    return "\n".join(lines), "\n".join(summary), len(all_cases)


TEMPLATE = {
    "zh": """# 09 需求追踪矩阵

| 项目 | 内容 |
|---|---|
| 系统名称 | 多乐 AI 博客（含 ai-daily） |
| 文档编号 | DUOLE-DOC-09 |
| 版本 | 1.0 |
| 编写日期 | 2026-12-19 |
| 英文版 | [../en/09-traceability-matrix.md](../en/09-traceability-matrix.md) |

> 本文把 [02 需求规格说明书](02-requirements.md) 里的每条需求对应到设计章节和 [08 测试用例说明书](08-test-cases.md) 里的用例。需求的具体内容请看 02。

## 1. 读法

- **设计**列写"文档编号 + 章节"：`03 §5.1` 是 [03 概要设计](03-high-level-design.md) 第 5.1 节；04 是 [数据库设计](04-database-design.md)，05 是 [接口设计](05-interface-design.md)，07 是 [详细设计](07-detailed-design.md)；06 后面跟画面编号，例如 `06 A04` 是 [界面设计](06-ui-design.md) 里的文章编辑器。
- **测试用例**列来自 08 每条用例的"需求"列，另外加了少数用例间接覆盖的非功能需求（如 NFR-AVL-04）。
- 没有用例的需求在**备注**里写明原因。
- 本表由 `docs/tools/build-traceability.py` 根据 02 和 08 生成，改了 02 或 08 之后重新运行。生成时检查三件事：08 引用的需求都在 02 里；02 的每条需求都有设计章节；08 的每条用例都能追溯到至少一条需求。

## 2. 覆盖情况

| 类别 | 需求数 | 有测试用例 | 没有测试用例 |
|---|---|---|---|
{summary}

没有用例的需求包括：4 条未实现的功能需求（FR-BLOG-17、FR-BLOG-18、FR-PIP-15、FR-OPS-09）、2 条未实现的非功能需求（NFR-SEC-10、NFR-MNT-04），以及靠账单、平台条款或设计本身保证、不适合写用例的约束和非功能需求。原因逐条写在下表的备注里。08 共 {cases} 条用例。

## 3. 追踪矩阵

{matrix}
## 修订履历

| 版本 | 日期 | 内容 |
|---|---|---|
| 1.0 | 2026-12-19 | 初版 |
""",
    "en": """# 09 Requirements Traceability Matrix

| Item | Value |
|---|---|
| System | DuoLe AI Blog (including ai-daily) |
| Document ID | DUOLE-DOC-09 |
| Version | 1.0 |
| Date | 2026-12-19 |
| Chinese version | [../zh/09-traceability-matrix.md](../zh/09-traceability-matrix.md) (authoritative) |

> This document maps every requirement in [02 Software Requirements Specification](02-requirements.md) to design sections and to the cases in [08 Test Case Specification](08-test-cases.md). For what each requirement says, see 02.

## 1. How to read it

- **Design** gives document number and section: `03 §5.1` is section 5.1 of [03 High-Level Design](03-high-level-design.md); 04 is [Database Design](04-database-design.md), 05 [Interface Design](05-interface-design.md), 07 [Detailed Design](07-detailed-design.md); 06 is followed by a screen ID, so `06 A04` is the article editor in [UI Design](06-ui-design.md).
- **Test cases** come from the requirement column of each case in 08, plus a few non-functional requirements that cases cover indirectly (such as NFR-AVL-04).
- A requirement with no case gives the reason under **Notes**.
- `docs/tools/build-traceability.py` generates this table from 02 and 08; run it again after changing either. It checks three things: every requirement 08 names exists in 02; every requirement in 02 has a design section; every case in 08 traces back to at least one requirement.

## 2. Coverage

| Category | Requirements | With test cases | Without test cases |
|---|---|---|---|
{summary}

Requirements without cases are the 4 functional requirements not implemented (FR-BLOG-17, FR-BLOG-18, FR-PIP-15, FR-OPS-09), the 2 non-functional requirements not implemented (NFR-SEC-10, NFR-MNT-04), and constraints and non-functional requirements ensured by bills, platform terms or the design itself, where a test case does not fit. Each reason is in the Notes column below. 08 has {cases} cases in all.

## 3. Matrix

{matrix}
## Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2026-12-19 | First edition |
""",
}

for lang in ("zh", "en"):
    matrix, summary, n = build(lang)
    (DOCS / lang / "09-traceability-matrix.md").write_text(
        TEMPLATE[lang].format(matrix=matrix, summary=summary, cases=n), encoding="utf-8")
    print(lang, "written")
