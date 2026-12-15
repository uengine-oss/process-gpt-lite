"""Run under the render lock, after the recorded Playwright test. Offline macOS voice."""
from pathlib import Path
from subprocess import run, check_output
from PIL import Image, ImageDraw, ImageFont

base = Path(__file__).resolve().parents[2] / 'e2e/reports'
recording = next((base / 'model-retry').glob('*F-MR-02*/video.webm'))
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
    ('chat-blocked', '이번 글만 사용', ['기본 채팅에서 계획 수립 선택', '완료 조건이 빠져 검증 실패', '외부 전달 동의가 없으면 중단'],
     '기본 채팅에서 시제품 공개 계획을 요청했습니다. 로컬 모델이 완료 조건을 빠뜨렸습니다. 외부 전달을 허용하지 않아서 여기서 멈춥니다.'),
    ('chat-menu', '이번 답변 방식', ['새 요청을 입력한 뒤 + 메뉴 열기', '계획 수립 선택', '이번 글만 외부 전달 허용'],
     '다시 요청할 때는 더하기 메뉴에서 이번 답변 방식을 엽니다. 계획 수립을 선택하고 이번 글의 외부 전달을 허용합니다.'),
    ('chat-pending', '다음 모델로 전환', ['회사와 사용자별 정책 확인', '허용된 비용 안에서 한 단계씩', '도구 호출 없이 답변만 작성'],
     '이번에는 외부 전달을 허용했습니다. 로컬 모델의 답을 검사한 뒤 다음 모델로 전환했습니다. 하이쿠가 목표와 제약을 나눠 검토해 완료 조건까지 채웠습니다.'),
    ('chat-saved', '승인한 절차만 저장', ['전환과 스킬 저장은 별도 선택', '질문과 답변 원문은 제외', '본인 비공개 스킬로 보관'],
     '제시된 절차를 확인하고 저장을 승인합니다. 시제품 공개 일정이나 실제 답은 스킬에 들어가지 않습니다. 승인하지 않으면 저장하지 않습니다.'),
    ('chat-reused', '다음 계획에 적용', ['같은 사용자와 작업 유형', '비공개 원본과 일치 여부 확인', '로컬 모델부터 다시 시작'],
     '다음에는 회고 계획을 요청합니다. 승인한 절차를 첫 시도에 적용해 로컬 모델 한 번으로 마쳤습니다. 이 영상에서는 모의 모델로 동작을 확인했습니다.'),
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
