# -*- coding: utf-8 -*-
"""Build a task manager workbook (kanban dashboard) from the 2027 R&D plan."""
import openpyxl
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule, DataBarRule
from openpyxl.chart import DoughnutChart, BarChart, Reference
from openpyxl.chart.marker import DataPoint
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.chart.label import DataLabelList

SRC = "source.xlsx"
OUT = "SNM闭环双侧A版产品2027研发任务管理器.xlsx"

F = "微软雅黑"
INK = "1F2A24"
DARK = "2F5D3A"
GREEN = "4E8B3C"
GREEN_L = "EAF3E3"
MUTED = "74806F"
LINE = "DCE5D6"
WHITE = "FFFFFF"
BLUE = "2E75B6"
BLUE_L = "DEEBF7"
RED = "C00000"
RED_L = "FBE4E4"
AMBER = "BF8F00"
AMBER_L = "FFF2CC"
PURPLE = "6B5B95"
PURPLE_L = "E7E2F1"
GREY_L = "F0F1EE"


def fill(h):
    return PatternFill("solid", fgColor=h)


def side(c=LINE, s="thin"):
    return Side(style=s, color=c)


def border(c=LINE, s="thin"):
    x = side(c, s)
    return Border(left=x, right=x, top=x, bottom=x)


def put(ws, rng, value=None, size=10, bold=False, color=INK, bg=None,
        halign="left", valign="center", wrap=False, indent=0,
        bd=True, bcolor=LINE, numfmt=None, italic=False, name=F):
    """Style a range (r1,c1,r2,c2) and set its top-left value, then merge."""
    r1, c1, r2, c2 = rng
    f = Font(name=name, size=size, bold=bold, color=color, italic=italic)
    al = Alignment(horizontal=halign, vertical=valign, wrap_text=wrap, indent=indent)
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            cell = ws.cell(r, c)
            if bg:
                cell.fill = fill(bg)
            if bd:
                cell.border = border(bcolor)
            cell.font = f
            cell.alignment = al
            if numfmt:
                cell.number_format = numfmt
    if value is not None:
        ws.cell(r1, c1).value = value
    if (r1, c1) != (r2, c2):
        ws.merge_cells(start_row=r1, start_column=c1, end_row=r2, end_column=c2)


def band(ws, row, ncols, text, sub=None, height=44):
    put(ws, (row, 1, row, ncols), text, size=19, bold=True, color=WHITE,
        bg=DARK, halign="left", indent=1, bd=False)
    ws.row_dimensions[row].height = height
    if sub is not None:
        put(ws, (row + 1, 1, row + 1, ncols), sub, size=9.5, color=WHITE,
            bg=DARK, halign="left", indent=1, bd=False)
        ws.row_dimensions[row + 1].height = 22


def section(ws, row, c1, c2, text):
    put(ws, (row, c1, row, c2), text, size=10.5, bold=True, color=DARK,
        bg=None, halign="left", indent=1, bd=False)
    for c in range(c1, c2 + 1):
        ws.cell(row, c).border = Border(bottom=side("A8BFA0", "medium"))
    ws.row_dimensions[row].height = 24


# ---------------------------------------------------------------- source data
src = openpyxl.load_workbook(SRC)
ov = src["月度总览"]
detail = src["分组明细"]
parts_s = src["配件与外购件"]
mile_s = src["里程碑与验收"]
risk_s = src["风险与对策"]
grp_s = src["职能组月度"]
note_s = src["说明与边界"]

tasks = []
for r in range(3, 139):
    tasks.append([
        detail.cell(r, 2).value, detail.cell(r, 3).value,
        int(str(detail.cell(r, 4).value).replace("月", "")),
        detail.cell(r, 5).value, detail.cell(r, 6).value,
        detail.cell(r, 7).value, detail.cell(r, 8).value,
    ])
assert len(tasks) == 136

parts = []
for r in range(3, 28):
    parts.append([parts_s.cell(r, c).value for c in range(2, 11)])

miles = []
for r in range(3, 22):
    miles.append([mile_s.cell(r, c).value for c in range(2, 9)])

risks = []
for r in range(3, 13):
    risks.append([risk_s.cell(r, c).value for c in range(2, 9)])

groups = []
for r in range(3, 14):
    groups.append([grp_s.cell(r, c).value for c in range(1, 14)])

wb = Workbook()
wb.properties.title = "SNM 闭环双侧 A 版产品 2027 研发任务管理器"
wb.properties.creator = "研发项目管理"
wb.calculation.fullCalcOnLoad = True

ws_dash = wb.active
ws_dash.title = "进度看板"
ws_task = wb.create_sheet("任务清单")
ws_gantt = wb.create_sheet("甘特图")
ws_mile = wb.create_sheet("里程碑与验收")
ws_part = wb.create_sheet("配件跟踪")
ws_risk = wb.create_sheet("风险与对策")
ws_grp = wb.create_sheet("职能组月度")
ws_note = wb.create_sheet("说明与边界")
ws_calc = wb.create_sheet("计算")
ws_par = wb.create_sheet("参数")

# ------------------------------------------------------------------ 参数
ws_par.sheet_properties.tabColor = "BFBFBF"
ws_par.sheet_view.showGridLines = False
ws_par.column_dimensions["A"].width = 24
ws_par.column_dimensions["B"].width = 30
ws_par.column_dimensions["C"].width = 18
band(ws_par, 1, 4, "项目参数与选项", None)
ws_par.row_dimensions[1].height = 34

put(ws_par, (3, 1, 3, 1), "当前月（看板筛选）", size=10, bold=True, bg=GREEN_L)
put(ws_par, (3, 2, 3, 2), 1, size=12, bold=True, bg=WHITE, halign="center", numfmt="0月")
ws_par.cell(3, 2).fill = fill("FFF7DC")
dv_month = DataValidation(type="whole", operator="between", formula1="1", formula2="12",
                          allow_blank=False, showDropDown=False,
                          error="请输入 1-12 的月份", errorTitle="月份不合法")
dv_month.showErrorMessage = True
ws_par.add_data_validation(dv_month)
dv_month.add(ws_par["B3"])

info = [
    ("项目名称", "SNM 闭环双侧可充电植入式骶神经刺激系统 · A 版"),
    ("计划周期", "2027.01 — 2027.12（按自然月）"),
    ("版本", "V1.0（任务管理器）"),
    ("编制日期", "2026-12-07"),
    ("年度目标", "2027 年 12 月做出 A 版产品（工程样机）"),
]
r = 5
for k, v in info:
    put(ws_par, (r, 1, r, 1), k, size=9.5, bold=True, bg=GREEN_L)
    put(ws_par, (r, 2, r, 4), v, size=9.5, bg=WHITE, wrap=True)
    ws_par.row_dimensions[r].height = 30
    r += 1

lists = [
    ("状态选项（任务）", ["未开始", "进行中", "阻塞", "已完成"]),
    ("状态选项（验收）", ["未开始", "进行中", "已完成", "风险"]),
    ("状态选项（配件）", ["未启动", "询价中", "已下单", "到货中", "验证中", "已齐套", "风险"]),
    ("状态选项（风险）", ["监控中", "已触发", "已关闭"]),
]
r = 12
for title, items in lists:
    put(ws_par, (r, 1, r, 1), title, size=9.5, bold=True, bg=GREEN_L)
    r += 1
    for it in items:
        put(ws_par, (r, 1, r, 1), it, size=9.5, bg=WHITE)
        r += 1
    r += 1

# ------------------------------------------------------------------ 任务清单
ws_task.sheet_properties.tabColor = "4E8B3C"
ws_task.sheet_view.showGridLines = False
band(ws_task, 1, 11, "研发任务清单 · 136 项　｜　改「状态」即驱动看板与甘特图，表头可筛选", None, 40)

heads = ["序号", "对象", "职能组", "计划月", "任务内容", "交付物", "依赖 / 配合",
         "状态", "负责人", "完成日期", "备注"]
widths = [6, 16, 16, 9, 46, 22, 14, 10, 10, 12, 24]
for i, (h, w) in enumerate(zip(heads, widths), start=1):
    ws_task.column_dimensions[get_column_letter(i)].width = w
    put(ws_task, (2, i, 2, i), h, size=10, bold=True, color=WHITE, bg=DARK,
        halign="center", bcolor=DARK)
ws_task.row_dimensions[2].height = 26

for idx, (obj, grp, mon, txt, deliv, dep, note) in enumerate(tasks):
    row = 3 + idx
    put(ws_task, (row, 1, row, 1), idx + 1, size=9, color=MUTED, halign="center")
    put(ws_task, (row, 2, row, 2), obj, size=9.5)
    put(ws_task, (row, 3, row, 3), grp, size=9.5, color=MUTED)
    put(ws_task, (row, 4, row, 4), mon, size=9.5, halign="center", numfmt="0月")
    put(ws_task, (row, 5, row, 5), txt, size=9.5, wrap=True, indent=0)
    put(ws_task, (row, 6, row, 6), deliv, size=9.5, wrap=True)
    put(ws_task, (row, 7, row, 7), dep, size=9, color=MUTED)
    put(ws_task, (row, 8, row, 8), "未开始", size=9, bold=True, halign="center")
    put(ws_task, (row, 9, row, 9), None, size=9, halign="center")
    put(ws_task, (row, 10, row, 10), None, size=9, halign="center")
    put(ws_task, (row, 11, row, 11), note if note else None, size=8.5, color=MUTED, wrap=True)
    ws_task.row_dimensions[row].height = 32

ws_task.freeze_panes = "A3"
ws_task.auto_filter.ref = "A2:K138"

dv_status = DataValidation(type="list", formula1='"未开始,进行中,阻塞,已完成"', allow_blank=False,
                           error="请选择：未开始 / 进行中 / 阻塞 / 已完成", errorTitle="状态无效")
dv_status.showErrorMessage = True
dv_status.showInputMessage = True
dv_status.promptTitle = "选择状态"
dv_status.prompt = "未开始 / 进行中 / 阻塞 / 已完成"
ws_task.add_data_validation(dv_status)
dv_status.add("H3:H138")

# status colours
for val, bg_, fg_ in [("已完成", "E2EFDA", "375623"), ("进行中", BLUE_L, "1F4E79"),
                      ("阻塞", RED_L, "9C0006"), ("未开始", "ECEEEA", "6B6B6B")]:
    ws_task.conditional_formatting.add(
        "H3:H138",
        FormulaRule(formula=[f'$H3="{val}"'], fill=fill(bg_),
                    font=Font(name=F, size=9, bold=True, color=fg_), stopIfTrue=False))
# overdue rows
ws_task.conditional_formatting.add(
    "A3:G138",
    FormulaRule(formula=['AND($H3<>"已完成",$D3<参数!$B$3)'],
                fill=fill("FDF0F0"), stopIfTrue=False))

ws_task.conditional_formatting.add(
    "A3:K138",
    FormulaRule(formula=['MOD(ROW(),2)=0'], fill=fill("F7FAF3"), stopIfTrue=False))

# ------------------------------------------------------------------ 计算
ws_calc.sheet_state = "hidden"
ws_calc.sheet_view.showGridLines = False
ws_calc["A1"] = "计算区（自动生成，请勿编辑）"

STAT = ["未开始", "进行中", "阻塞", "已完成"]
for i, s in enumerate(STAT):
    col = 2 + i
    letter = get_column_letter(col)
    for row in range(3, 139):
        f = (f'=IF(AND(任务清单!$D{row}=参数!$B$3,任务清单!$H{row}="{s}"),'
             f'COUNTIFS(任务清单!$D$3:$D{row},参数!$B$3,任务清单!$H$3:$H{row},"{s}"),"")'.replace("$D{row}", f"$D{row}"))
        ws_calc.cell(row, col).value = (
            f'=IF(AND(任务清单!$D{row}=参数!$B$3,任务清单!$H{row}="{s}"),'
            f'COUNTIFS(任务清单!$D$3:$D{row},参数!$B$3,任务清单!$H$3:$H{row},"{s}"),"")')

# kanban block 142..149
KAN = 142
ws_calc.cell(KAN - 1, 1).value = "看板数据"
for i in range(14):
    row = KAN + i
    ws_calc.cell(row, 1).value = i + 1
    for j, s in enumerate(STAT):
        col = 2 + j
        L = get_column_letter(col)
        m = f'MATCH({i + 1},${L}$3:${L}$138,0)'
        ws_calc.cell(row, col).value = (
            f'=IFERROR(INDEX(任务清单!$E$3:$E$138,{m})&CHAR(10)&"〔"&'
            f'INDEX(任务清单!$B$3:$B$138,{m})&" · "&'
            f'INDEX(任务清单!$C$3:$C$138,{m})&"〕","")')

# object stats
OBJ = 158
objs = []
for t in tasks:
    if t[0] not in objs:
        objs.append(t[0])
ws_calc.cell(OBJ - 2, 1).value = "对象统计"
for i in range(4):
    ws_calc.cell(OBJ - 1, 1 + i).value = ["对象", "任务数", "已完成", "完成率"][i]
for i, o in enumerate(objs):
    row = OBJ + i
    ws_calc.cell(row, 1).value = o
    ws_calc.cell(row, 2).value = f'=COUNTIF(任务清单!$B$3:$B$138,$A{row})'
    ws_calc.cell(row, 3).value = f'=COUNTIFS(任务清单!$B$3:$B$138,$A{row},任务清单!$H$3:$H$138,"已完成")'
    ws_calc.cell(row, 4).value = f'=IFERROR($C{row}/$B{row},0)'

# month stats
MON = OBJ + len(objs) + 3
ws_calc.cell(MON - 2, 1).value = "月度统计"
for i in range(4):
    ws_calc.cell(MON - 1, 1 + i).value = ["月份", "计划任务", "已完成", "完成率"][i]
for m in range(1, 13):
    row = MON + m - 1
    ws_calc.cell(row, 1).value = m
    ws_calc.cell(row, 2).value = f'=COUNTIF(任务清单!$D$3:$D$138,$A{row})'
    ws_calc.cell(row, 3).value = f'=COUNTIFS(任务清单!$D$3:$D$138,$A{row},任务清单!$H$3:$H$138,"已完成")'
    ws_calc.cell(row, 4).value = f'=IFERROR($C{row}/$B{row},0)'

# group stats
GRP = MON + 12 + 2
grps = []
for t in tasks:
    if t[1] not in grps:
        grps.append(t[1])
ws_calc.cell(GRP - 2, 1).value = "职能组统计"
for i in range(4):
    ws_calc.cell(GRP - 1, 1 + i).value = ["职能组", "任务数", "已完成", "完成率"][i]
for i, g in enumerate(grps):
    row = GRP + i
    ws_calc.cell(row, 1).value = g
    ws_calc.cell(row, 2).value = f'=COUNTIF(任务清单!$C$3:$C$138,$A{row})'
    ws_calc.cell(row, 3).value = f'=COUNTIFS(任务清单!$C$3:$C$138,$A{row},任务清单!$H$3:$H$138,"已完成")'
    ws_calc.cell(row, 4).value = f'=IFERROR($C{row}/$B{row},0)'

# status stats
ST = GRP + len(grps) + 2
ws_calc.cell(ST - 2, 1).value = "状态统计"
ws_calc.cell(ST - 1, 1).value = "状态"
ws_calc.cell(ST - 1, 2).value = "任务数"
for i, s in enumerate(STAT):
    row = ST + i
    ws_calc.cell(row, 1).value = s
    ws_calc.cell(row, 2).value = f'=COUNTIF(任务清单!$H$3:$H$138,$A{row})'

# kanban counts
KC = ST + 4 + 2
ws_calc.cell(KC - 2, 1).value = "看板计数"
ws_calc.cell(KC - 1, 1).value = "状态"
ws_calc.cell(KC - 1, 2).value = "本月数"
for i, s in enumerate(STAT):
    row = KC + i
    ws_calc.cell(row, 1).value = s
    ws_calc.cell(row, 2).value = (
        f'=COUNTIFS(任务清单!$D$3:$D$138,参数!$B$3,任务清单!$H$3:$H$138,$A{row})')

# ------------------------------------------------------------------ 看板
ws = ws_dash
ws.sheet_properties.tabColor = "2F5D3A"
ws.sheet_view.showGridLines = False
ws.column_dimensions["A"].width = 2.6
for c in range(2, 14):
    ws.column_dimensions[get_column_letter(c)].width = 11.4
ws.column_dimensions["N"].width = 2.6
ws.sheet_view.zoomScale = 90

band(ws, 1, 14, "SNM 闭环双侧 A 版 · 2027 研发任务管理器",
     "A 版工程样机 ｜ 2027.01 — 2027.12 ｜ 研发任务 136 项 · 验收 15 项 ｜ 每改一项状态，看板即刷新", 44)
ws.row_dimensions[3].height = 10

# KPI cards
cards = [
    (2, "任务总数", '=COUNTA(任务清单!$A$3:$A$138)', "研发任务 · 12 个月", INK),
    (4, "已完成", '=COUNTIF(任务清单!$H$3:$H$138,"已完成")',
     '="阻塞 "&COUNTIF(任务清单!$H$3:$H$138,"阻塞")&" 项 · 进行中 "&COUNTIF(任务清单!$H$3:$H$138,"进行中")&" 项"', GREEN),
    (6, "完成率", '=IFERROR(COUNTIF(任务清单!$H$3:$H$138,"已完成")/COUNTA(任务清单!$A$3:$A$138),"")',
     "按任务数统计", GREEN),
    (8, "当前月任务", "=COUNTIF(任务清单!$D$3:$D$138,参数!$B$3)",
     '="计划月 "&TEXT(参数!$B$3,"0月")&" · 含里程碑月"', INK),
    (10, "A 版验收", '=COUNTIF(里程碑与验收!$G$7:$G$21,"已完成")&" / "&COUNTA(里程碑与验收!$C$7:$C$21)',
     "验收项完成情况", BLUE),
    (12, "风险项", '=COUNTA(风险与对策!$B$3:$B$12)', "高风险 3 项 · 中风险 6 项", RED),
]
for c0, label, formula, sub, color in cards:
    put(ws, (4, c0, 4, c0 + 1), label, size=9, color=MUTED, bg=WHITE, bcolor=LINE)
    put(ws, (5, c0, 5, c0 + 1), formula, size=23, bold=True, color=color, bg=WHITE,
        bcolor=LINE, numfmt="0%" if label == "完成率" else "General")
    put(ws, (6, c0, 6, c0 + 1), sub, size=8, color=MUTED, bg=WHITE, bcolor=LINE)
    if label == "完成率":
        ws.cell(5, c0).number_format = "0%"
ws.row_dimensions[4].height = 17
ws.row_dimensions[5].height = 38
ws.row_dimensions[6].height = 17

section(ws, 8, 2, 6, "① 任务状态分布")
section(ws, 8, 8, 14, "② 对象进度：计划任务 vs 已完成")
for r in range(9, 23):
    ws.row_dimensions[r].height = 15

donut = DoughnutChart()
donut.holeSize = 55
data = Reference(ws_calc, min_col=2, min_row=ST, max_row=ST + 3)
cats = Reference(ws_calc, min_col=1, min_row=ST, max_row=ST + 3)
donut.add_data(data, titles_from_data=False)
donut.set_categories(cats)
donut.legend.position = "r"
colors = [GREY_L, BLUE_L, RED_L, "C6E0B4"]
for i, c in enumerate(colors):
    pt = DataPoint(idx=i)
    pt.graphicalProperties = GraphicalProperties(solidFill=c)
    pt.graphicalProperties.line.solidFill = WHITE
    donut.series[0].data_points.append(pt)
donut.dataLabels = DataLabelList()
donut.dataLabels.showVal = False
donut.dataLabels.showPercent = True
donut.dataLabels.showCatName = False
donut.dataLabels.showSerName = False
donut.dataLabels.showLegendKey = False
ws.add_chart(donut, "B9")

bar = BarChart()
bar.type = "bar"
bar.grouping = "clustered"
bar.gapWidth = 55
d1 = Reference(ws_calc, min_col=2, min_row=OBJ - 1, max_row=OBJ + len(objs) - 1)
d2 = Reference(ws_calc, min_col=3, min_row=OBJ - 1, max_row=OBJ + len(objs) - 1)
cats2 = Reference(ws_calc, min_col=1, min_row=OBJ, max_row=OBJ + len(objs) - 1)
bar.add_data(d1, titles_from_data=True)
bar.add_data(d2, titles_from_data=True)
bar.set_categories(cats2)
bar.series[0].graphicalProperties = GraphicalProperties(solidFill="A9C7A0")
bar.series[1].graphicalProperties = GraphicalProperties(solidFill=GREEN)
bar.legend.position = "b"
bar.y_axis.majorGridlines = None
bar.x_axis.majorGridlines = None
bar.y_axis.delete = False
bar.height = 7.4
bar.width = 14.4
ws.add_chart(bar, "H9")

# monthly chart
section(ws, 24, 2, 14, "③ 月度节奏：每月计划任务 / 已完成")
for r in range(25, 39):
    ws.row_dimensions[r].height = 15
col = BarChart()
col.type = "col"
col.grouping = "clustered"
col.gapWidth = 40
c1 = Reference(ws_calc, min_col=2, min_row=MON - 1, max_row=MON + 11)
c2 = Reference(ws_calc, min_col=3, min_row=MON - 1, max_row=MON + 11)
cats3 = Reference(ws_calc, min_col=1, min_row=MON, max_row=MON + 11)
col.add_data(c1, titles_from_data=True)
col.add_data(c2, titles_from_data=True)
col.set_categories(cats3)
col.series[0].graphicalProperties = GraphicalProperties(solidFill="C9DBBF")
col.series[1].graphicalProperties = GraphicalProperties(solidFill=GREEN)
col.legend.position = "t"
col.x_axis.number_format = '0"月"'
col.height = 7.6
col.width = 24.6
ws.add_chart(col, "B25")

# kanban
section(ws, 40, 2, 8, "④ 本月作战看板（每列最多 14 项）")
put(ws, (40, 10, 40, 10), "当前月", size=9, bold=True, color=MUTED, bd=False, halign="right")
put(ws, (40, 11, 40, 12), 1, size=11, bold=True, color=DARK, bg="FFF7DC",
    halign="center", numfmt="0月")
ws.cell(40, 11).value = "=参数!$B$3"
ws.row_dimensions[40].height = 26

head_fill = [(GREY_L, "595959"), (BLUE_L, "1F4E79"), (RED_L, "9C0006"), ("D8EAD0", "375623")]
for i, s in enumerate(STAT):
    c0 = 2 + i * 3
    put(ws, (42, c0, 42, c0 + 2),
        f'="{s} · "&计算!$B${KC + i}&" 项"', size=10, bold=True,
        color=head_fill[i][1], bg=head_fill[i][0], halign="center",
        bcolor=head_fill[i][0])
ws.row_dimensions[42].height = 26

for i in range(14):
    r = 43 + i
    for j in range(4):
        c0 = 2 + j * 3
        put(ws, (r, c0, r, c0 + 2), f"=计算!${get_column_letter(2 + j)}${KAN + i}",
            size=8.5, bg=WHITE, wrap=True, valign="center", indent=0)
    ws.row_dimensions[r].height = 34

# milestones
section(ws, 58, 2, 14, "⑤ 季度里程碑")
cards_m = [(2, 3), (5, 4), (8, 5), (11, 6)]
for c0, mrow in cards_m:
    src_row = mrow
    put(ws, (59, c0, 59, c0 + 2), f"=里程碑与验收!$C${src_row}", size=9.5, bold=True,
        bg=WHITE, wrap=True)
    put(ws, (60, c0, 60, c0 + 2),
        f'=里程碑与验收!$D${src_row}&" ｜ 状态："&IF(里程碑与验收!$G${src_row}="","未开始",里程碑与验收!$G${src_row})',
        size=8.5, color=MUTED, bg=WHITE)
    put(ws, (61, c0, 61, c0 + 2), f"=里程碑与验收!$F${src_row}", size=8, color=MUTED,
        bg=WHITE, wrap=True)
ws.row_dimensions[59].height = 30
ws.row_dimensions[60].height = 17
ws.row_dimensions[61].height = 22
for rng in ["B60:D60", "E60:G60", "H60:J60", "K60:M60"]:
    ws.conditional_formatting.add(rng, FormulaRule(
        formula=[f'ISNUMBER(SEARCH("已完成",{rng.split(":")[0]}))'],
        fill=fill("E2EFDA"), font=Font(name=F, size=8.5, bold=True, color="375623")))

put(ws, (63, 2, 63, 14),
    '="A 版验收：已完成 "&COUNTIF(里程碑与验收!$G$7:$G$21,"已完成")&" / "&COUNTA(里程碑与验收!$C$7:$C$21)&" 项 ｜ 完成率 "&TEXT(IFERROR(COUNTIF(里程碑与验收!$G$7:$G$21,"已完成")/COUNTA(里程碑与验收!$C$7:$C$21),0),"0%")&" ｜ 详见「里程碑与验收」页"',
    size=9, color=DARK, bg=GREEN_L, bd=False, indent=1)
ws.row_dimensions[63].height = 24

# ------------------------------------------------------------------ 甘特图
ws = ws_gantt
ws.sheet_properties.tabColor = "70AD47"
ws.sheet_view.showGridLines = False
band(ws, 1, 15, "A 版 2027 年度甘特图 · 19 个工作包 × 12 个月",
     "颜色 = 当月阶段 ｜ ★ = 关键里程碑 ｜ 当前月自动高亮", 40)

ws.column_dimensions["A"].width = 15
ws.column_dimensions["B"].width = 22
ws.column_dimensions["C"].width = 15
for c in range(4, 16):
    ws.column_dimensions[get_column_letter(c)].width = 5.4

put(ws, (3, 1, 3, 1), "图例", size=9, bold=True, bd=False, color=MUTED)
legend = [("设计", "DEEBF7", "1F4E79"), ("开发", AMBER_L, "7F6000"),
          ("验证", "E2EFDA", "375623"), ("冻结", PURPLE_L, "3F3151")]
for i, (t, bg_, fg_) in enumerate(legend):
    put(ws, (3, 2 + i, 3, 2 + i), t, size=8.5, bold=True, color=fg_, bg=bg_, halign="center")
put(ws, (3, 6, 3, 7), "★ 关键里程碑", size=8.5, bold=True, color="9C0006", halign="center", bd=False)

hdr = ["对象", "工作包", "职能组"] + list(range(1, 13))
for i, h in enumerate(hdr, start=1):
    put(ws, (4, i, 4, i), h, size=9.5, bold=True, color=WHITE, bg=DARK, halign="center",
        bcolor=DARK, numfmt='0"月"' if isinstance(h, int) else None)
ws.row_dimensions[4].height = 24

obj_rows = {}
for i in range(3, 22):
    obj = ov.cell(i, 1).value
    obj_rows.setdefault(obj, []).append(i)

row = 5
for i in range(3, 22):
    obj, pkg, grp = ov.cell(i, 1).value, ov.cell(i, 2).value, ov.cell(i, 3).value
    put(ws, (row, 2, row, 2), pkg, size=9.5, bg=WHITE)
    put(ws, (row, 3, row, 3), grp, size=8.5, color=MUTED, bg=WHITE)
    for m in range(12):
        v = ov.cell(i, 5 + m).value or ""
        put(ws, (row, 4 + m, row, 4 + m), v, size=8.5, halign="center", bg=WHITE)
    ws.row_dimensions[row].height = 25
    row += 1

row = 5
for obj, rows_ in obj_rows.items():
    put(ws, (row, 1, row + len(rows_) - 1, 1), obj, size=9, bold=True, bg=GREEN_L, wrap=True)
    for k in range(len(rows_)):
        ws.cell(row + k, 2).border = Border(left=side("C8D8BF"), right=side(LINE),
                                            top=side(LINE), bottom=side(LINE))
    row += len(rows_)

rng = "D5:O23"
ws.conditional_formatting.add(rng, FormulaRule(
    formula=['ISNUMBER(SEARCH("★",D5))'], fill=fill("F4CCCC"),
    font=Font(name=F, size=8.5, bold=True, color="9C0006"), border=border("9C0006"), stopIfTrue=True))
for key, bg_, fg_ in [("设计", "DEEBF7", "1F4E79"), ("开发", AMBER_L, "7F6000"),
                      ("验证", "E2EFDA", "375623"), ("冻结", PURPLE_L, "3F3151")]:
    ws.conditional_formatting.add(rng, FormulaRule(
        formula=[f'ISNUMBER(SEARCH("{key}",D5))'], fill=fill(bg_),
        font=Font(name=F, size=8.5, color=fg_), stopIfTrue=True))
ws.freeze_panes = "D5"
ws.conditional_formatting.add("D4:O4", FormulaRule(
    formula=['D4=参数!$B$3'], fill=fill("FFF7DC"),
    font=Font(name=F, size=9.5, bold=True, color="9C6500"), stopIfTrue=True))

# object completion summary
section(ws, 26, 1, 5, "对象任务完成情况")
for i, h in enumerate(["对象", "任务数", "已完成", "完成率"], start=1):
    put(ws, (27, i, 27, i), h, size=9.5, bold=True, color=WHITE, bg="7FA06E", halign="center", bcolor="7FA06E")
put(ws, (27, 4, 27, 5), None, size=9.5, bold=True, color=WHITE, bg="7FA06E", halign="center", bcolor="7FA06E")
for i, o in enumerate(objs):
    r = 28 + i
    put(ws, (r, 1, r, 1), o, size=9.5, bg=WHITE)
    put(ws, (r, 2, r, 2), f"=计算!$B${OBJ + i}", size=9, bg=WHITE, halign="center")
    put(ws, (r, 3, r, 3), f"=计算!$C${OBJ + i}", size=9, bg=WHITE, halign="center")
    put(ws, (r, 4, r, 5), f"=计算!$D${OBJ + i}", size=9, bg=WHITE, halign="center", numfmt="0%")
    ws.row_dimensions[r].height = 24
ws.conditional_formatting.add(f"D28:D{27 + len(objs)}",
                              DataBarRule(start_type="num", start_value=0, end_type="num",
                                          end_value=1, color="70AD47", showValue=True))
put(ws, (38, 1, 38, 5), "说明：完成率 = 该对象已标记「已完成」的任务 / 该对象任务数；甘特条颜色为计划阶段，不代表实际进度。",
    size=8.5, color=MUTED, bd=False, wrap=True)

# ------------------------------------------------------------------ 里程碑与验收
ws = ws_mile
ws.sheet_properties.tabColor = "2E75B6"
ws.sheet_view.showGridLines = False
band(ws, 1, 11, "里程碑与 A 版验收　｜　状态列可下拉，完成率自动计算", None, 38)
widths = [6, 15, 26, 12, 46, 22, 11, 22]
for i, w in enumerate(widths, start=1):
    ws.column_dimensions[get_column_letter(i)].width = w
ws.column_dimensions["I"].width = 3
ws.column_dimensions["J"].width = 17
ws.column_dimensions["K"].width = 11
heads = ["序号", "类别", "事项", "时点", "判定标准 / 验收标准", "交付物", "状态", "备注"]
for i, h in enumerate(heads, start=1):
    put(ws, (2, i, 2, i), h, size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)
ws.row_dimensions[2].height = 26

for idx, m in enumerate(miles):
    r = 3 + idx
    put(ws, (r, 1, r, 1), idx + 1, size=9, color=MUTED, halign="center")
    put(ws, (r, 2, r, 2), m[0], size=9, color="1F4E79" if "里程碑" in str(m[0]) else MUTED)
    put(ws, (r, 3, r, 3), m[1], size=9.5, bold="里程碑" in str(m[0]))
    put(ws, (r, 4, r, 4), m[2], size=9, halign="center")
    put(ws, (r, 5, r, 5), m[3], size=9, wrap=True)
    put(ws, (r, 6, r, 6), m[4], size=9, wrap=True)
    put(ws, (r, 7, r, 7), m[5] if m[5] else "未开始", size=9, bold=True, halign="center")
    put(ws, (r, 8, r, 8), m[6], size=8.5, color=MUTED, wrap=True)
    ws.row_dimensions[r].height = 34

dv_accept = DataValidation(type="list", formula1='"未开始,进行中,已完成,风险"', allow_blank=False,
                           error="请选择：未开始 / 进行中 / 已完成 / 风险")
ws_mile.add_data_validation(dv_accept)
dv_accept.add("G3:G21")
for val, bg_, fg_ in [("已完成", "E2EFDA", "375623"), ("进行中", BLUE_L, "1F4E79"),
                      ("风险", RED_L, "9C0006"), ("未开始", "ECEEEA", "6B6B6B")]:
    ws_mile.conditional_formatting.add("G3:G21", FormulaRule(
        formula=[f'$G3="{val}"'], fill=fill(bg_), font=Font(name=F, size=9, bold=True, color=fg_)))
ws_mile.conditional_formatting.add("C3:F21", FormulaRule(
    formula=['$G3="已完成"'], fill=fill("F6FAF3")))

# stats block
put(ws, (2, 10, 2, 11), "验收进度", size=9, bold=True, color=WHITE, bg="7FA06E",
    halign="center", bcolor="7FA06E")
put(ws, (3, 10, 3, 10), "统计项", size=9, bold=True, color=DARK, bg=GREEN_L, halign="center")
put(ws, (3, 11, 3, 11), "值", size=9, bold=True, color=DARK, bg=GREEN_L, halign="center")
stats = [
    ("A 版验收项总数", '=COUNTA($C$7:$C$21)', "0"),
    ("已完成项数", '=COUNTIF($G$7:$G$21,"已完成")', "0"),
    ("完成率", '=IFERROR($K$5/$K$4,0)', "0%"),
    ("里程碑完成", '=COUNTIF($G$3:$G$6,"已完成")&" / "&COUNTA($C$3:$C$6)', "General"),
]
for i, (lab, f_, nf) in enumerate(stats):
    r = 4 + i
    put(ws, (r, 10, r, 10), lab, size=9, bg=WHITE)
    put(ws, (r, 11, r, 11), f_, size=11, bold=True, color=DARK, bg=WHITE, halign="center", numfmt=nf)
ws.freeze_panes = "A3"
ws.row_dimensions[2].height = 22
for r in range(4, 8):
    ws.row_dimensions[r].height = 26

# ------------------------------------------------------------------ 配件跟踪
ws = ws_part
ws.sheet_properties.tabColor = "BF8F00"
ws.sheet_view.showGridLines = False
band(ws, 1, 11, "配件与外购件跟踪 · 25 项　｜　打样 → 到货 → 验证 → 齐套　｜　长周期件 2 月先下单", None, 38)
widths = [6, 24, 14, 11, 26, 11, 10, 10, 11, 26, 11]
for i, w in enumerate(widths, start=1):
    ws.column_dimensions[get_column_letter(i)].width = w
heads = ["序号", "配件 / 外购件", "所属模块", "自制/外购", "关键规格要求", "打样/下单",
         "到货", "验证", "A 版齐套", "备注", "状态"]
for i, h in enumerate(heads, start=1):
    put(ws, (2, i, 2, i), h, size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)
ws.row_dimensions[2].height = 26
for idx, p in enumerate(parts):
    r = 3 + idx
    put(ws, (r, 1, r, 1), idx + 1, size=9, color=MUTED, halign="center")
    put(ws, (r, 2, r, 2), p[0], size=9.5)
    put(ws, (r, 3, r, 3), p[1], size=9, color=MUTED)
    put(ws, (r, 4, r, 4), p[2], size=9, halign="center")
    put(ws, (r, 5, r, 5), p[3], size=8.5, color=MUTED, wrap=True)
    for j in range(4):
        put(ws, (r, 6 + j, r, 6 + j), p[4 + j], size=9, halign="center")
    put(ws, (r, 10, r, 10), p[8], size=8.5, color=MUTED, wrap=True)
    put(ws, (r, 11, r, 11), "未启动", size=9, bold=True, halign="center")
    ws.row_dimensions[r].height = 30
dv_part = DataValidation(type="list", formula1='"未启动,询价中,已下单,到货中,验证中,已齐套,风险"',
                         allow_blank=False)
dv_part.showErrorMessage = True
ws_part.add_data_validation(dv_part)
dv_part.add("K3:K27")
for val, bg_, fg_ in [("已齐套", "E2EFDA", "375623"), ("验证中", BLUE_L, "1F4E79"),
                      ("风险", RED_L, "9C0006"), ("未启动", GREY_L, "595959")]:
    ws_part.conditional_formatting.add("K3:K27", FormulaRule(
        formula=[f'$K3="{val}"'], fill=fill(bg_), font=Font(name=F, size=9, bold=True, color=fg_)))
ws_part.freeze_panes = "C3"
ws_part.auto_filter.ref = "A2:K27"

# ------------------------------------------------------------------ 风险
ws = ws_risk
ws.sheet_properties.tabColor = "C00000"
ws.sheet_view.showGridLines = False
band(ws, 1, 9, "主要风险与对策　｜　等级与状态按颜色识别", None, 38)
widths = [6, 28, 24, 8, 50, 16, 19, 22, 10]
for i, w in enumerate(widths, start=1):
    ws.column_dimensions[get_column_letter(i)].width = w
heads = ["序号", "风险", "可能后果", "等级", "应对措施", "责任组", "关键时点", "备注", "状态"]
for i, h in enumerate(heads, start=1):
    put(ws, (2, i, 2, i), h, size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)
ws.row_dimensions[2].height = 26
for idx, rk in enumerate(risks):
    r = 3 + idx
    put(ws, (r, 1, r, 1), idx + 1, size=9, color=MUTED, halign="center")
    put(ws, (r, 2, r, 2), rk[0], size=9.5, wrap=True)
    put(ws, (r, 3, r, 3), rk[1], size=9, color=MUTED, wrap=True)
    put(ws, (r, 4, r, 4), rk[2], size=10, bold=True, halign="center")
    put(ws, (r, 5, r, 5), rk[3], size=9, wrap=True)
    put(ws, (r, 6, r, 6), rk[4], size=9, color=MUTED, wrap=True)
    put(ws, (r, 7, r, 7), rk[5], size=9, halign="center", wrap=True)
    put(ws, (r, 8, r, 8), rk[6], size=8.5, color=MUTED, wrap=True)
    put(ws, (r, 9, r, 9), "监控中", size=9, bold=True, halign="center")
    ws.row_dimensions[r].height = 46
ws.conditional_formatting.add("D3:D12", FormulaRule(
    formula=['$D3="高"'], fill=fill(RED_L), font=Font(name=F, size=10, bold=True, color="9C0006")))
ws.conditional_formatting.add("D3:D12", FormulaRule(
    formula=['$D3="中"'], fill=fill(AMBER_L), font=Font(name=F, size=10, bold=True, color="9C6500")))
ws.conditional_formatting.add("D3:D12", FormulaRule(
    formula=['$D3="低"'], fill=fill(GREY_L), font=Font(name=F, size=10, bold=True, color="595959")))
dv_risk = DataValidation(type="list", formula1='"监控中,已触发,已关闭"', allow_blank=False)
dv_risk.showErrorMessage = True
ws_risk.add_data_validation(dv_risk)
dv_risk.add("I3:I12")
ws_risk.conditional_formatting.add("I3:I12", FormulaRule(
    formula=['$I3="已触发"'], fill=fill(RED_L), font=Font(name=F, size=9, bold=True, color="9C0006")))
ws_risk.conditional_formatting.add("I3:I12", FormulaRule(
    formula=['$I3="已关闭"'], fill=fill("E2EFDA"), font=Font(name=F, size=9, bold=True, color="375623")))
ws_risk.freeze_panes = "C3"

# ------------------------------------------------------------------ 职能组月度
ws = ws_grp
ws.sheet_properties.tabColor = "6B5B95"
ws.sheet_view.showGridLines = False
band(ws, 1, 13, "职能组月度重点　｜　与任务清单同口径，用于组内对齐", None, 38)
ws.column_dimensions["A"].width = 20
for c in range(2, 14):
    ws.column_dimensions[get_column_letter(c)].width = 13
put(ws, (2, 1, 2, 1), "职能组", size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)
for m in range(1, 13):
    put(ws, (2, 1 + m, 2, 1 + m), f"{m}月", size=9.5, bold=True, color=WHITE, bg=DARK,
        halign="center", bcolor=DARK)
ws.row_dimensions[2].height = 26
for idx, g in enumerate(groups):
    r = 3 + idx
    for j, v in enumerate(g):
        put(ws, (r, 1 + j, r, 1 + j), v, size=8.5 if j else 9.5,
            bold=(j == 0), bg=GREEN_L if j == 0 else WHITE,
            halign="left" if j == 0 else "center", wrap=True)
    ws.row_dimensions[r].height = 34
ws.freeze_panes = "B3"

# ------------------------------------------------------------------ 说明与边界
ws = ws_note
ws.sheet_properties.tabColor = "A6A6A6"
ws.sheet_view.showGridLines = False
band(ws, 1, 2, "使用指南 · 说明与边界", None, 38)
ws.column_dimensions["A"].width = 22
ws.column_dimensions["B"].width = 108
put(ws, (2, 1, 2, 1), "项目", size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)
put(ws, (2, 2, 2, 2), "内容", size=9.5, bold=True, color=WHITE, bg=DARK, halign="center", bcolor=DARK)

guide = [
    ("怎么用（1）", "每周在「任务清单」把对应任务的状态改为 进行中 / 阻塞 / 完成，填上负责人与完成日期；看板、甘特图统计自动刷新。"),
    ("怎么用（2）", "看板看哪个月，改「进度看板」右上角的「当前月」（也可在「参数」页改）；看板四列即为该月的任务池。"),
    ("状态口径", "未开始＝尚未启动；进行中＝在办；阻塞＝因依赖、来料、批件等卡住；已完成＝交付物已交且通过评审。"),
    ("进度怎么算", "完成率 = 状态为「已完成」的任务数 ÷ 任务总数（136 项）；验收完成率单独按 15 项 A 版验收项计算。"),
    ("看板怎么读", "四列按状态铺开当月任务，卡片第二行是「对象 · 职能组」；列头数字随状态实时变化。"),
    ("表去哪儿了", "原「月度总览」已升级为「甘特图」，同一份排期看得更直观；「分组明细」已拆成逐条可跟踪的「任务清单」。"),
    ("甘特图怎么读", "颜色是计划阶段（设计/开发/验证/冻结），★ 为关键里程碑月；当前月列自动高亮，表格下方是各对象完成率。"),
    ("配件与风险", "「配件跟踪」按打样→到货→验证→齐套 四段跟踪，长周期件 2 月必须先下单；「风险与对策」可标记 已触发/已关闭。"),
    ("边界提醒", "本工作簿只跟踪 2027 年 A 版工程样机计划，不含注册检验、正式灭菌确认、临床试验与 MRI 条件安全研究（均列入 2028）。"),
]
r = 3
for k, v in guide:
    put(ws, (r, 1, r, 1), k, size=9, bold=True, bg=GREEN_L, wrap=True)
    put(ws, (r, 2, r, 2), v, size=9, bg=WHITE, wrap=True)
    ws.row_dimensions[r].height = 42
    r += 1

r += 1
put(ws, (r, 1, r, 2), "项目边界（摘自原计划）", size=10, bold=True, color=DARK, bg=GREEN_L, bd=True)
r += 1
override = {
    "三张进度表怎么看": "「甘特图」看 12 个月时间铺排；「任务清单」看每个对象每月具体做什么；「职能组月度」看各组每月重点。三张表口径一致，数字互相对得上。",
    "配件怎么看": "「配件跟踪」列出 25 项配件的打样、到货、验证、A 版齐套月份，长周期件 2 月必须先下单。",
}
for i in range(4, 27):
    k = note_s.cell(i, 1).value
    v = override.get(k, note_s.cell(i, 2).value)
    if k is None:
        continue
    put(ws, (r, 1, r, 1), k, size=9, bold=True, bg=WHITE, wrap=True)
    put(ws, (r, 2, r, 2), v, size=9, bg=WHITE, wrap=True)
    ws.row_dimensions[r].height = 34 if len(str(v)) < 70 else 46
    r += 1

for _ws in wb.worksheets:
    for _dv in _ws.data_validations.dataValidation:
        _dv.showErrorMessage = True
        if not _dv.error:
            _dv.error = "请从下拉列表中选择有效值"
            _dv.errorTitle = "输入无效"
wb.save(OUT)
print("saved", OUT, "sheets:", wb.sheetnames)
