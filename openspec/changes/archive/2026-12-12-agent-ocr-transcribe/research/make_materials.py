"""비교 조사 자료 만들기 — 글이 그림으로만 든 한국어 PDF 와 짧은 한국어 m4a.

    python make_materials.py <out_dir> [--pages N]

- slides-ko.pdf: 슬라이드 3쪽(기본). 쪽마다 한국어 글을 그림(JPEG)으로 그려 넣고 글자 층은 없다
  (NotebookLM 슬라이드 PDF 처럼 pdftotext 로 꺼낼 글이 없다).
- memo-ko.m4a: macOS `say -v Yuna` → ffmpeg AAC. 내용은 지어낸 회사(가나정밀)의 짧은 음성 메모.
PyMuPDF(fitz)만 쓴다. 회사 · 사람은 지어낸 것이다.
"""
import subprocess
import sys
from pathlib import Path

import pymupdf as fitz  # PyMuPDF

FONT = "/System/Library/Fonts/Supplemental/AppleGothic.ttf"
SLIDES = [
    ("AI 광고 자판기 시스템", ["가나정밀 · 2026 기획안", "발표: 윤가람 (사업기획팀)"]),
    ("시스템 구성", ["입력 노드: 화면 앞 사람 수를 센다", "시스템 처리기: 시간대별 광고를 고른다", "출력 노드: 세로 화면 두 대", "한 대 월 광고비 14,000원"]),
    ("광고 유치 채널", ["지하철 역사 매장", "대학 캠퍼스 편의점", "첫 달 목표: 자판기 30대"]),
]
MEMO = "가나정밀 윤가람입니다. AI 광고 자판기 첫 달 목표는 서른 대이고, 지하철 역사부터 시작합니다."


def slide_jpeg(title: str, lines: list[str], n: int, total: int, dpi: int = 72) -> bytes:
    """글을 그린 한 쪽(1280x720)을 그림으로 굽는다 — 이 그림만 PDF 에 넣어 글자 층이 남지 않게."""
    doc = fitz.open()
    page = doc.new_page(width=1280, height=720)
    page.draw_rect(page.rect, color=None, fill=(0.97, 0.96, 0.93))
    page.draw_rect(fitz.Rect(0, 0, 1280, 120), color=None, fill=(0.13, 0.27, 0.45))
    page.insert_font(fontname="kr", fontfile=FONT)
    page.insert_text((60, 82), title, fontname="kr", fontsize=48, color=(1, 1, 1))
    y = 220
    for line in lines:
        page.insert_text((80, y), "• " + line, fontname="kr", fontsize=36, color=(0.1, 0.1, 0.1))
        y += 80
    page.insert_text((1130, 690), f"{n} / {total}", fontname="kr", fontsize=22, color=(0.4, 0.4, 0.4))
    pix = page.get_pixmap(dpi=dpi)
    return pix.tobytes("jpeg", jpg_quality=82)


def make_pdf(out: Path, pages: int) -> None:
    doc = fitz.open()
    for i in range(pages):
        title, lines = SLIDES[i % len(SLIDES)]
        img = slide_jpeg(title, lines, i + 1, pages, dpi=72 if pages == 3 else 144)
        page = doc.new_page(width=1280, height=720)
        page.insert_image(page.rect, stream=img)
    doc.save(out, deflate=True)


def make_m4a(out: Path) -> None:
    aiff = out.with_suffix(".aiff")
    subprocess.run(["say", "-v", "Yuna", "-o", str(aiff), MEMO], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(aiff), "-ac", "1", "-ar", "22050", "-c:a", "aac", "-b:a", "48k", str(out)], check=True)
    aiff.unlink()


if __name__ == "__main__":
    out_dir = Path(sys.argv[1])
    pages = int(sys.argv[sys.argv.index("--pages") + 1]) if "--pages" in sys.argv else 3
    out_dir.mkdir(parents=True, exist_ok=True)
    make_pdf(out_dir / ("slides-ko.pdf" if pages == 3 else f"slides-ko-{pages}p.pdf"), pages)
    if pages == 3:
        make_m4a(out_dir / "memo-ko.m4a")
    print("ok", sorted(p.name for p in out_dir.iterdir()))
