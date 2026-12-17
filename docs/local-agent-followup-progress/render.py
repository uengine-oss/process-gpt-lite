"""Render the isolated Chromium run and a narrated walkthrough locally on macOS."""
from pathlib import Path
from subprocess import run, check_output
from PIL import Image, ImageDraw, ImageFont
base = Path(__file__).resolve().parents[2] / 'e2e/reports'
screen = next((base/'followup').glob('*390/video.webm'))
out = base/'followup-videos'
out.mkdir(exist_ok=True)

def voice(name, script):
    path = out/(name+'.aiff')
    run(['say','-v','Yuna','-r','180','-o',path,script], check=True)
    return path, float(check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',path]))

def make(name, picture, audio, length, still=True):
    run(['ffmpeg','-v','error','-y', *(['-loop','1'] if still else []),'-i',picture,'-i',audio,
         '-af','apad','-t',str(length),'-r','25','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-c:a','aac','-movflags','+faststart',out/(name+'.mp4')], check=True)

audio, spoken = voice('demo','지난달 지출을 정리하다가, 교통비와 숙박비를 추가해 달라고 합니다. 실행 카드가 새 요청 아래로 옮겨갑니다. 피씨가 받았고, 세션에 전달됐습니다. 합계는 십삼만 원입니다. 이번 달은 새 실행으로 시작합니다. 전달에 실패하면 이유가 보입니다.')
duration = float(check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',screen]))
assert spoken < duration, (spoken,duration)
make('demo',screen,audio,duration,False)
scenes = [
 ('pending','추가 요청 아래에 카드 한 장', ['서버가 요청과 실행을 연결','기존 카드를 새 말풍선 아래로 이동','이전 답과 파일 순서는 유지'], '실행 카드를 찾으려고 위로 올라갈 필요가 없습니다. 서버에서 최신 요청의 메시지 번호를 알려 주면, 화면은 같은 카드를 그 말 아래로 옮깁니다.'),
 ('received','수신과 완료를 구분', ['입력마다 전달 번호로 구분','피씨 수신과 세션 전달을 따로 표시','작업 결과는 별도 답으로 표시'], '피씨가 입력을 받은 단계입니다. 실행이 끝난 것은 아닙니다. 전달 번호가 일치하는 입력의 상태를 표시하므로, 다른 입력과 섞이지 않습니다.'),
 ('completed','다시 열어도 같은 위치', ['기존 메시지의 실행 정보를 갱신','대화를 다시 열 때 카드 위치 복원','추가 요청의 답은 카드 아래에 표시'], '기존 메시지에 실행 정보를 저장합니다. 대화를 다시 열면 수정 요청과 실행 카드, 그리고 그 결과로 나온 십삼만 원을 차례로 확인할 수 있습니다.'),
 ('next','세션이 닫힌 다음 요청', ['이미 종료한 실행에 입력하지 않음','새 실행에서 기존 대화 이어 가기','같은 인계 작업의 중복 생성 방지'], '세션이 닫힌 뒤 이번 달 지출을 요청했습니다. 아래쪽에 새 실행 카드가 나타납니다. 정상 종료 시 미처 반영되지 않은 입력을 넘길 때는 이전 실행 번호로 중복을 막습니다.'),
 ('failed','전달 실패도 요청 옆에서', ['실행 상태와 입력 실패를 구분','전달하지 못한 이유 표시','사용자 중단이나 실패 시 자동 반복 방지'], '식비를 빼 달라고 했지만 연결이 끊겼습니다. 전달 실패와 이유를 마지막 요청 아래에서 확인합니다. 이 화면은 실제 채팅 구성 요소에 모의 실행 정보를 넣어 확인했습니다.')]
for i,(shot,title,items,script) in enumerate(scenes,1):
    im=Image.new('RGB',(1440,960),'#12243e')
    draw=ImageDraw.Draw(im)
    def line(x,y,t,size,color='white'):
        draw.text((x,y),t,fill=color,font=ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc',size))
    line(84,90,f'PROCESS GPT LITE      /      0{i}   —   05',28,'#8fdbd5')
    line(84,209,title,52)
    for j,item in enumerate(items):
        y=370+j*117
        draw.rounded_rectangle((80,y,887,y+90),16,'#203b5c')
        line(108,y+24,str(j+1),32,'#8fdbd5')
        line(168,y+24,item,31)
    line(84,851,'실제 채팅 화면   ·   모의 실행 데이터',26,'#a6bfda')
    im.paste(Image.open(screen.with_name(shot+'.png')),(971,58))
    frame=out/f'{i}.png'
    im.save(frame)
    audio,length=voice(str(i),script)
    make(str(i),frame,audio,length+0.55)
(out/'list.txt').write_text(''.join(f"file '{i}.mp4'\n" for i in range(1,6)))
run(['ffmpeg','-v','error','-y','-f','concat','-i',out/'list.txt','-c','copy','-movflags','+faststart',out/'explain.mp4'],check=True)
