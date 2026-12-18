# A made-up 15-page architecture document with many tables, in fonts a Mac does not have (Calibri · Consolas — the editor says
# 「문서 글꼴이 설치되어 있지 않습니다」 and uses metric twins), for the doc panel scroll test (e2e/tests/feature/doc-panel-scroll.spec.js,
# change doc-panel-scroll-flicker). The company (가나정밀) and the people are made up.
#   python3 e2e/fixtures/long-tables-doc.py  → e2e/fixtures/long-tables-doc.docx
import os
from docx import Document
from docx.shared import Pt
from docx.oxml.ns import qn

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'long-tables-doc.docx')


def font(run_or_style, name, east='맑은 고딕'):
    f = run_or_style.font
    f.name = name
    rpr = run_or_style.element.get_or_add_rPr()
    rfonts = rpr.find(qn('w:rFonts'))
    if rfonts is None:
        rfonts = rpr.makeelement(qn('w:rFonts'), {})
        rpr.append(rfonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:cs'):
        rfonts.set(qn(k), name)
    rfonts.set(qn('w:eastAsia'), east)


doc = Document()
normal = doc.styles['Normal']
font(normal, 'Calibri')
normal.font.size = Pt(10.5)
for s in ('Heading 1', 'Heading 2'):
    font(doc.styles[s], 'Calibri')

doc.add_heading('가나정밀 스마트 공장 데이터 연동 아키텍처 설계서', 0)
doc.add_paragraph('작성: 윤가람 · 검토: 정하윤 · 판 1.3 — 이 문서는 시험용으로 지어낸 내용입니다.')

AREAS = ['설비 수집', '품질 검사', '공정 계획', '자재 흐름', '에너지', '보전', '출하', '원가']
STANDARDS = ['OPC UA', 'MQTT 5', 'ISA-95', 'OpenAPI 3.1', 'JSON Schema', 'OAuth 2.0', 'CloudEvents', 'Parquet']
ROLES = ['수집 게이트웨이', '이벤트 버스', '정합성 검사기', '질의 서비스', '대시보드', '경보 처리기', '보관 계층', '권한 서버']

for ch in range(1, 9):
    doc.add_heading(f'{ch}. {AREAS[ch - 1]} 영역 설계', 1)
    doc.add_paragraph(
        f'{AREAS[ch - 1]} 영역은 현장 설비에서 나온 값을 표준 형식으로 바꾸어 이벤트 버스에 싣고, 정합성 검사를 거쳐 보관 계층과 '
        '질의 서비스로 보낸다. 각 구성 요소는 서로의 내부를 모르고 계약된 메시지로만 이야기한다. 아래 표는 구성 요소와 표준, 적용 위치를 정리한 것이다.')
    t = doc.add_table(rows=1, cols=3)
    t.style = 'Table Grid'
    for c, h in zip(t.rows[0].cells, ['구성 요소', '표준', '적용 위치']):
        c.text = h
    for i in range(14):
        r = t.add_row().cells
        r[0].text = f'{ROLES[(i + ch) % 8]} {i + 1}'
        r[1].text = STANDARDS[(i * 3 + ch) % 8]
        r[2].text = f'{AREAS[(i + ch) % 8]} 라인 {i % 4 + 1} · 셀 {i + 2}'
    doc.add_heading(f'{ch}.1 처리 규칙', 2)
    for k in range(3):
        doc.add_paragraph(
            f'규칙 {ch}-{k + 1}: 같은 설비에서 같은 시각에 온 값은 한 번만 반영한다. 늦게 온 값은 보관 계층에만 쓰고 경보는 다시 내지 않는다. '
            '단위가 다른 값은 수집 게이트웨이에서 SI 단위로 바꾼다.', style='List Number')
    code = doc.add_paragraph()
    run = code.add_run(f'GET /api/v1/{["equipment", "quality", "plans", "materials", "energy", "maintenance", "shipping", "costs"][ch - 1]}?line=2&from=2026-12-01')
    font(run, 'Consolas')
    t2 = doc.add_table(rows=1, cols=4)
    t2.style = 'Table Grid'
    for c, h in zip(t2.rows[0].cells, ['지표', '목표', '현재', '비고']):
        c.text = h
    for i in range(8):
        r = t2.add_row().cells
        r[0].text = f'{AREAS[ch - 1]} 지표 {i + 1}'
        r[1].text = f'{95 + i % 4}%'
        r[2].text = f'{90 + (i * 7 + ch) % 9}%'
        r[3].text = '주간 점검' if i % 2 else '월간 점검'
    doc.add_page_break()

doc.save(OUT)
print(OUT)
