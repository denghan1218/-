#!/usr/bin/env python3
"""把数据注入模板，生成最终的单文件网页。

源文件（进仓库）：
  web/template.html   页面模板（数据占位符 /*__DATA__*/{}，脚本占位符 /*__APP__*/）
  web/data.json       从 Excel 提取的任务数据
  web/app.js          应用逻辑（登录、权限、看板、甘特、本月、记录）

生成物（不进仓库）：
  枫翎SNM研发任务管理器.html

用法：
  python3 build_web.py                    # 生成到默认位置
  python3 build_web.py -o dist/index.html # 生成到指定路径
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
PLACEHOLDER = "/*__DATA__*/{}"
APP_PLACEHOLDER = "/*__APP__*/"


def build(out_path: pathlib.Path) -> pathlib.Path:
    tpl = (ROOT / "web" / "template.html").read_text(encoding="utf-8")
    if PLACEHOLDER not in tpl:
        sys.exit(f"模板里找不到数据占位符 {PLACEHOLDER}")
    app = (ROOT / "web" / "app.js").read_text(encoding="utf-8").strip()
    if APP_PLACEHOLDER not in tpl:
        sys.exit(f"模板里找不到脚本占位符 {APP_PLACEHOLDER}")
    if not app:
        sys.exit("web/app.js 是空的")
    data = (ROOT / "web" / "data.json").read_text(encoding="utf-8").strip()
    if not data:
        sys.exit("web/data.json 是空的")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    html = tpl.replace(APP_PLACEHOLDER, app).replace(PLACEHOLDER, data)
    out_path.write_text(html, encoding="utf-8")
    return out_path


if __name__ == "__main__":
    argv = sys.argv[1:]
    target = ROOT / "枫翎SNM研发任务管理器.html"
    if argv[:1] == ["-o"] and len(argv) > 1:
        target = pathlib.Path(argv[1])
        if not target.is_absolute():
            target = ROOT / target
    out = build(target)
    # 同步一份到仓库根目录，供 GitHub Pages 直接发布（main / root）
    pages = ROOT / "index.html"
    if pages.resolve() != out.resolve():
        pages.write_text(out.read_text(encoding="utf-8"), encoding="utf-8")
        print("已同步", pages)
    print("已生成", out)
