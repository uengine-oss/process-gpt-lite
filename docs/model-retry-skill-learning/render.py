"""Run under the render lock, after the recorded Playwright test. Offline macOS voice."""
from pathlib import Path
from subprocess import run, check_output
from PIL import Image, ImageDraw, ImageFont

base = Path(__file__).resolve().parents[2] / 'e2e/reports'
recording = next((base / 'model-retry').glob('*/video.webm'))
out = base / 'model-retry-videos'
out.mkdir(exist_ok=True)


def encode(*args):
    run(['ffmpeg', '-loglevel', 'error', '-y', *args[:-1], '-pix_fmt', 'yuv420p',
         '-vcodec', 'libx264', '-threads', '2', '-preset', 'fast', '-movflags', '+faststart', out / args[-1]], check=True)


def panel(n, title, lines):
    im = Image.new('RGB', (600, 900), '#142443')
    d = ImageDraw.Draw(im)
    def line(y, s, size, color='white'):
        font = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', size, index=0)
        d.text((42, y), s, fill=color, font=font)
    line(72, 'PROCESS GPT  /  LITE     +     0' + str(n), 22, '#91dbda')
    line(164, title, 43)
    for i, s in enumerate(lines):
        y = 324 + i * 123
        d.rounded_rectangle((34, y, 560, y + 83), 12, '#263b63')
        line(y + 25, '  ' + str(i + 1) + '    ' + s, 26)
    line(803, '격리 시험   ·   합성 입력과 모의 제공자', 22, '#91dbda')
    im.save(out / 'panel.png')


scenes = [
    ('blocked', '작업의 경계', ['글에서 항목만 추출', '로컬에서 원문 대조', '외부 전달은 매번 동의'],
     '글에서 핵심 문장을 뽑습니다. 첫 답에 원문에 없는 인용이 섞였습니다. 외부 전달에 동의하지 않아 여기서 멈춥니다.'),
    ('pending', '모델을 바꾸는 조건', ['형식 또는 인용 오류', '다음 단계의 권한과 비용 확인', '새 절차로 추출하고 다시 대조'],
     '이번에는 외부 전달을 허용했습니다. 서버가 다음 모델의 권한과 비용 한도를 확인합니다. 하이쿠는 문장별로 나눠서 원문과 일치하는 답을 냈습니다.'),
    ('rejected', '저장 여부는 별도 결정', ['실행과 승인을 따로 처리', '거절하면 스킬 생성 없음', '같은 요청의 중복 처리 차단'],
     '모델 전환을 허용해도 스킬이 바로 생기지는 않습니다. 저장 안 함을 선택하면 이번 절차는 재사용되지 않습니다.'),
    ('saved', '내 스킬로 저장', ['본인만 승인 가능', '입력과 답변은 저장에서 제외', '기존 비공개 스킬 폴더 사용'],
     '다시 실행해 절차를 확인하고 승인합니다. 스킬에는 입력한 글이나 답을 넣지 않고 서버가 적용한 절차만 기록합니다.'),
    ('reused', '다음 글에 적용', ['같은 사용자와 작업 유형', '비공개 원본 일치 확인', '로컬 모델부터 다시 시작'],
     '다른 글을 넣었습니다. 서버는 같은 유형의 승인된 비공개 스킬을 확인한 뒤 첫 시도에 적용합니다. 모의 시험에서는 로컬 모델 한 번으로 끝났습니다.'),
]
encode('-i', recording, '-vf', 'fps=24', 'demo.mp4')
for n, (shot, title, lines, voice) in enumerate(scenes, 1):
    panel(n, title, lines)
    audio = out / 'voice.aiff'
    run(['say', '-v', 'Yuna', '-r', '175', '-o', audio, voice], check=True)
    length = float(check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]))
    encode('-loop', '1', '-i', out / 'panel.png', '-loop', '1', '-i', recording.with_name(shot + '.png'),
           '-i', audio, '-filter_complex', '[1:v]scale=1200:900:force_original_aspect_ratio=decrease,pad=1200:900:(ow-iw)/2:(oh-ih)/2:color=0xf2f5fa[s];[0:v][s]hstack[v]',
           '-map', '[v]', '-map', '2:a', '-af', 'apad', '-t', str(length + 0.6), '-r', '15', '-c:a', 'aac', f'{n}.mp4')
(out / 'parts.txt').write_text(''.join(f"file '{n}.mp4'\n" for n in range(1, len(scenes)+1)))
run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-i', out / 'parts.txt', '-c', 'copy', out / 'explain.mp4'], check=True)
