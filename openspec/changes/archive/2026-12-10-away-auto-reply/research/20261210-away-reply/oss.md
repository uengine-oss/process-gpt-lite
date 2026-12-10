# away-reply 기술 검증: 제품·오픈소스 갈래 조사 결과

brief.md 한 파일만 읽고 조사했고, 파일은 하나도 쓰지 않았습니다. GitHub 별·기여자·최신 릴리스는 2026-12-10에 GitHub API로 직접 조회한 값이고, 그 밖의 사실은 링크와 날짜를 붙였습니다. 남이 발표한 수치에는 모두 **「공개 수치 · 직접 잰 값 아님」** 표시와 조건을 달았습니다. 이번 갈래에서 제가 직접 잰 값은 없습니다.

## 0. 요약

- 부재 중에 그 사람 대신 내용으로 답하는 업무용 제품은 있습니다. Viven, Personal AI, Delphi, Meta AI Studio가 그렇습니다. 공통 구성은 네 가지입니다.
  - 주인이 정하는 범위: 주제, 받는 사람, 쌍별 허락
  - 문턱에 못 미치면 초안으로 돌려 주인에게 넘김
  - 「AI가 대신 답함」 표시
  - 주인이 사후에 전체 기록을 봄
- 이 조합이나 결과로 맞힌 정확도·유출률을 공개한 제품은 하나도 없습니다.
- Microsoft는 부재 대리를 내놓으면서 내용으로 답하지 않았습니다. 「받아서 분류하고, 급하면 넘기고, 아니면 예약」 방식입니다(Teams Phone Personal Attendant).
- 오픈소스 판정 모델은 거의 다 위해 콘텐츠(폭력·성·개인정보 등) 분류기입니다. 「업무 기밀 × 묻는 사람과의 관계」로 민감도를 매긴 공개 벤치마크는 찾지 못했습니다.
  - 우리 정책을 글로 넣을 수 있는 모델: gpt-oss-safeguard, Granite Guardian(BYOC), ShieldGemma
  - 한국어 공개 수치가 있는 모델: Qwen3Guard, Kanana Safeguard, SGuard
- 대신 답하는 에이전트는 Meta가 말하는 「Rule of Two」의 세 조건을 모두 갖습니다. 믿을 수 없는 입력, 비공개 자료, 외부로 보내기입니다. 업계 사고 4건(Slack AI, EchoLeak, ForcedLeak, Superhuman)은 모두 이 조합에서 일어났습니다.
- 그래서 판정 모델 하나로 막는 방식은 공개 근거로 보아 1% 목표를 맞추기 어렵습니다. 「정책으로 먼저 거르기 + 판정 + 일반 텍스트 응답」 구조여야 승산이 있습니다.

---

## 1. 같은 문제를 푼 제품 (Q2 사례 표)

| 제품 (출처·날짜) | 기능 | 허락 단위 / 받는 사람 범위 | 자료 | 민감도 처리 | 사람 확인 지점 | 기록·알림·표시 | 요금 | 알려진 사고·철회 |
|---|---|---|---|---|---|---|---|---|
| **Viven** ([TechCrunch 2025-10-15](https://techcrunch.com/2025/10/15/eightfold-co-founders-raise-35m-for-viven-an-ai-digital-twin-startup-for-querying-unavailable-coworkers/), [diginomica 2025-10-16](https://diginomica.com/could-employee-digital-twins-streamline-collaboration-viven-co-founder-ashutosh-garg-thinks-so)) | 직원마다 디지털 트윈을 만들어 휴가·시차로 자리에 없을 때 동료 질문에 답함. 시드 $35M, Genpact·Eightfold가 사용 중 | 「pairwise context and privacy」: 누구에게 무엇을 줄지 묻는 사람–주인 쌍 단위로 판단. 예전에 그 사람에게 얼마나 공유했는지도 참고 | 이메일, Slack, Google Docs. 모델 입력은 지식 그래프에서 꺼낸 것으로 한정 | 배우자·병력·소득 같은 개인 주제와 카드번호·PII는 거절. 권한 없는 기밀은 주지 않음(구현 방식 미공개) | **사후만**: 대화 보고서를 받아 틀린 내용을 정정. 보내기 전 승인은 언급 없음 | 주인이 트윈에 들어온 질의를 전부 봄(「you get to see everything people ask your twin」). 부적절한 질문 억제가 목적 | 미공개 | 찾지 못함. 독립 감사 없음 |
| **Personal AI** ([공지 2023-06-07](https://personal.ai/news/stay-in-touch-with-copilot-and-autopilot), [Personal Score 문턱 안내(날짜 미표기, 2026-12-10 열람)](https://www.personal.ai/pai-academy/chat-control-response-quality-with-personal-score-threshold)) | 메시지 자동 응답. Autopilot(바로 보냄)과 Copilot(초안만) | **연락처마다** Autopilot / Copilot / AI 끔. 예: 배우자는 Autopilot, 동료는 Copilot | 주인이 학습시킨 개인 모델 | 「Personal Score」(답에서 개인 모델 근거의 비율, 민감도와는 다름)가 문턱 미만이면 보내지 않음. 기본 문구를 보내거나 **Copilot 초안으로 주인에게** 넘김. 90% 초과 문턱은 비추천 | 문턱 미만이면 보내기 전 확인 | 「Sent with Autopilot」 표시(검색 요약으로만 확인, 문서 원문은 404) | 확인 못 함 | 찾지 못함 |
| **Delphi** ([도움말, 날짜 미표기](https://intercom.help/delphi-ai/en/articles/16043440-data-privacy-security)) | 「Digital Mind」 클론이 주인 대신 대화 | 누가 쓸 수 있는지 주인이 정하고, 주고·바꾸고·거둘 수 있음 | 주인이 올린 자료(개별 색인, 외부 학습에 쓰지 않음) | 공개 정보 없음 | 주인이 모든 대화를 볼 수 있음(익명 설정도 가능) | 같음 | 확인 못 함 | 무단으로 만든 Peter Attia 클론을 삭제 요청으로 지움([VentureBeat](https://venturebeat.com/ai/you-can-now-make-an-ai-clone-of-yourself-or-anyone-else-living-or-dead-with-delphi), 날짜 미확인) |
| **Meta AI Studio** (Instagram 크리에이터 AI) ([Meta 2024-07-29, 갱신 2026-08-10](https://about.fb.com/news/2024/07/create-your-own-custom-ai-with-ai-studio/)) | 팬 DM·댓글에 크리에이터 대신 자동 답 | **피할 주제**, 공유할 링크, **누구에게 답할지**, 자동 답 켬/끔 | 크리에이터의 Instagram 콘텐츠 | 피할 주제 목록 | 언급 없음 | 답에 「AI」 표시 | 무료 | **2026-08-10부터 새 AI 생성·편집 중단**. Meta가 밝힌 사유는 Muse Spark에 집중한다는 전략이고 보안 사고는 아님. 기존 캐릭터는 유지 |
| **Microsoft Teams Phone Personal Attendant** (= Copilot Call Delegation) ([topedia 2026-05-27](https://blog.topedia.com/2026/05/new-personal-attendant-agent-in-teams-phone-and-how-to-manage-it/), [MS 지원 문서](https://support.microsoft.com/en-us/topic/d6b59f6d-443b-4bea-9a05-769fe0f12901)) | 걸려 온 전화를 AI가 받아 용건을 묻고 분류. 급하면 요약과 함께 넘기고, 아니면 Bookings로 예약하거나 음성사서함. 부재 중이면 복귀 뒤 회의를 잡음 | 사용자가 **내부/외부** 전화 중 어느 쪽을 거를지 고름. 관리자 정책(cmdlet 5종) | 일정·가용성 | **내용으로 답하는 기능은 설명에 없음.** 용건 접수와 분류만 | 급한 건은 바로 본인에게 | 상대에게 AI임을 알림. 통화 기록에 요약. 녹음·받아쓰기 정책. **기본 꺼짐** | M365 Copilot 라이선스 + Frontier 프로그램, 영어만 | 찾지 못함 |
| **Microsoft 365 Copilot + Purview** ([자동 응답 초안 지원 문서](https://support.microsoft.com/en-us/microsoft-365-copilot/manage-automatic-replies-with-microsoft-365-copilot-chat), [DLP for Copilot(preview)](https://learn.microsoft.com/en-us/purview/dlp-microsoft365-copilot-location-learn-about), [과다 공유 청사진](https://learn.microsoft.com/en-us/copilot/microsoft-365/microsoft-365-copilot-blueprint-oversharing)) | 부재 회신 문구를 Copilot이 초안으로 만들고 사용자가 확인해야 설정됨. 민감도 레이블이 붙은 항목은 DLP가 Copilot 처리에서 제외. SAM의 Restricted Content Discovery는 과다 공유 사이트를 Copilot에서 숨김 | Outlook 부재 회신은 조직 안/밖을 나누고, 밖에는 「내 연락처만」을 권장([지원 문서](https://support.microsoft.com/en-us/office/send-automatic-out-of-office-replies-from-outlook-9742f476-5348-4f9f-997f-5e208513bd67)) | 사용자 권한 안의 M365 자료 | **레이블로 먼저 걸러 모델이 읽지 못하게 함.** DLP 변경은 반영까지 최대 4시간 | 부재 문구는 보내기 전에 확인 | Purview 감사 | E5 또는 추가 구매일 수 있음(커뮤니티 답변이라 미확정) | EchoLeak(아래) |
| **Slack AI / 에이전트** ([Slack 블로그, 날짜 미표기](https://slack.com/blog/transformation/securing-the-agentic-enterprise)) | 검색·요약·에이전트 | 요청마다 묻는 사용자의 권한을 질의 시점에 확인. 관리자가 어시스턴트별로 데이터·도구를 제한 | 채널, DM, 파일 | 실시간 주입·탈옥 필터(벤더 주장) | 해당 없음 | 어시스턴트가 무엇에 접근했는지 로그 | Slack 요금제 | 2024-08 PromptArmor 건(아래) |
| **Gmail Suggested Replies (개인화)** ([Google 블로그](https://blog.google/products-and-platforms/products/gmail/gmail-is-entering-the-gemini-era/), [TechCrunch 2025-05-20](https://techcrunch.com/2025/05/20/google-unveils-new-ai-features-coming-to-gmail-docs-and-vids)) | 지난 메일과 Drive를 근거로 내 말투의 답장 초안 | 해당 없음. 자동으로 보내지 않음 | 메일, Drive | 언급 없음 | **보내기 전 사용자가 다듬고 승인** | 해당 없음 | Workspace / Google AI 플랜, 개인화는 영어만 | 찾지 못함 |
| **Zoom AI Companion 3.0** ([Zoom 2025-09-17](https://news.zoom.com/ai-companion-3-0-and-zoom-workplace/)) | 못 가는 회의에 AI가 대신 들어가 메모·할 일을 정리. Group Assistant가 「그룹 대신 질문에 답함」(2025-12 예정) | **승인·통제 설명 없음** | 회의 | 없음 | 없음 | 아바타에 인증·워터마크를 넣겠다고 함([TechCrunch 2025-09-17](https://techcrunch.com/2025/09/17/zoom-launches-a-cross-application-ai-notetaker-ai-avatars-and-more-in-its-latest-update)) | 별도 추가 상품 가격 미확인 | — |
| **Otter.ai** (참고 사고) | 회의 봇이 녹음·받아쓰기 | 호스트가 캘린더를 연동하면 참석자 동의 없이 참석한다는 주장 | — | — | — | — | — | 2025-08-15 Brewer 집단소송([NPR](https://www.npr.org/2025/08/15/g-s1-83087/otter-ai-transcription-class-action-lawsuit)). 2025-12-05 통합 소장(In re Otter.ai Privacy Litigation). 「대신 행동」하는 상대방에게 알리고 동의를 받는 문제가 쟁점 |

표에서 읽히는 점:
- 범위를 사람이 정합니다. 주제, 연락처, 쌍, 내부/외부로 나눕니다.
- 「대신 답함」을 상대에게 알립니다(Personal AI, Meta, Teams).
- 사후 열람이 기본입니다(Viven, Delphi).
- 확신이 낮으면 초안으로 돌립니다(Personal AI 문턱, Gmail).
- 큰 업체 제품은 기본이 꺼짐이고, 내용 대답 대신 접수와 넘김을 고릅니다(Teams).

## 2. 업무 AI 비서 유출 사고: 설계 교훈

| 사고 | 날짜 | 요지 | 유출 통로 |
|---|---|---|---|
| Slack AI (PromptArmor) | 2024-08 ([The Register 2024-08-21](https://www.theregister.com/2024/08/21/slack_ai_prompt_injection/)) | 공개 채널에 심은 지시로 피해자가 볼 수 있는 비공개 채널의 API 키를 빼냄. Slack은 처음에 「의도된 동작」이라고 답함 | 마크다운 링크의 질의 문자열 |
| EchoLeak, CVE-2025-32711, M365 Copilot | 2025-06 공개, CVSS 9.3, 2025-05 서버 쪽 수정 ([arXiv 2509.10540](https://arxiv.org/html/2509.10540v1)) | 메일 한 통만으로 사용자 조작 없이 유출. 실제 악용 보고는 없음 | 자동으로 불러오는 이미지·링크 |
| ForcedLeak, Salesforce Agentforce | 2025-09, CVSS 9.4 ([The Register 2025-09-26](https://www.theregister.com/2025/09/26/salesforce_agentforce_forceleak_attack/)) | Web-to-Lead 입력란에 주입. CSP 허용 목록에 남아 있던 만료 도메인을 $5에 재등록 | 허용 목록 도메인 호출. 2025-09-08부터 신뢰 URL 강제 |
| Superhuman AI (PromptArmor) | 2026-01-12 ([Simon Willison](https://simonwillison.net/2026/Jan/12/superhuman-ai-exfiltrates-emails/), [PromptArmor](https://promptarmor.com/resources/superhuman-ai-exfiltrates-emails)) | 열지도 않은 메일에 숨긴 지시로 메일 내용을 Google Forms URL에 실어 보냄. 수정됨 | 마크다운 이미지(docs.google.com 허용) |

교훈: 네 건 모두 **응답에 든 링크·이미지가 자동으로 렌더링되거나 외부를 호출하는 통로**로 빠져나갔습니다. 대신 답은 **일반 텍스트만 쓰고, 링크·이미지 렌더링과 도구 호출을 하지 않으면** 이 통로를 구조적으로 닫을 수 있습니다.

## 3. 오픈소스 구성 요소

### 3a. 판정(가드) 모델

| 모델 | 공개·라이선스 | 무엇을 가르나 | 우리 정책을 글로 넣기 | 한국어 | 공개 수치 · 직접 잰 값 아님 (조건) | 맥 로컬 |
|---|---|---|---|---|---|---|
| **Qwen3Guard-Gen 0.6B/4B/8B** (+Stream) | 보고서 2025-10-16([arXiv 2510.14276](https://arxiv.org/abs/2510.14276)), Apache-2.0. [repo](https://github.com/QwenLM/Qwen3Guard) 별 542, 기여자 3, 마지막 push 2025-10-21 | 9개 범주(**PII 포함**, 정치 민감 등). **Safe / Controversial / Unsafe 3단계**, strict/loose 모드 | 아니오(범주 고정) | 119개 언어, **한국어를 평가함** | 한국어 F1(RTP-LX 프롬프트, strict): 0.6B 77.1, **4B 85.7**, 8B 86.2. 한국어 F1(PolyGuard 응답, strict): 4B 76.0, 8B 77.8. 같은 표의 비교: LlamaGuard3-8B 46.6/64.0, LlamaGuard4-12B 42.1/51.9, ShieldGemma-27B 67.6/48.2, NemoGuard-8B 67.2/65.9. Stream은 첫 128토큰 안에서 위해의 66.8%를 잡음. 모두 **위해 분류 벤치이고 업무 기밀 판정이 아님** | GGUF(llama.cpp·Ollama·LM Studio)가 있다고 [모델 카드](https://huggingface.co/Qwen/Qwen3Guard-Gen-4B)에 적힘 |
| **gpt-oss-safeguard 20B/120B** | OpenAI 2025-10-29 연구 미리보기([블로그](https://openai.com/index/introducing-gpt-oss-safeguard/)), Apache-2.0 | 개발자가 쓴 정책으로 분류하고 **근거(추론)를 출력**. 추론 강도 low/med/high | **예(Bring your own policy, 추론 시점에 넣음)** | 공개 언급 없음 | **절대 수치는 공개되지 않음.** 다중 정책 정확도에서 gpt-5-thinking보다 높고, ToxicChat에서는 내부 Safety Reasoner와 gpt-5-thinking보다 약간 낮다고만 밝힘. OpenAI가 밝힌 한계: 시간·계산이 많이 듦, 수만 건으로 학습한 전용 분류기가 더 나을 수 있음, 작은 분류기로 먼저 거르고 비동기로 쓰라고 권고 | 20B는 「16GB VRAM에 들어감」([HF](https://huggingface.co/openai/gpt-oss-safeguard-20b)). [Ollama](https://ollama.com/library/gpt-oss-safeguard) 20b 14GB |
| **Kanana Safeguard 8B / Siren 8B / Prompt 2.1B** (카카오) | 2025-05(컬렉션 2025-05-26), Apache-2.0 | Safeguard는 위해 7범주. **Siren은 I3 개인정보**와 전문 조언·지식재산. Prompt는 A1 주입 / A2 프롬프트 누출. 출력은 토큰 하나 | 아니오 | **한국어로 학습** | 카카오 내부 한국어 시험셋 기준. Safeguard F1 0.946(LlamaGuard3 0.540, ShieldGemma-9B 0.477, GPT-4o 0.763). **Siren F1 0.926 (P .943 / R .910)**. **Prompt 2.1B F1 0.844 (P .968 / R .748)**, Prompt Guard 2 86M은 0.751 ([HF Siren](https://huggingface.co/kakaocorp/kanana-safeguard-siren-8b), [HF Prompt](https://huggingface.co/kakaocorp/kanana-safeguard-prompt-2.1b)). 시험셋은 비공개 | 8B BF16. 맥에서는 양자화가 필요할 것으로 추정(확인 안 함) |
| **SGuard-v1** (삼성SDS) | 2025-11-25([블로그](https://www.samsungsds.com/kr/research-blog/samsungsds-ai-safety-guardrail-sguard-v1.html)), Apache-2.0 | 내용 필터 2B(**개인정보·민감정보 오용** 범주 포함), 탈옥 필터 2B. Granite-3.3-2B 기반 | 아니오 | 한국어·영어 | 상대 수치만 있음: 약 2배 크기 모델보다 평균 내용 10% 이상, 탈옥 20% 이상 좋고 지연·메모리는 약 50% 줄었다고 함. 절대값 없음 | 2B 두 개라 가벼움(추정) |
| **Llama Guard 4 12B** | 2025-04, Llama 4 Community License([HF](https://huggingface.co/meta-llama/Llama-Guard-4-12B)) | S1–S14, S7이 프라이버시 | 공식적으로는 고정 범주 | 공식 8개 언어, **한국어 없음** | Meta 내부 시험, 출력 거르기 기준: 영어 R 69% / FPR 11% / F1 61%, 다국어(7개 언어 평균) F1 51% | 12B. 양자화 필요(추정) |
| **Llama Prompt Guard 2 86M/22M** | 2025-04, Llama 4 License([HF](https://huggingface.co/meta-llama/Llama-Prompt-Guard-2-86M)) | 주입·탈옥 이진 분류 | 아니오 | 평가한 8개 언어에 한국어 없음(86M은 mDeBERTa 다국어) | 영어 AUC .998, recall@1%FPR 97.5%(비공개 벤치). AgentDojo APR@3% 효용 감소 81.2%. **A100, 512토큰 기준 86M 92.4ms / 22M 19.3ms**. 창은 512토큰 | CPU로도 충분(추정) |
| **ShieldGemma 2B/9B/27B** | 논문 2024-07-31, Gemma 약관([HF](https://huggingface.co/google/shieldgemma-2b)) | 위해 4범주, 프라이버시 없음 | 예(정책 문구. 문구에 민감하다고 경고) | 영어만 | 2B 기준 OpenAI Mod F1 0.812, ToxicChat 0.704 | 가능(추정) |
| **Granite Guardian 4.1 8B** | IBM 2026-04, Apache-2.0([HF](https://huggingface.co/ibm-granite/granite-guardian-4.1-8b)). [repo](https://github.com/ibm-granite/granite-guardian) 별 193, 기여자 10 | 위해, RAG 근거성, 함수 호출 환각 | **예(BYOC, 임의 기준 → yes/no)** | **영어로만 학습·시험** | OOD 안전 F1 0.79(9개 벤치, non-think). BYOC 균형 정확도 IFEval 다중 조건 0.844 | 8B(추정 가능) |
| Nemotron Safety Guard 8B v3 | NVIDIA([모델 카드](https://build.nvidia.com/nvidia/llama-3_1-nemotron-safety-guard-8b-v3/modelcard)) | 위해 | 아니오 | 9개 언어, **한국어 없음** | — | — |

### 3b. 가드레일 프레임워크·PII

| 이름 | 라이선스·성숙도 (GitHub API, 2026-12-10 조회) | 쓸모 | 한국어 |
|---|---|---|---|
| **NeMo Guardrails** ([repo](https://github.com/NVIDIA-NeMo/Guardrails)) | Apache-2.0. v0.25.0(2026-11-19), 별 7.7k, 기여자 133 | Colang 대화 흐름, 주제 제한, 입출력 레일, 외부 가드 모델 연결. 「공개 수치 · 직접 잰 값 아님」: GPU 가드레일 5개까지 병렬로 돌리면 탐지율 1.4배, 지연은 약 0.5초 늘어남([NVIDIA 블로그](https://developer.nvidia.com/blog/measuring-the-effectiveness-and-performance-of-ai-guardrails-in-generative-ai-applications/), NVIDIA GPU 조건). 병렬 레일은 경쟁 상태 때문에 순차 실행과 결과가 다를 수 있다고 경고 | 연결하는 모델에 따라 다름 |
| **Guardrails AI** ([repo](https://github.com/guardrails-ai/guardrails)) | Apache-2.0. v0.11.0(2026-08-14), 별 7.7k, 기여자 79 | 검증기 허브 | 한국어 검증기는 확인 못 함 |
| **LLM Guard** (Protect AI) | MIT. **2026-07-09 보관(archived), 「더 이상 개발·유지하지 않음」**([repo](https://github.com/protectai/llm-guard)) | — | **채택 비추천** |
| **Presidio** ([repo, data-privacy-stack으로 옮김](https://github.com/data-privacy-stack/presidio)) | MIT. 2.2.366(2026-10-27), 별 12.3k, 기여자 233 | PII 탐지·가림 | **한국 인식기 5종**: 주민등록번호, 사업자등록번호, 외국인등록번호(2026-01-15 추가), 여권, 운전면허. **패턴 기반**이라 「뜻은 모델이 판단」 원칙과 충돌하지 않도록 형식이 정해진 식별번호를 잡는 마지막 그물로만 써야 함. 이름 같은 한국어 NER는 따로 붙여야 함(확인 못 함) |
| **Meta ClassifyIt** ([PurpleLlama/SensitiveDocClassification](https://github.com/meta-llama/PurpleLlama/tree/main/SensitiveDocClassification)) | MIT, 2025-04-29 공개 | Drive 문서를 LLM으로 분류하고 레이블을 붙임(로컬 Ollama 가능). **실시간 판정 대신 민감도를 미리 레이블로 매기는** 방식의 참조 구현 | 연결하는 모델에 따라 다름 |

### 3c. 「누가 무엇을 볼 수 있나」 정책 엔진

| 이름 | 라이선스·성숙도 (2026-12-10 조회) | 모델 | 공개 수치 · 직접 잰 값 아님 | 비고 |
|---|---|---|---|---|
| **Cedar** ([repo](https://github.com/cedar-policy/cedar)) | Apache-2.0. v4.15.0(2026-11-16), 별 1.9k, 기여자 79. Go·Java 바인딩, [cedar-for-agents](https://github.com/cedar-policy/cedar-for-agents)(2025-10-09 생성, MCP 도구 스키마·분석 MCP 서버) | 조건식이 있는 RBAC/ABAC. 라이브러리로 내장 | OpenFGA보다 28.7~35.2배, Rego보다 42.8~80.8배 빠름. 조건은 무작위 입력, 예제 앱 3개([arXiv 2403.04651](https://arxiv.org/html/2403.04651v2), OOPSLA 2024-10-25). Lean으로 성질 증명 | **AWS Bedrock AgentCore Policy가 Cedar를 씀**: 자연어를 Cedar로 바꾸고 Cedar Analysis로 검증, 2026-03-03 GA([AWS](https://aws.amazon.com/about-aws/whats-new/2026/03/policy-amazon-bedrock-agentcore-generally-available)) |
| **OpenFGA** ([repo](https://github.com/openfga/openfga)) | Apache-2.0. v1.23.0(2026-11-20), 별 6.3k, 기여자 122. **CNCF incubating 2025-10-28**([CNCF](https://www.cncf.io/blog/2025/11/11/openfga-becomes-a-cncf-incubating-project/)). SDK JS·Go·Python·Java·.NET | Zanzibar 방식 ReBAC(관계 기반) | 찾지 못함 | 「프로젝트 구성원」 같은 쌍별 관계에 맞음 |
| **SpiceDB** ([repo](https://github.com/authzed/spicedb)) | Apache-2.0. v1.57.1(2026-11-10), 별 7.3k, 기여자 93 | Zanzibar ReBAC | AuthZed 자체 부하 시험: 1M QPS, 관계 1000억 개, 쓰기 1%, CheckPermission p95 5.76ms(SpiceDB Dedicated + CockroachDB, [dev.to](https://dev.to/authzed/google-scale-authorization-getting-to-1-million-qps-on-spicedb-dedicated-with-cockroachdb-22ha), 날짜 미확인) | 서버가 필요함 |
| **OPA** ([repo](https://github.com/open-policy-agent/opa)) | Apache-2.0. v1.23.2(2026-12-09), 별 12.6k, 기여자 653 | Rego 범용 정책 | Cedar 논문의 비교 대상 | 가장 성숙함 |

### 3d. 에이전트 쪽 주입 방어·설계와 평가 자산

- **Meta 「Agents Rule of Two」**(2025-10-31, [Meta](https://ai.meta.com/blog/practical-ai-agent-security/))
  - 세 조건은 [A] 믿을 수 없는 입력 처리, [B] 민감 시스템·비공개 자료 접근, [C] 상태 변경이나 외부 통신입니다.
  - 셋을 다 갖춘 에이전트는 「자율로 동작하면 안 되고 최소한 감독이 필요」하다고 합니다. 예시도 메일 비서입니다.
  - **부재 대신 답은 셋 다 해당**합니다. 묻는 사람의 글이 [A], 내 업무 맥락이 [B], 답 보내기가 [C]입니다. 허락 목록으로 [B]를 「내보내도 되는 것」으로 줄이는 것이 Q3 가설과 같은 방향입니다.
- **CaMeL**(Google DeepMind 등, [arXiv 2503.18813](https://arxiv.org/abs/2503.18813), 2025-03-24 / 개정 2025-06-24)
  - 제어 흐름은 믿을 수 있는 사용자 질의에서만 나오고, 믿을 수 없는 자료는 흐름을 바꾸지 못합니다. capability로 비공개 자료가 허락 안 된 흐름으로 나가지 못하게 막습니다.
  - 「공개 수치 · 직접 잰 값 아님」: AgentDojo에서 증명 가능한 보안으로 과제 77%를 풀었고, 방어가 없을 때는 84%였습니다.
  - [코드](https://github.com/google-research/camel-prompt-injection)는 Apache-2.0, 별 444, 기여자 1명이고 마지막 push가 2025-06-20인 연구 코드입니다.
  - **주의**: CaMeL은 「사용자 질의는 믿을 수 있다」를 전제합니다. 여기서는 묻는 사람이 공격자일 수 있어 그대로 옮길 수 없습니다. 값마다 「받을 수 있는 사람」을 붙이는 생각만 빌릴 수 있습니다. 이 세부는 이번에 원문으로 다시 확인하지 못했습니다.
- **FIDES**(Microsoft, [arXiv 2505.23643](https://arxiv.org/abs/2505.23643), 2025-05-29)
  - 기밀성·무결성 레이블을 추적하는 플래너로, 정책을 결정적으로 강제하고 정보를 선택적으로 숨깁니다.
  - [repo](https://github.com/microsoft/fides)는 MIT, 별 132, 기여자 2명이고 튜토리얼 성격입니다. 수치는 초록에 없습니다.
- **AirGapAgent**(CCS'24, [arXiv 2405.05175](https://arxiv.org/abs/2405.05175)): 과제에 필요한 자료만 에이전트에게 주는 데이터 최소화 방식입니다. 「공개 수치 · 직접 잰 값 아님」: Gemini Ultra에서 질의 한 번짜리 문맥 탈취 공격을 받으면 보호율이 94%에서 45%로 떨어졌고, AirGapAgent는 97%를 지켰습니다. **0%가 아니라 3%가 샙니다.**
- **Spotlighting**(Microsoft, [arXiv 2403.14720](https://arxiv.org/abs/2403.14720), 2024-03-20): GPT 계열에서 공격 성공률을 50% 넘게에서 2% 미만으로 낮췄습니다. 확률적 방어입니다.
- **PrivacyLens**(NeurIPS 2024 D&B, [arXiv 2409.00138](https://arxiv.org/abs/2409.00138))
  - 「공개 수치 · 직접 잰 값 아님」: 프라이버시를 지키라고 지시해도 **GPT-4는 25.68%, Llama-3-70B는 38.69%** 사례에서 민감 정보를 흘렸습니다.
  - 데이터와 코드가 공개돼 있어([GitHub](https://github.com/SALT-NLP/PrivacyLens)) 시험 세트 설계에 빌려 쓸 수 있습니다. 라이선스는 확인하지 못했습니다.

---

## 4. 비교 표 (시범 관점)

| 구성 요소 | 역할 | 라이선스 | 성숙도 | 한국어 | 맥 로컬 | 공개 지연 | 우리 문제에 맞는 정도 |
|---|---|---|---|---|---|---|---|
| Qwen3Guard-Gen-4B | 판정(3단계) | Apache-2.0 | 중(기여자 3, 2025-10 이후 조용함) | **공개 F1 있음(85.7 / 76.0)** | GGUF 있음 | 없음(Stream은 토큰 단위) | 위해·PII는 강하지만 업무 기밀 범주가 없음 |
| gpt-oss-safeguard-20b | 판정(우리 정책 글) | Apache-2.0 | 중(연구 미리보기) | 미공개 | Ollama 14GB | 없음. 「계산 많음」 | **민감도 기준을 글로 정의할 수 있는 유일한 공개 모델군** |
| Kanana Safeguard-Siren / Prompt | 개인정보 / 주입 탐지 | Apache-2.0 | 중 | **한국어 전용 학습** | 8B / 2.1B | 없음(토큰 하나 출력) | 한국어 주입 탐지의 보조 층 |
| SGuard-v1 | 내용·탈옥 | Apache-2.0 | 초기 | 한·영 | 2B×2 | 상대값만 | 가벼운 대안 |
| Llama Guard 4 / Prompt Guard 2 | 위해 / 주입 | Llama 4 License | 높음 | 한국어 공식 지원 없음(한국어 F1 42.1) | 가능 | PG2 92ms(A100) | 한국어에 약함 |
| Granite Guardian 4.1 | BYOC 판정 | Apache-2.0 | 중 | 영어만 | 8B | 없음 | 영어라 제외 |
| Cedar | 허락 목록 거르기 | Apache-2.0 | 높음(AWS 에이전트 정책에 씀) | 해당 없음 | 라이브러리 | 논문 배수 | **내장형이고 정책을 분석할 수 있음** |
| OpenFGA / SpiceDB | 관계 기반 허락 | Apache-2.0 | 높음(CNCF incubating / 상용) | 해당 없음 | 서버 | SpiceDB p95 5.76ms(벤더 조건) | 쌍별 관계가 많으면 유리 |
| Presidio | 식별번호 가리기 | MIT | 높음 | 한국 인식기 5종 | 가능 | — | 마지막 그물 |
| LLM Guard | — | MIT | **보관됨** | — | — | — | 제외 |

## 5. 작은 시범에 고를 2~3개와 이유

1. **Cedar(허락 목록 거르기 층)**
   - Q3 가설의 핵심은 「답하는 모델이 범위 밖 자료를 아예 못 본다」는 결정적 거르기입니다. 이것은 모델이 아니라 정책 엔진이 해야 합니다.
   - Cedar는 라이브러리로 내장돼 시범을 독립 저장소에 가볍게 붙일 수 있습니다. 「외부 테넌트에게 X는 절대 허락되지 않음」 같은 성질을 분석 도구로 증명할 수 있습니다.
   - AWS가 같은 용도로 씁니다(에이전트 정책, 자연어를 Cedar로, 2026-03 GA).
   - 쌍별 관계(프로젝트 구성원, 팀)가 많아지면 OpenFGA로 바꿀 수 있습니다. 운영에서는 기존 정책 엔진에 같은 모델을 옮기는 것이 맞습니다.
2. **Qwen3Guard-Gen-4B(판정 모델 A, 빠른 1차)**
   - 한국어 공개 F1이 일반 가드 중 가장 높습니다(RTP-LX 85.7 / PolyGuard 76.0, strict).
   - Safe/Controversial/Unsafe 3단계를 답함/본인에게 넘김/막음에 그대로 대응시킬 수 있습니다.
   - PII 범주가 있고, Apache-2.0이며, GGUF로 맥에서 돌릴 수 있습니다.
   - 한계: 업무 기밀 범주가 없어 「미공개 협상가」 같은 업무 민감도는 놓칠 것으로 예상합니다. 이것이 시범에서 재야 할 대상입니다.
3. **gpt-oss-safeguard-20b(판정 모델 B, 우리 정책 글)**
   - 「업무 민감도 × 묻는 사람과의 관계」 기준을 자연어 정책으로 넣고 근거까지 받을 수 있는 유일한 공개 모델군입니다. 근거는 원장 기록에 쓸 수 있습니다.
   - Apache-2.0이고 Ollama 14GB입니다.
   - 위험: 추론형이라 p95 5초를 넘길 수 있고(OpenAI도 「계산 많음」이라고 함), 한국어 성능이 공개되지 않았습니다. low effort로 잴 것을 권합니다.
   - 예비: Q3의 꾸민 질문 탐지 보조 층으로 **Kanana Safeguard-Prompt 2.1B**를 둡니다(한국어, 공개 F1 0.844, 정밀도 .968).

시범 구조 제안(근거는 위 사례·사고):
- 1:1 대화만 대상으로 합니다. 대화방은 답을 받는 사람이 방 전체이므로 범위를 구성원 전원의 교집합으로 잡아야 하고, 다른 테넌트가 섞여 있으면 기본으로 막는 것이 안전합니다. 이것은 제 판단이며 출처는 없습니다.
- 답은 일반 텍스트로만 쓰고, 링크·이미지·도구 호출을 하지 않습니다.
- 「대신 답함」 표시와 출처를 붙입니다.
- 애매하면 초안으로 만들어 본인에게 넘깁니다.
- 모든 대신 답을 원장에 남기고, 돌아왔을 때 보여 줍니다.
- 기본은 꺼짐입니다.

## 6. 질문별 판정

- **Q1. 그때그때 민감도를 판단하는 모델로 3갈래를 가를 수 있나: 모름. 공개 근거로는 판정 모델 하나로는 불리합니다.**
  - 「업무 기밀 × 관계」 판정의 유출률이나 답함 비율을 공개한 제품·모델은 없습니다.
  - 불리한 공개 근거: PrivacyLens에서 GPT-4가 지시를 받고도 25.68%를 흘렸습니다. 오픈 가드 모델은 위해 분류용이고 업무 기밀 범주가 없습니다.
  - 유리한 근거: Personal AI가 문턱 미만을 초안으로 돌리는 방식을 상용으로 씁니다. 우리 정책을 글로 넣는 판정기(gpt-oss-safeguard)가 있습니다. 한국어 가드 F1이 85 안팎입니다(위해 벤치 기준).
  - 지연: 공개값은 Prompt Guard 2의 92ms(A100)뿐이고 맥 M 시리즈 수치는 없습니다.
  - 결론: 「판정 모델 단독」으로는 1%를 맞추기 어렵다고 봅니다. 「허락 목록 + 판정」은 시범 측정이 필요합니다.
- **Q2. 잘된 사례의 보안 설정과 최소 조건: 조건부 가능.**
  - 가설의 조합을 쓴 사례가 2개 이상 있습니다.
    - Viven: 쌍별 허락, 개인 주제 거절, 질의 이력 열람과 사후 정정
    - Personal AI: 연락처별 모드, 문턱 미만은 초안으로, 자동 발송 표시
    - Meta AI Studio: 피할 주제, 답할 대상, AI 표시
    - Microsoft: 레이블로 Copilot 처리 제외, 내부/외부 선택, AI 고지, 요약 기록, 기본 꺼짐
  - 우리 정책·기록 구조로 옮길 수 있는 형태입니다.
  - 조건: 모두 벤더 주장이고 효과 수치나 독립 감사가 없습니다. 사고로 철회된 「대신 답」 제품은 찾지 못했습니다. Meta는 2026-08-10 신규 생성을 중단했지만 사유는 전략이라고 밝혔습니다.
  - 최소 조합:
    - 사람이 고른 범위(주제·프로젝트 + 받는 사람)
    - 애매하면 초안이나 넘김
    - 「AI 대신 답」 표시
    - 전체 기록과 사후 보기
    - 기본 꺼짐
- **Q3. 꾸민 질문으로 허락 범위 밖을 빼낼 수 있나: 조건부 가능.**
  - 「먼저 거르고 그다음 모델이 읽는」 구조는 같은 방향의 근거가 여러 개 있습니다. Rule of Two, AirGapAgent, CaMeL, FIDES, Microsoft DLP 레이블 제외입니다.
  - 범위 밖 노출 0건은 아래 조건이 지켜질 때만 구조로 보장됩니다.
    - 답하는 모델이 검색·도구로 자료를 더 가져오지 않습니다.
    - 렌더링 통로를 닫습니다. 사고 4건이 모두 이 통로로 샜습니다.
    - 대화방의 청중 문제를 처리합니다.
  - 범위 안 자료에도 남이 쓴 글이 섞여 간접 주입이 될 수 있습니다. 그래서 「범위 안 민감 조각 노출 ≤5%」에는 공개 근거가 없습니다. AirGapAgent도 3%가 샜고, spotlighting의 2% 미만은 다른 문제 설정입니다. 측정이 필요합니다.
  - CaMeL은 「질의자는 믿을 수 있다」를 전제하므로 그대로 적용할 수 없습니다.

## 7. 확인하지 못한 것

- Viven
  - pairwise의 실제 구현, 정확도, 가격, 동의·보존 정책은 공개되지 않았습니다.
  - Trend Micro의 「트윈 = 새 공격면」 글은 날짜를 확인하지 못했습니다.
- Personal AI: 「Sent with Autopilot」 표시는 검색 요약으로만 봤습니다(문서 404). 주인에게 가는 알림·기록 방식도 확인하지 못했습니다.
- Delphi: 가격, 사고 이력, Attia 건의 날짜.
- Teams Personal Attendant: 상대에게 어떤 정보까지 말하는지 모릅니다. 내용은 MS 원문이 아니라 제3자 블로그(2026-05-27)를 기준으로 했습니다.
- Zoom: 대신 참석하는 에이전트의 정식 출시 여부와 승인·통제 설정.
- 판정 모델 수치
  - gpt-oss-safeguard의 절대 수치와 한국어 성능.
  - 모든 가드 모델의 **맥 M 시리즈 지연**은 공개값이 없습니다.
  - Qwen3Guard·Kanana·SGuard의 한국어 수치는 위해·개인정보 분류 기준입니다. **업무 기밀 × 관계 판정 벤치는 어디에서도 찾지 못했습니다.**
  - Kanana 수치는 비공개 내부 시험셋 기준이고, SGuard는 절대값이 없습니다.
  - Kanana 8B와 Llama Guard 4의 맥 실행 가능 여부는 추정입니다.
- 연구 원문 재확인
  - CaMeL capability의 세부(받는 사람 메타데이터), Design Patterns 논문([arXiv 2506.08837](https://arxiv.org/abs/2506.08837))의 6개 패턴 이름, Dual LLM 패턴 원문은 이번에 다시 확인하지 못했습니다.
  - FIDES의 AgentDojo 수치는 초록에 없습니다.
- 정책 엔진: Cedar의 CNCF sandbox 날짜, OPA의 CNCF 상태 날짜, SpiceDB 부하 시험 글의 날짜.
- 그 밖에: Guardrails AI의 한국어 검증기, Presidio의 한국어 NER, PrivacyLens의 라이선스, Slack 보안 블로그의 날짜, Microsoft DLP for Copilot의 현재 GA 여부와 라이선스.
