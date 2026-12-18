"""Render the isolated Chromium run and a narrated walkthrough locally on macOS."""
from pathlib import Path
from subprocess import run, check_output
from PIL import Image, ImageDraw, ImageFont
base = Path(__file__).resolve().parents[2] / 'e2e/reports'
screen = next((base/'zip').glob('*390/video.webm'))
out = base/'zip-videos'
out.mkdir(exist_ok=True)

def voice(name, script):
    path = out/(name+'.aiff')
    run(['say','-v','Yuna','-r','180','-o',path,script], check=True)
    return path, float(check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',path]))

def make(name, picture, audio, length, still=True):
    run(['ffmpeg','-v','error','-y', *(['-loop','1'] if still else []),'-i',picture,'-i',audio,
         '-af','apad','-t',str(length),'-r','25','-pix_fmt','yuv420p','-c:v','libx264','-threads','3','-c:a','aac','-movflags','+faststart',out/(name+'.mp4')], check=True)

audio, spoken = voice('demo','처음에는 강의 자료만 보입니다. 임시로 고른 문서가 있더라도, 요청을 고쳐 보세요. 방금 받은 윈도우용 압축 파일이 나타나고 이전 선택은 풀립니다. 이 파일을 골라 확인하면, 보내기 전에 대상을 살펴볼 수 있습니다.')
duration = float(check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',screen]))
assert spoken < duration, (spoken,duration)
make('demo',screen,audio,duration,False)
scenes = [
 ('initial','파일 카드가 생기기 전', ['기존 강의 자료 여섯 개','이번 실행의 결과가 늦게 도착','파일을 받을 때까지 선택은 보류'], '처음에는 채팅에 있던 강의 자료만 보입니다. 에이전트가 만든 파일이 채팅에 게시되기 전이라도, 서버는 실행 중에 기록한 산출물을 다시 확인할 수 있습니다.'),
 ('prior','정정 전의 선택은 무효', ['요청이 바뀌면 후보 다시 조회','이전 요청의 늦은 응답 거절','새 카드에서는 선택을 초기화'], '첫 번째 강의 자료를 골랐습니다. 여기서 요청을 고치면 서버가 질문과 지시의 유효성을 다시 확인합니다. 늦게 들어온 예전 답으로는 파일을 지정할 수 없습니다.'),
 ('corrected','이번 실행의 파일 찾기', ['사용자와 대화, 실행 번호 대조','실제로 생성된 파일만 확인','개인 경로는 화면에 표시하지 않음'], '윈도우용 압축 파일을 요청했습니다. 같은 사용자의 같은 대화에서 이번 실행이 실제로 만든 파일을 조회합니다. 파일 이름만 채팅에 적어서는 임의의 경로를 열 수 없습니다.'),
 ('selected','파일 선택과 재확인', ['이름과 출처를 보고 선택','만료된 파일은 사용 중단','이름이 같으면 번호와 출처로 구별'], '새 후보에서 압축 파일을 선택합니다. 서버는 선택한 결과가 아직 유효한지 확인합니다. 만료된 경우 다른 문서로 대신하지 않습니다.'),
 ('approval','전송 전 대상 확인', ['기존 업로드 승인 절차 유지','모의 승인 화면에서 시험 종료','외부로 보낸 파일 없음'], '파일을 고르는 기능과 업로드 승인은 구분합니다. 마지막은 실제 작업 카드에 모의 승인 요청을 표시한 화면입니다. 실제 드라이브에는 아무것도 올리지 않았습니다.')]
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
