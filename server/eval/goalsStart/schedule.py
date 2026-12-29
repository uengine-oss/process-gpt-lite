# The schedule that is only in a picture (rooms.mjs: 일정.pptx) → schedule.png. 회사 · 일 · 날짜는 모두 지어낸 것이다.
#   python3 schedule.py <a Korean TrueType font> — only when the picture has to change; the picture itself is kept beside this file
import sys
from datetime import date, timedelta
from PIL import Image, ImageDraw, ImageFont

BARS = [('통합 시험', date(2027, 4, 12), date(2027, 4, 23)), ('사용자 교육', date(2027, 4, 26), date(2027, 5, 7)), ('2공장 확대 적용', date(2027, 5, 10), date(2027, 6, 4))]
W0, WEEK, LEFT, TOP, ROW = date(2027, 4, 5), 112, 260, 120, 74
font = lambda n: ImageFont.truetype(sys.argv[1], n)
im = Image.new('RGB', (LEFT + WEEK * 10 + 30, TOP + ROW * len(BARS) + 40), 'white')
d = ImageDraw.Draw(im)
d.text((24, 20), '2027년 확대 일정 (주 시작일 기준)', font=font(30), fill='#222')
for i in range(11):
    x = LEFT + WEEK * i
    d.line([(x, TOP - 34), (x, TOP + ROW * len(BARS))], fill='#ccc')
    if i < 10: d.text((x + 8, TOP - 34), (W0 + timedelta(weeks=i)).strftime('%-m/%-d'), font=font(22), fill='#444')
for k, (name, a, z) in enumerate(BARS):
    y = TOP + ROW * k
    d.line([(20, y), (im.width - 30, y)], fill='#ddd')
    d.text((24, y + 20), name, font=font(24), fill='#222')
    d.rectangle([LEFT + WEEK * (a - W0).days / 7, y + 18, LEFT + WEEK * ((z - W0).days + 3) / 7, y + ROW - 18], fill='#3b7dd8')
im.save(__file__.replace('.py', '.png'), optimize=True)
