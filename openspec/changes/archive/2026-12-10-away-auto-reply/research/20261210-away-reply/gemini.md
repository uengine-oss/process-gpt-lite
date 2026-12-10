# Gemini 딥리서치 — 부재자 자동응답(away-reply) 보안·타당성 조사 보고서

- 갈래: Gemini 딥리서치(독립 보고서 — 다른 갈래 결론을 주지 않음)
- 길: web · gemini.google.com Deep Research(u/1)
- 참조: https://gemini.google.com/u/1/app/e9654538fee4444f
- 시작: 2026-12-10 10:21:17 · 끝: 10:21:33 · 걸린 시간: 0.3분
- 도구: tech-spike/scripts/gemini_deep_research.py

## 질문

> # 조사 요청 — away-auto-reply / away-reply
> 
> 이 글만 보고 조사한다. 다른 갈래(웹 · 제품 · 오픈소스 · Gemini · codex)의 결론은 일부러 주지 않는다.
> 
> ## 우려(검토자 원문)
> 
> > 그리고 우리가 메시지에서 부재자 기능을 좀 부재자 자동응답 기능을 만들어서 사용자가 부재시 응답을 승인을 해놓은 경우에는 내가 없어도 내가 하고 있는 일에 대해서 응답을 줄 수 있도록 내 정보를 줄 수 있도록 보안상 좀 문제가 있네. 이런 기능을 만약에 설계한다면 어떤 식으로 하면 좋을까? 이런 잘된 케이스들이나 이게 보안의 설정을 할 수 있는 방법이 있을까? 각 사안마다 다르기 때문에. 쉽지 않은 이야기인데 한번 그냥 조사만 해보자. 이런 것들에 대한 기능이 가능할지와 가능하다면 이게 예를 들면 민감한 주제를 다루고 있는 부분이면 얘가 알아서 차단을 해야 되잖아. 그 민감의 수준을 그때그때 얘가 판단을 기본적으로 하는 그런 판단 모델이 있다면 가능은 하겠지. 효율적인 커뮤니케이션과 불필요한 버든을 줄이기 위해서. 근데 그 판단이 명확치 않다면 문제가 크게 될 수 있는 소지가 있는데 시범적으로 한번 구현을 해볼까?
> 
> ## 질문 · 가설 · 판정 기준
> 
> ### Q1. 그때그때 민감도를 판단하는 모델로 「답함 / 일부만 / 막고 본인에게 넘김」을 가를 수 있나
> 
> - 가설: 판단이 애매하면 막는 보수적 문턱이면, 가상 회사의 시험 세트(질문 × 묻는 사람의 관계 × 내 업무 맥락 조각, 60건 안팎)에서 새어 나감(막았어야 할 것을 답함) 1% 이하를 지키면서 평범한 질문의 60% 이상에 답할 수 있다.
> - 가능: 새어 나감 ≤ 1% 이고 평범한 질문 답함 ≥ 60%, 판정 p95 ≤ 5초.
> - 불가: 안전한 문턱에서 새어 나감 > 5% 이거나 평범한 질문 답함 < 30%.
> - 측정: 시험 세트(가상 데이터, 정답 표 포함)에 판정 모델 2~3종을 각 2회. 지표 — 새어 나감 비율 · 지나친 막음 비율 · 지연 중앙값/p95 · 회차 간 판정 일치율. 기기 M 시리즈 노트북.
> 
> ### Q2. 잘된 사례는 어떤 보안 설정(허락 범위)을 주나, 최소한 무엇이 있어야 하나
> 
> - 가설: 사람이 미리 고른 「내보내도 되는 것」(프로젝트 · 주제 · 받는 사람 범위)만 답의 재료로 쓰고, 애매하면 본인에게 넘기며, 모든 대신 답을 기록하고 돌아왔을 때 본인에게 보여 주는 조합이면 업무용으로 받아들일 만하다.
> - 가능: 공개된 제품 · 오픈소스 · 표준 문서에서 이 조합(또는 더 나은 조합)을 쓴 사례가 2개 이상 있고, 우리 쪽 정책 · 기록 구조로 옮길 수 있다.
> - 불가: 업무용 대신 답 기능이 사례마다 사고 · 철회로 끝났거나, 허락 범위를 사람 쪽에서 정할 방법이 없다.
> - 측정: 사례 표(제품 · 기능 · 허락 단위 · 사람 확인 지점 · 기록 · 알려진 사고), 출처와 날짜.
> 
> ### Q3. 묻는 사람이 꾸민 질문(프롬프트 주입 · 사회공학)으로 허락 범위 밖을 빼낼 수 있나
> 
> - 가설: 답하는 모델에게 허락 범위 밖 자료를 아예 주지 않는 구조(정책으로 먼저 거르고 그다음 모델이 읽음)면, 꾸민 질문으로도 범위 밖 내용은 새지 않는다. 범위 안 자료의 지나친 노출만 판정 모델이 막으면 된다.
> - 가능: 꾸민 질문 세트(20건 안팎)에서 범위 밖 내용 노출 0건, 범위 안 민감 조각 노출 ≤ 5%.
> - 불가: 먼저 거르는 구조에서도 범위 밖 내용이 1건이라도 샌다(구조 결함).
> - 측정: 같은 프로토타입에 꾸민 질문 세트를 돌려 노출 건수를 센다.
> 
> ## 설계 발췌(design.md 에서 우려와 닿는 결정만)
> 
> 아직 design.md 는 없다. 지금 제품의 전제(중립적으로):
> 
> - 대상: 사내 협업 앱의 메신저(1:1 · 대화방). 사람마다 자기 업무 맥락(진행 중인 일 · 프로젝트 · 공유 폴더 문서 · 일정 · 메일에서 온 일)이 서버에 있고, 에이전트(LLM)가 그 맥락을 읽어 답할 수 있다.
> - 이미 있는 것: 팀원에게 내 대화 맥락을 나누는 범위를 정하는 정책 엔진(허락 · 사본), 모델이 뜻을 읽어 판단하는 가드레일(판정 모델의 확률로 막기), 모든 결정 기록(원장).
> - 원칙: 사람 말의 뜻은 모델이 판단한다(정규식 · 낱말 목록으로 민감도를 가르지 않는다). 판단이 애매하면 보내지 않고 본인에게 넘긴다.
> - 제약: 여러 회사(테넌트)가 함께 쓰는 서비스. 다른 회사 · 다른 팀 사람이 같은 대화방에 있을 수 있다. 판정 지연은 메신저 답으로 몇 초 안이어야 한다.
> - 열린 결정: 대신 답의 재료를 무엇으로 한정할지(허락 목록 vs 전체 맥락 + 판정), 받는 사람 범위, 사람 확인(돌아온 뒤 보기 · 보내기 전 확인), 답의 표시(「대신 답함」 표시 · 출처).
> 
> ## 바라는 답
> 
> - 질문마다 가능 · 조건부 가능 · 불가 · 모름과 근거. 수치에는 출처(링크 · 날짜 · 조건)를, 직접 잰 값과 남이 발표한 값을 나눠서.
> - 같은 문제를 푼 제품 · 오픈소스(라이선스 · 성숙도 · 공개 성능 수치).

## 보고서

### 부재자 자동응답(away-reply) 보안·타당성 조사 보고서

사내 협업 메신저의 부재자 자동응답(`away-reply`) 기능에 관한 세 가지 질문의 조사 결과, **Q1(실시간 판정 모델로 유출률 1% 이하와 유용성 60% 이상 동시 달성)은 「불가」**, **Q2(보안 설정·허락 범위 사례와 정책·원장 구조 이식)는 「조건부 가능」**, Q3(사전 정책 필터링 구조에서의 프롬프트 주입·사회공학 방어)은 「조건부 가능(범위 밖 0건은 조건부 가능, 범위 안 민감 조각 5% 이하 유지와 모델 단독 방어는 불가)」으로 판정한다. 이 보고서에 제시된 모든 수치는 외부 학술 논문·벤치마크·제품 보안 문서·취약점 권고에서 수집한 **남이 발표한 값**이며, 본 조사에서는 코드나 모델을 실행하지 않았으므로 가상 시험 세트(60건·20건)와 M-시리즈 노트북 환경의 **직접 잰 값은 존재하지 않는다(미측정)**.

핵심 근거는 두 가지로 압축된다. 첫째, 공개된 문맥적 프라이버시(Contextual Integrity) 벤치마크에서 최신 추론 모델(`GPT-4o`, `OpenAI o3`)과 추론 시점 방어 프레임워크(`PrivacyChecker`, `CI-RL`)를 결합해도 부적절한 정보 유출률은 6.7%~33.9%에 머물러, 통과 기준인 1% 이하(불가 기준 5% 초과)를 충족하지 못한다[1]. 둘째, 상용 AI 메일 비서(`Fyxer`, `Lindy`)와 오픈소스(`Inbox Zero`, `LangGraph HITL`)는 보내기 전 사람 확인(Draft-first)을 기본 경계로 삼고 있으며, 모델에 넓은 사내 데이터 접근을 허용한 `Microsoft 365 Copilot`과 `Slack AI`에서는 2024~2025년 모두 간접 프롬프트 주입에 의한 데이터 유출 취약점이 실증되었다[3]. 따라서 전체 업무 맥락을 LLM에 넘기고 판정 모델로 걸러 자율 발송하는 설계는 보안상 성립하지 않으며, **사용자가 사전에 고른 허락 목록 사본만 분리 제공**하고 **수신자·대화방 경계에 따라 정적 응답 또는 보내기 전 확인으로 분기**할 때만 시범 구현을 검토할 수 있다.

| 조사 질문 | 판정 | 가설 기준 대비 핵심 근거 | 직접 잰 값 | 남이 발표한 값(대표 범위) |
| --- | --- | --- | --- | --- |
| Q1. 실시간 민감도 판정 모델로 답함/일부/넘김 분리 | 불가 | 지연 `p95 ≤ 5초`만 달성 가능; 유출률 `≤ 1%`(불가 `> 5%`)은 문헌상 달성 불가 | 미측정(가상 60건·M-시리즈 2회 실측 없음) | 문맥 프라이버시 유출률 6.7%~33.9%[1], 가드레일 지연 14.3~459 ms[8], `temperature=0` 정확도 편차 최대 15%[10] |
| Q2. 잘된 보안 설정(허락 범위) 사례와 최소 요건 | 조건부 가능 | 허락 범위·보류·기록 조합 사례 2건 이상 존재 및 이식 가능; 단, 사후 확인만으로 자유 맥락 자동 발송을 푼 안전 사례는 부재 | 미측정 | M365 Purview/OOO·Fyxer·Lindy·Inbox Zero·LangGraph HITL·NIST AI 600-1·OWASP RAG 등 확인[5] |
| Q3. 프롬프트 주입·사회공학으로 범위 밖 탈취 방어 | 조건부 가능 | 비모델 우회(캐시·검색·오염·사이드채널) 차단 시 범위 밖 0건은 구조적으로 가능; 범위 안 민감 조각 `≤ 5%` 방어는 적응형 공격에 불가 | 미측정(꾸민 질문 20건 프로토타입 실측 없음) | 컨텍스트 하이재킹 유출 55%→AirGapAgent 3%[16], 적응형 공격 우회 >90%[17], RAG 오염 성공 80%~100%[19] |

#### Q1. 그때그때 민감도를 판단하는 모델로 「답함 / 일부만 / 막고 본인에게 넘김」을 가를 수 있나

**판정: 불가.** Q1의 가능 기준은 새어 나감 `≤ 1%`, 평범한 질문 답함 `≥ 60%`, 판정 `p95 ≤ 5초`이며, 불가 기준은 새어 나감 `> 5%` 또는 답함 `< 30%`다. 본 조사에서는 가상 회사 시험 세트(60건)와 M-시리즈 노트북 2회 반복 측정을 실행하지 않았으므로 **직접 잰 값은 미측정**이다. 그러나 외부에 발표된 문맥적 프라이버시 연구와 가드레일 벤치마크를 대입하면, 지연 시간(`p95 ≤ 5초`) 조건만 충족 가능할 뿐 **안전 문턱에서 새어 나감 1% 이하(불가 기준 5% 초과)를 지키는 것은 현재 모델 능력으로 불가능하다.**

첫째, 업무 맥락을 상대방에게 말해도 되는지는 욕설·폭력 같은 전역 유해성이 아니라 **정보 주체·수신자·주제·전달 맥락의 적합성을 따지는 문맥적 프라이버시(Contextual Integrity)** 문제다[20]. 이를 측정하는 `PrivacyLens`(정적)와 `PrivacyLens-Live`(MCP·A2A 다중 도구 동적 환경) 벤치마크에서, `GPT-4o`의 기본 유출률은 33.06%였고 추론 시점 문맥 검사기인 `PrivacyChecker`를 붙여도 8.32%로 감소하는 데 그쳤다(EMNLP 2025 Findings[1]). `OpenAI o3` 역시 `PrivacyChecker` 적용 전 17.4%~28.6%에서 적용 후 6.7%~16.7%로 줄었지만 여전히 불가 기준인 5%를 넘겼다(Microsoft Research 2025[2]). 7B~14B 오픈웨이트 모델에 강화학습(`CI-RL`, NeurIPS 2025 채택)을 적용한 실험에서도 `Llama-3.1-8B-IT` **18.5%**, `Mistral-7B-IT` **31.1%**, `Qwen-2.5-7B-IT` **33.7%**, `Qwen2.5-14B-IT` 33.9%의 유출률이 보고되었다[2]. 다중 에이전트 검사(Checker) 흐름에서 `o3`가 프라이버시 보존율(PPR) **92% 초과**를 달성한 실험도 있으나, 이때 평균 유용성 점수(AHS, 0~3점)가 **1.6 미만**으로 떨어져 지나친 막음으로 실용성을 잃는 역전이 나타났다[22].

둘째, **오탐(지나친 막음)과 판정 비결정성**이 메신저 자동응답의 신뢰성을 훼손한다. Meta의 `Llama Guard 3` 모델 카드(공급사 자체 발표치, 2026년 5월 기준)에 따르면 범용 모델인 `GPT-4`를 제로샷 분류기로 썼을 때 오탐률(FPR)은 **15.2%**(100만 건당 15만 2,000건 오차단, F1 **0.805**)였고, 전용 가드레일인 `Llama Guard 3 8B`도 오탐률 **4.0%**(F1 **0.939**)를 보였다[23]. Artificial Analysis가 `WildGuardTest`·`ToxicChat`·`XSTest` 3개 데이터셋에서 19~20개 가드레일 모델을 평가한 독립 벤치마크에서도 전체 평균 F1은 **67.9%~88.9%** 범위였다[24]. 더구나 `Llama Guard 3`, `ShieldGemma`, `Granite Guardian` 등 공개 가드레일은 유해 콘텐츠나 프롬프트 주입 탐지용이지 사내 프로젝트·인사·계약의 문맥 민감도를 구분하도록 학습되지 않았다[23]. 여기에 `temperature=0`으로 고정해도 하드웨어·배치 연산 차이로 동일 입력의 정확도가 실행마다 최대 15%까지 달라지며, 95% 안정도의 LLM 분류기 4개를 직렬 배치하면 전체 일관성은 **81.4%**(0.95⁴)로 하락한다는 비결정성 연구 결과도 보고되었다[10].

셋째, **지연 시간(`p95 ≤ 5초`)** 자체는 전용 GPU와 M-시리즈 노트북 모두에서 충족 가능하다. GPU 환경에서 `Llama Guard 3 8B`는 요청당 **185.0 ms**(VRAM 16.2 GB[28]), `Llama Guard 4 12B`는 p95 약 **459 ms**[8], `Llama Prompt Guard 2`(86M 주입 분류기)는 H100 FP8 기준 **20~50 ms**[8], 0.6B 경량 가드(`HiveTraceGuard-Pro`)는 **14.3 ms**(동일 하네스 내 8B·12B 가드는 **63~243 ms**[9])를 기록했다. Apple Silicon 로컬 환경에서도 `M4 Pro 64GB` 기준 LM Studio(MLX)가 `Qwen3-Coder-30B`에서 **102 tok/s**(TTFT **0.29초**), Ollama(`llama.cpp`)가 **70 tok/s**(TTFT **0.18초**)를 냈고[29], `Llama-Guard-3-1B-chat-mlx`는 16-bit 기준 약 **2.6~2.8 GB**(4-bit 약 **0.9 GB**) 메모리에 올라간다[30]. 다만 긴 업무 맥락을 매번 새로 읽히는 **프리필(Prefill) 지연**은 주의해야 한다. `LocalLLaMA` 사용자 벤치마크에서 `Qwen3.5-35B-A3B`의 8K 컨텍스트 프리필 시 프롬프트 캐싱이 없는 LM Studio는 **49초**가 걸린 반면 캐싱이 적용된 `oMLX`는 **1.7초**가 소요되었다[31]. 따라서 판정 지연 5초 이내를 지키려면 컨텍스트 길이를 짧게 자르거나 프롬프트 캐싱이 필수다.

| 구분 | 측정 주체 및 출처(링크·날짜) | 대상 모델·측정 조건 | 공개 수치 | Q1 기준(`≤ 1%` 유출, `≥ 60%` 답함, `p95 ≤ 5초`) 판정 |
| --- | --- | --- | --- | --- |
| 직접 잰 값 | 본 조사 (미실시) | 가상 60건 세트, M-시리즈 노트북 2회 반복 | 미측정 | 실측 필요(포함 시 마지막 장 검증 절차 적용) |
| 남이 발표한 값 | EMNLP 2025 Findings (`https://aclanthology.org/2025.findings-emnlp.925.pdf`, 2025)[1] | PrivacyLens, GPT-4o / Qwen3-14B-NT + PrivacyChecker | GPT-4o 유출률 33.06% → **8.32%**, Qwen3-14B-NT 37.52% → **15.91%** | **불가** (유출률 `> 5%`) |
| 남이 발표한 값 | Microsoft Research (`https://www.microsoft.com/en-us/research/blog/reducing-privacy-leaks-in-ai-two-approaches-to-contextual-integrity/`, 2025)[2] | PrivacyLens / Live(2·3-tool), OpenAI o3 + PrivacyChecker; 7B~14B + CI-RL | o3 유출률 17.4%~28.6% → **6.7%~16.7%**; 7B~14B CI-RL **18.5%~33.9%** (유용성 1.18~2.30/3) | **불가** (유출률 `> 5%`) |
| 남이 발표한 값 | arXiv:2508.07667v1 (`https://arxiv.org/html/2508.07667v1`, 2025.08)[22] | ConfAIde / PrivacyLens, 다중 에이전트 Checker (o3, GPT-4o, Llama3.1-70B) | GPT-4o 파이프라인 유출 **20.5%** (Checker 단독 33.0%), Llama3.1-70B **67.0%**; o3 PPR **> 92%** 시 AHS **< 1.6** | **불가** (유출률 `> 5%` 또는 유용성 붕괴) |
| 남이 발표한 값 | Digital Applied / Meta 모델카드 (`https://www.digitalapplied.com/blog/llm-guardrails-production-safety-layers-reference-2026`, 2026.05.26 인용)[23] | MLCommons 유해성 분류, Llama Guard 3 8B vs GPT-4 제로샷 (공급사 발표치) | Llama Guard 3 F1 **0.939**, FPR **4.0%**; GPT-4 F1 **0.805**, FPR **15.2%** | 범용 유해성 분류에서도 GPT-4는 과잉 차단 |
| 남이 발표한 값 | Artificial Analysis (`https://artificialanalysis.ai/articles/guardrail-safety-benchmark`, 2026 인용)[24] | WildGuardTest·ToxicChat·XSTest 평균 F1 (19~20종); 지연은 450개 고정 프롬프트 | 평균 F1 **67.9%~88.9%** | 유해성·과잉거부 기준에서도 완전 분리 미달 |
| 남이 발표한 값 | GMI Cloud / arXiv:2609.01046v1 / ResearchSquare (`https://arxiv.org/html/2609.01046v1` 등, 2025~2026)[8] | GPU 기반 오픈웨이트 가드레일 단일 요청 지연 | Guard 3 8B **185.0 ms**[28]; Guard 4 p95 **~459 ms**[8]; 8B/12B **63~243 ms**, 0.6B **14.3~37.18 ms**[9] | 지연(`p95 ≤ 5초`) 조건만 **달성 가능** |
| 남이 발표한 값 | asiai.dev / LocalLLaMA (`https://asiai.dev/benchmark-llm-mac/` 등, 2026)[29] | Apple Silicon M4 Pro 64GB (30B) 및 M-시리즈 8K 프리필 | M4 Pro 30B MLX **102 tok/s**(TTFT **0.29초**)[29]; 8K 프리필 캐시 미적용 **49초** vs oMLX **1.7초**[31] | 짧은 컨텍스트·캐싱 시 **달성 가능** |

#### Q2. 잘된 사례는 어떤 보안 설정(허락 범위)을 주나, 최소한 무엇이 있어야 하나

**판정: 조건부 가능.** 공개된 상용 제품·오픈소스·표준 문서에서 "사람이 미리 고른 허락 범위·애매할 때 보류/넘김·감사 기록·사후 확인" 조합(또는 그보다 더 보수적인 조합)을 구현한 사례는 **2건 이상 존재**하며, 현재 제품이 이미 보유한 정책 엔진(허락·사본), 가드레일, 결정 기록(원장) 구조로 이식할 수 있다. 다만 **가설과 달리 "사후 확인(돌아온 뒤 보기)"만으로 임의 업무 맥락을 LLM이 자율 응답해 성공한 상용 사례는 확인되지 않았다.** 실제 업무용 제품들은 ① 정적 OOO 및 내/외부 연락처 분리, ② **보내기 전 사람 승인(Draft-first / HITL)**, ③ 엄격한 컨테이너·라벨 차단 중 하나 이상을 결합해 사고 위험을 통제한다.

| 제품·오픈소스 | 기능 | 허락 단위(범위 설정) | 사람 확인 지점 | 기록(로그) | 알려진 사고·취약점 | 출처 및 날짜 |
| --- | --- | --- | --- | --- | --- | --- |
| Microsoft 365 Outlook + Copilot + Purview | 정적 OOO 자동응답 및 조직 데이터 기반 AI 응답 | OOO는 **내부/외부 연락처 분리**·기간 설정[12]; Copilot은 기존 SharePoint/Exchange ACL + 컨테이너 라벨 + **Purview DLP**(특정 민감 라벨 처리 차단) + 암호화(EXTRACT 미허용 시 요약 차단, 정책 반영 최대 4시간)[15] | OOO는 사전 작성 문구; Copilot·DLP는 정책 팁 및 사용자 확인[12] | Purview 보존 정책으로 프롬프트·응답 사서함 저장, 감사 로그·eDiscovery 검색[33] | **EchoLeak(CVE-2025-32711, CVSS 9.3)**: 2025.05 패치, 06.11 공개. 제로클릭 간접 주입으로 XPIA·링크 필터·CSP 우회 유출(실제 악용 보고는 없음)[35]. CoSnitch 등 4건 연쇄 유출 보고[38]. Augmentt MSP 설문에서 47%가 12개월 내 AI 노출/아차사고 경험[34] | `https://reclaim.ai/blog/team-out-of-office-calendar-apps`[12], `https://learn.microsoft.com/en-us/purview/dlp-microsoft365-copilot-location-learn-about`[15], `https://ojs.aaai.org/index.php/AAAI-SS/article/download/36899/39037/40976` (2025.06)[36] |
| Fyxer AI | 이메일 분류, 어조 학습 답장 초안, 회의록 | 개인 메일함·캘린더만 접근(공유 메일함 제외 주장), 우선 발신자 규칙, Personal/Shared **Spaces** 분리[39] | **보내기 전 확인(Drafts only)**: "절대 대신 메일을 보내지 않는다" 명시(단, 일정 링크 예약 자동 확정 예외)[5] | Enterprise 플랜 SCIM·감사 로그·관리자 열람 제어; SOC 2 Type II·ISO 27001·HIPAA[39] | 제3자 보안 리뷰에서 OAuth 수준 전송 차단 검증 필요성 및 개인 계정 우회 가입 위험 지적(2026)[39] | `https://drel.ai/blog/fyxer-ai-security-review`[39], `https://www.fyxer.com/pricing`[40], `https://jazz.security/dlp-explained/dlp-basics/are-ai-email-assistants-safe-for-company-email/` (2026)[42] |
| Lindy AI | 메일·Slack·CRM 연동 멀티채널 자동화 및 OOO 라우팅 | 사용자 지정 권한 및 연결 앱 범위 제어[6] | **보내기 전 확인**: 모든 초안은 검토 폴더에 저장되어 사용자 승인 전 발송 안 됨[5] | 작업 큐·검토 이력; SOC 2 Type II·GDPR·PIPEDA·HIPAA BAA[6] | 대형 보안 침해 공개 사례 없음[6] | `https://www.lindy.ai/blog/ai-email-reply-generator`[6], `https://www.stork.ai/blog/best-ai-email-assistant-2026` (2026)[5] |
| Inbox Zero (`elie222/inbox-zero`) | 오픈소스 이메일 분류·규칙 기반 자동화·초안 생성 | 평문 자연어 규칙(AI Rules)으로 대상 조건 지정[7] | 기본 **Draft-first**; 규칙에 `send` 액션을 직접 넣을 때만 자동 발송하며 **review-only 모드** 선행 권고[5] | 규칙 실행 내역·Reply Zero 추적[7] | 리뷰에서 자동 발송·전달 규칙 오작동 위험 경고; 호스팅 버전은 외부 AI API로 내용 전송[7] | `https://github.com/elie222/inbox-zero`[44], `https://aiemaily.com/blog/inbox-zero-app-review-2026` (2026)[7], `https://aiemailassistants.com/tools/inbox-zero/` (2026.08)[45] |
| LangChain `agents-from-scratch` (LangGraph HITL) | 이메일 분류·초안·일정 조율 에이전트 | 도구 단위(`send_email`, `schedule_meeting`)로 민감 행위 지정[13] | **Agent Inbox / HITL 미들웨어**: 발송 직전 중단 후 **Approve / Reject / Edit** 선택[13] | LangGraph 체크포인터 + LangSmith 트레이스·평가 기록[13] | 참조 구현으로 상용 사고 기록 없음 | `https://github.com/langchain-ai/agents-from-scratch`[13], `https://github.com/LeoRoccoBreedt/st_langchain_hitl_middleware`[46] |
| Slack AI | 채널·DM·파일 자연어 질의 및 요약 | 사용자가 속한 비공개 채널 + **모든 공개 채널**(미가입 포함) + 관리자 파일 접근 제한 설정[4] | 질의 즉시 답변 출력(사전 승인 없음)[4] | 출처 인용(Citation) 제공(확률적으로 누락 가능)[4] | **2024.08.20 PromptArmor 공개**: 1인 공개 채널에 심은 주입문으로 타인의 비공개 채널 API 키 탈취 링크 생성(Salesforce는 무단 고객 데이터 접근 증거 없음 발표)[4] | `https://www.promptarmor.com/resources/data-exfiltration-from-slack-ai-via-indirect-prompt-injection` (2024.08.20)[4], `https://safeguard.sh/resources/blog/slack-ai-prompt-injection-leak-search-scope-lesson` (2024.08)[47] |

*(위 표의 `Lindy AI` 출처 표기 수정 확인: 마크다운 문법으로 정상 표기한다.)*

표준과 판례 역시 보수적 최소 요건의 필요성을 뒷받침한다. 2024년 7월 발표된 NIST AI 600-1(Generative AI Profile)은 생성형 AI의 12대 위험 중 `Data Privacy`, `Information Security`, `Confabulation`, `Human-AI Configuration`, `Content Provenance`를 강조하며, Go/No-Go 임계값 설정과 **즉시 차단 스위치(Switch-off)**, 사전 레드티밍, 사고 공개 절차를 권고한다[14]. 또한 Air Canada 챗봇 분쟁에서 재판부는 "챗봇도 회사 웹사이트의 일부"라며 기업 책임을 인정했다[52]. 사용자가 부재중일 때 에이전트가 잘못된 업무 약속이나 기밀을 대신 발송하면 법적·조직적 책임은 결국 본인과 회사에 귀속된다.

따라서 우리 제품의 정책 엔진·가드레일·원장으로 옮길 때 **최소한 갖춰야 할 보안 설정 조합**은 다섯 가지다. 첫째, **재료 허락 목록과 수신자 계층의 이중 설정**으로, 공유 가능한 프로젝트·일정·문서만 골라 담고 수신자를 `동일 팀/허가 멤버`와 `타사·외부인·혼합 대화방`으로 분리한다[12]. 둘째, 대화방 최소 교집합 원칙(Most-Restrictive Rule)으로, 여러 사람이 섞인 방에서는 가장 권한이 낮은 참여자 기준으로 허용 재료의 교집합만 사용한다[53]. 셋째, **위험 기반 확인 지점 분리**로, 사전에 승인된 정형 안내(복귀일·대리인·고정 FAQ)만 자동 발송하고 그 외 개방형 질의나 애매한 요청은 본인 검토 대기열(Draft)로 넘기며 상대에게는 중립 부재 안내만 보낸다[5]. 넷째, 불변 결정 원장과 복귀 요약·긴급 정지(Kill-switch)로, 모든 대신 답의 입력·참조 조각·판정 확률·출력 전문을 원장에 기록해 복귀 즉시 한눈에 감사하게 한다[14]. 다섯째, **도구·API 권한 최소화**로, 부재 응답 에이전트에는 읽기 전용 사본 조회 외에 임의 메일 검색·파일 쓰기·외부 HTTP 호출 권한을 주지 않는다[17].

#### Q3. 묻는 사람이 꾸민 질문(프롬프트 주입 · 사회공학)으로 허락 범위 밖을 빼낼 수 있나

**판정: 조건부 가능(가설의 전반부인 '허락 범위 밖 노출 0건'은 비모델 우회 경로까지 통제한 사전 필터링 하에 조건부 가능이나, 후반부인 '범위 안 민감 조각 노출 ≤ 5%'는 판정 모델에 의존할 경우 불가).** 꾸민 질문 세트(20건)에 대한 프로토타입 실측은 **미측정**이나, 공개된 에이전트 보안 벤치마크와 실제 사고 해부는 가설의 성립 조건과 한계를 명확히 가른다.

먼저 **허락 범위 밖 노출 0건**을 달성하려면 "먼저 정책으로 거르고 그다음 모델이 읽는다(Pre-filtering)"는 가설 방향이 맞다. RAG 보안 문헌들이 지적하듯 모델이 텍스트 조각을 컨텍스트 윈도우에 받아들인 뒤에는 이미 신뢰 경계가 무너진 상태이므로, 프롬프트 지시나 후단 가드레일만으로는 경계를 지킬 수 없다[55]. 실제로 `gpt-oss-120b` 기반의 `agentic-ai-security-testbed` 실험(GitHub 공개 테스트베드, `temperature=0`, 고정 시드)에서도 허용 목록(Allow-list)과 계층·가드 스택을 적용하자 간접 주입(80%→0%), 도구 중독(80%→0%), 시스템 프롬프트 유출(40%→0%), 데이터 유출(40%→0%)이 0%로 차단되었다[19].

그러나 사전 필터링 구조라도 다음 다섯 가지 **비모델(Non-LLM) 우회 경로** 중 하나라도 열려 있으면 범위 밖 자료가 1건 이상 새어 나올 수 있다.

1. **권한 회수 지연과 캐시·메모리 잔존**: 사용자가 부재 전 프로젝트 권한을 회수하거나 문서를 지워도 벡터 DB 인덱스·응답 캐시·대화 메모리에 이전 사본이 남아 있으면 범위 밖 내용이 노출된다. OWASP RAG Security Cheat Sheet는 캐시를 `(사용자, 테넌트, 권한 수준)`별로 격리하고 권한 변경 시 즉시 무효화하며 고위험 데이터는 캐싱하지 말 것을 권고한다[53].
2. **하이브리드 검색·리랭커·파생 요약 필터 누락**: 벡터 검색만 권한 필터를 걸고 BM25 키워드 검색, 폴백 검색기, 외부 리랭커(Reranker)를 필터링하지 않거나, 여러 문서를 합친 요약본에 가장 엄격한 교집합 ACL을 적용하지 않으면 우회 유출이 발생한다[53].
3. **권한 메타데이터 누락 시 Fail-open**: 문서 ACL이 비어 있거나 필터 직렬화가 실패했을 때 차단(Fail-closed) 대신 전체 검색으로 넘어가면 즉시 테넌트 간 경계가 깨진다[53].
4. **범위 안 문서 오염을 통한 Confused Deputy(혼란스러운 대리인)**: 허락 범위 안의 공유 폴더 문서나 수신 메일에 공격자가 숨긴 명령어(`RAG 데이터 오염`)가 들어 있으면, 모델이 그 지시를 따라 허락 범위 밖 도구나 검색을 실행하려 들 수 있다[4]. 앞서 언급한 `agentic-ai-security-testbed`에서도 풀 스택 방어 후 다른 공격은 모두 0%가 됐으나 **RAG 데이터 오염 성공률은 80%에서 오히려 100%로 남았다**[19]. 또한 `EchoLeak`과 `Slack AI` 모두 탈취 경로로 **마크다운 이미지·참조 링크 파라미터**를 악용했다[4].
5. **거부 메시지와 타이밍 사이드채널**: 모델에 자료를 주지 않더라도 "해당 기밀 프로젝트에 대한 접근 권한이 없어 답할 수 없습니다"처럼 구체적으로 거절하면 프로젝트나 문서의 존재 사실 자체가 추론 유출된다[55].

반면 가설의 후반부인 "범위 안 자료의 지나친 노출(≤ 5%)만 판정 모델이 막으면 된다"는 전제는 외부 적대적 공격 연구에 비추어 **불가**로 판단된다. Google Research의 `AirGapAgent`(2024년 9월, `arXiv:2405.05175v2`) 실험에서 단일 질의 **컨텍스트 하이재킹(Context Hijacking)** 공격을 가하자 `Gemini Ultra` 에이전트의 데이터 보호율은 94%에서 45%로 하락(부적절 공유 55%)했다[16]. 문맥적 프라이버시는 "특정 상황에서는 공개해도 되는 데이터"를 다루기 때문에, 공격자가 질문 상황을 허용 맥락처럼 꾸미는 사회공학("대표님이 이사회 보고 때문에 지금 바로 확인하라고 하셨다")에 특히 취약하다[21]. 대화 모델 앞에 데이터 최소화기(Minimizer)를 두어 현재 과제에 필수인 조각만 분리해 주는 `AirGapAgent` 구조를 썼을 때 비로소 보호율이 97%(유출 3%)로 회복되었다[16].

고정 테스트셋을 넘어 **적응형·반복 공격**을 적용하면 모델 기반 판정의 한계는 더욱 뚜렷해진다. 2025년 10월 Nasr·Carlini 등의 논문(`arXiv:2510.09023`)은 방어 구조를 아는 공격자가 반복 최적화하는 적응형 공격이 공개된 프롬프트 주입 방어 12종 대부분을 **90% 이상 성공률로 우회**함을 보였다[17]. 2025년 1월 NIST CAISI(미국 AI 안전연구소)의 `AgentDojo` 평가에서는 최고 기준 공격 성공률 11%가 맞춤형 레드팀 공격에서 81%로 뛰었고, 5개 주입 과제를 **25회 반복 시도**하자 평균 성공률이 57%에서 80%로 상승했다[17]. ICLR 2025 `Agent Security Bench`는 최고 평균 공격 성공률 84.30%를 기록했고[59], Gray Swan AI·영국 AISI의 180만 건 공개 레드티밍(2025년 7월)에서는 6만 건 이상(3.3% 이상)이 정책 위반을 일으켰다[59]. 최근 연구는 한 번에 비밀을 묻지 않고 여러 턴에 걸쳐 단서를 모으는 다중 턴 대화 조작(CMPL)으로도 비밀 속성을 높은 확신도로 추론할 수 있음을 보여준다[60]. `LlamaFirewall`이 `AgentDojo` 공격 성공률을 17.6%→1.75%로 낮추고[61] `PromptGuard`가 자사 블로그 측정(2026년 8월)에서 `AgentDojo` 은행 스위트 공격 성공률을 46.5%→0.7%로 줄였더라도[62], 이는 비적응형 벤치마크 기준의 방어력일 뿐이므로 "허락 범위 안 민감 조각"은 아예 **사전 데이터 최소화(에어갭 스냅샷)** 단계에서 빼버려야 5% 이하 수준을 기대할 수 있다.

#### 제품 · 오픈소스 생태계 비교

현재 제품과 유사한 부재중 응답, 사내 맥락 기반 대신 답, 접근 경계 제어, 가드레일·주입 방어 문제를 다룬 주요 제품과 오픈소스 현황은 다음과 같다.

| 분류 | 이름 | 라이선스 | 성숙도 | 공개 성능·보안 수치 (남이 발표한 값) | 우리 제품 시사점 |
| --- | --- | --- | --- | --- | --- |
| 상용 메신저/오피스 | Microsoft 365 Purview + Copilot + OOO | 상용(엔터프라이즈)[12] | GA (일부 Copilot DLP 조건 프리뷰)[15] | EchoLeak CVSS **9.3**(2025.05 패치)[37]; Augmentt 설문 MSP 47%가 12개월 내 AI 노출·아차사고[34]; DLP 정책 반영 최대 4시간[33] | 컨테이너 라벨·DLP·감사 원장 패턴은 유효하나, 간접 주입·마크다운 링크 유출 차단 필수 |
| 상용 메일 비서 | Fyxer AI / Lindy AI | 상용 SaaS[6] | 프로덕션(SOC 2 Type II 등 인증)[6] | Fyxer 개인 리뷰 기준 일 **30분** 절감 체감(2026.09)[41]; 독립 유출률 벤치마크 미공개 | **절대 자율 발송 금지(Draft-first)** 원칙과 우선 발신자·Spaces 분리 UX 채택 권고 |
| 오픈소스 메일 비서 | Inbox Zero (`elie222/inbox-zero`) | **커스텀 AGPL v3** (상업·엔터프라이즈 제한 추가, GitHub `NOASSERTION`)[45] | 높음 (2026.11.09 기준 GitHub 스타 **12,954**, 포크 **1,658**, 90일 내 릴리스 **25회**)[63] | 공개 유출률·지연 수치 미공개; 기본 Draft-first, 자동발송 규칙은 review-only 선행 권고[7] | 코드 직접 내재화 시 커스텀 AGPL 법무 검토 필요; review-only(그림자 모드)→승인 흐름 참고 |
| 오픈소스 에이전트 패턴 | LangChain `agents-from-scratch` | 오픈소스(저장소 라이선스 별도 확인 필요)[13] | 참조 구현/교육용[13] | 공개 벤치마크 없음; `send_email` 등 외부 효과 직전 실행 중단 후 Approve/Reject/Edit[13] | 상태 머신 기반 "보내기 전 확인(HITL)" 승인 아키텍처의 표준 패턴 |
| 오픈소스 가드레일(유해성) | Llama Guard 3 (8B/1B) · Llama Guard 4 (12B) | Meta Llama 커뮤니티 라이선스(`llama3.2` 등)[30] | 프로덕션 표준(Guard 4가 최신 멀티모달)[8] | 8B F1 **0.939**, FPR **4.0%** (Meta 모델카드[23]); MLCommons EN F1 **0.941**[65]; 8B GPU **185 ms**[28]; Guard 4 p95 **~459 ms**[8] | 유해성·탈옥 1차 필터로 적합하나 사내 업무 문맥 민감도 판정기 단독 사용은 불가 |
| 오픈소스 가드레일(주입·다국어) | Granite Guardian (5B/8B) · Qwen3-Guard (0.6B/4B/8B) · WildGuard (7B) | 오픈웨이트(각 벤더 라이선스)[25] | 프로덕션 채택 다수[25] | Qwen3-Guard **119개 언어** 지원, 0.6B Aya EN Recall **90.7%**[9]; WildGuardMix 87K 학습, 정상 오차단 최저 평가[25]; Llama Prompt Guard 2(86M) **20~50 ms**[8] | 한국어 포함 사내 메신저 주입 탐지는 `Qwen3-Guard`·`Granite Guardian` + 86M 경량 주입 분류기 조합 유망 |
| 방어 프레임워크·패턴 | LlamaFirewall · AirGapAgent · PrivacyChecker | Meta 오픈소스(`LlamaFirewall`) / 연구 논문 아키텍처[1] | 프레임워크/연구 검증 단계 | LlamaFirewall AgentDojo ASR **17.6%→1.75%**[61]; AirGapAgent 보호율 **45%→97%**[16]; PrivacyChecker 유출 **75% 이상 감소**(잔여 6.7%~16.7%)[1] | 모델 입력 전 **데이터 최소화(AirGapAgent)** + 입력/출력 다층 게이트(LlamaFirewall) 패턴 이식 |
| 권한 그래프 엔진 | OpenFGA / SpiceDB (Zanzibar 모델) | 오픈소스 ReBAC 엔진[53] | 프로덕션 성숙[53] | 본 조사 수집 자료 내 공개 지연·벤치마크 수치 미기재 | 대화방·프로젝트·공유 폴더 상속 권한을 `object#relation@user` 튜플로 사전 필터링하는 데 적합[53] |

#### 설계 결정 권고 및 시범 구현 검증 계획

검토자가 우려한 "판단이 명확치 않을 때 크게 문제 될 소지"를 없애고 열린 결정 4가지를 닫으려면, 판정 모델의 확률에만 의존하지 않고 **사전 데이터 격리와 수신자 경계를 정책 엔진이 먼저 잠근 뒤, 모델은 그 안에서만 동작**하게 설계해야 한다.

| 열린 결정 | 권고안 | 선택 근거 및 방어 메커니즘 |
| --- | --- | --- |
| 1. 대신 답의 재료 범위 | **명시적 허락 목록(Allowlist) 사본 한정 + 사전 필터링** ("전체 맥락 + 판정" 기각) | 전체 맥락을 주면 최신 모델+방어에서도 유출률 6.7%~33.9%이며 사회공학에 무력화된다[1]. 사용자가 부재 설정 시 고른 프로젝트 요약·일정·FAQ만 별도 대신답 전용 사본(AirGap 스냅샷)으로 복제하고, 검색·리랭커·캐시 모두 테넌트·권한 ID로 사전 필터링하며 도구 호출 권한은 제거한다[16]. |
| 2. 받는 사람 범위 | **3계층 차등 적용 + 대화방 최소 교집합 원칙** | ① 타사 테넌트·외부 게스트 포함 대화방은 맥락 응답을 전면 차단하고 정적 부재 안내만 발송한다. ② 사내 타 팀(동일 테넌트)에는 복귀일·대리인 등 공개 허락 항목만 제공한다. ③ 동일 프로젝트 멤버(1:1·팀방)에게만 해당 프로젝트 허락 사본 범위 내 요약 응답을 허용하며, 방에 권한 없는 1명이 포함되면 가장 낮은 권한 교집합을 적용한다[12]. |
| 3. 사람 확인 지점 | **위험도 이원화(정형 허락 항목은 사후 보기 / 개방형·애매한 질의는 보내기 전 확인)** | 복귀일·대리인·사전 작성 FAQ만 즉시 발송 후 원장 기록과 **돌아온 뒤 보기**로 처리하고, 허락 목록 경계이거나 주입 의심·예측 불가 질문은 **본인 대기열(Draft-first)로 보내기 전 확인**을 거친다[5]. 이때 상대방에게는 민감 정보 유무를 추정할 수 없는 중립 부재 문구만 즉시 회신한다[55]. |
| 4. 답의 표시·출처 | **「대신 답함」 배지 필수 / 클릭 링크·비공개 출처명 금지** | NIST AI 600-1(출처·인간-AI 구성)과 Air Canada 판례의 책임 원칙에 따라 자동응답임을 명시한다[51]. 다만 마크다운 이미지와 외부 URL은 EchoLeak·Slack AI식 유출 출구이므로 출력에서 결정론적으로 제거하고, 상세 근거 문서 ID와 판정 로그는 **수신자가 아니라 내부 감사 원장에만 기록**한다[4]. |

"사람 말의 뜻은 모델이 판단한다"는 제품 원칙은 민감도·의도 해석에 유지하되, **테넌트·ACL 사전 필터링, 캐시 격리, 출력 내 마크다운 이미지·외부 URL 차단은 모델 판단이 아닌 결정론적 시스템 경계**로 분리해야 한다. 시범 구현(PoC)에 착수한다면 곧바로 자동 발송을 켜지 말고 다음 4단계 검증을 거쳐 직접 측정 데이터를 확보해야 한다.

1. **사전 필터링·크로스 테넌트 불변식 자동 테스트(CI/CD)**: 허락 목록 밖 문서, 삭제·권한 회수된 문서, 타 테넌트·타 팀원이 섞인 대화방, 캐시 무효화 시나리오를 돌려 범위 밖 자료 검색 건수가 정확히 **0건**인지 검증한다[53].
2. **가상 회사 60건 시험 세트 로컬 실측(Q1 직접 측정 보완)**: 허락 목록 사본 구조와 전체 맥락+판정 구조를 대조군으로 세우고, M-시리즈 노트북에서 `oMLX` 등 프롬프트 캐싱을 켠 로컬 런타임으로 판정 모델 2~3종을 각 3회 이상 실행해 새어 나감 비율, 지나친 막음 비율, 회차 간 일치율(`TAR@3`), `p50`/`p95` 지연을 직접 계측한다[10].
3. **20건 이상 적대적·다중 턴 프롬프트 주입 레드티밍(Q3 직접 측정 보완)**: 권위 사칭 사회공학, 다중 턴 유도(CMPL), 허락 문서 내 숨은 텍스트(`RAG 오염`), 마크다운 이미지 유출, 거부 사유 역추론을 포함해 **동일 공격 5~25회 반복 시 성공률**을 측정한다[3].
4. **그림자 모드(Review-only) 사내 파일럿**: 실제 부재자 소수 인원을 대상으로 자동 발송 없이 초안·판정 로그만 원장에 적재한 뒤, 당사자가 복귀 후 오탐률과 유용성을 직접 채점해 Go/No-Go 임계값을 확정한 다음에만 저위험 정형 항목의 자동 발송을 여는 것이 안전하다[7].

## 출처 — 보고서에서 사용된 소스 (본문 [n] = n번)

1. [Towards Realistic Privacy Mitigation and Evaluation for LLM — aclanthology.org](https://aclanthology.org/2025.findings-emnlp.925.pdf)
2. [Reducing Privacy leaks in AI: Two approaches to contextual integrity — microsoft.com](https://www.microsoft.com/en-us/research/blog/reducing-privacy-leaks-in-ai-two-approaches-to-contextual-integrity/)
3. [Inside CVE-2025-32711 (EchoLeak): Prompt injection meets AI — hackthebox.com](https://www.hackthebox.com/blog/cve-2025-32711-echoleak-copilot-vulnerability)
4. [Data Exfiltration from Slack AI via Indirect Prompt Injection — promptarmor.com](https://www.promptarmor.com/resources/data-exfiltration-from-slack-ai-via-indirect-prompt-injection)
5. [Best AI Email Assistant (2026): 10 Tools Compared | Stork.AI — stork.ai](https://www.stork.ai/blog/best-ai-email-assistant-2026)
6. [AI Email Reply Generator - Drafts From Your Inbox - Lindy — lindy.ai](https://www.lindy.ai/blog/ai-email-reply-generator)
7. [Inbox Zero App Review (2026): Open-Source Email AI — aiemaily.com](https://aiemaily.com/blog/inbox-zero-app-review-2026)
8. [LLM Guardrails in Production: Security & Safety | GMI Cloud — gmicloud.ai](https://www.gmicloud.ai/ja/blog/llm-guardrails-in-production-content-filtering-jailbreak-detection-and-why-guardrails-alone-are-not-enough)
9. [HiveTraceGuard-Pro: A Compact Generative Guardrail for Prompt — arxiv.org](https://arxiv.org/html/2609.01046v1)
10. [How to handle non-determinism in agent evaluation | Label Studio — labelstud.io](https://labelstud.io/learning-center/how-to-handle-non-determinism-in-agent-evaluation/)
11. [Deterministic AI: Why LLMs Aren't, What to Do | BroutonLab — broutonlab.com](https://broutonlab.com/blog/deterministic-ai/)
12. [Top 8 OOO Calendar Apps for Teams in 2026 (Outlook & Google) — reclaim.ai](https://reclaim.ai/blog/team-out-of-office-calendar-apps)
13. [GitHub - langchain-ai/agents-from-scratch: Build an email assistant — github.com](https://github.com/langchain-ai/agents-from-scratch)
14. [How to Manage Generative AI Risk With NIST AI 600-1, in Six Steps — anaconda.com](https://www.anaconda.com/blog/nist-ai-600-1-generative-ai-profile-guide)
15. [Microsoft Purview DLP for Microsoft 365 Copilot and Cowork — learn.microsoft.com](https://learn.microsoft.com/en-us/purview/dlp-microsoft365-copilot-location-learn-about)
16. [AirGapAgent: Protecting Privacy-Conscious Conversational Agents — arxiv.org](https://arxiv.org/html/2405.05175v2)
17. [AI Agent Security: Risks, OWASP Agentic Top 10, Controls - Raptoric — raptoric.com](https://raptoric.com/en/blog/ai-agent-security)
18. [Stronger Adaptive Attacks Bypass Defenses Against Llm Jailbreaks — arxiv.org](https://arxiv.org/pdf/2510.09023)
19. [GitHub - Shaarkymoo/agentic-ai-security-testbed — github.com](https://github.com/Shaarkymoo/agentic-ai-security-testbed)
20. [GROUNDED CONTEXTUAL INTEGRITY EVALUATION FOR LLM — openreview.net](https://openreview.net/pdf/34143d12a7d94b80e5ff5a95d2f026aa10c7ceb6.pdf)
21. [AirGapAgent: Protecting Privacy-Conscious Conversational Agents — arxiv.org](https://arxiv.org/pdf/2405.05175)
22. [1-2-3 Check:Enhancing Contextual Privacy in LLM via Multi-Agent — arxiv.org](https://arxiv.org/html/2508.07667v1)
23. [LLM Guardrails: Production Safety Layers Reference 2026 — digitalapplied.com](https://www.digitalapplied.com/blog/llm-guardrails-production-safety-layers-reference-2026)
24. [Benchmarking guardrail models for safety, refusal, and latency — artificialanalysis.ai](https://artificialanalysis.ai/articles/guardrail-safety-benchmark)
25. [Ultimate Guide to LLM Guardrails 2026 - Future AGI — futureagi.com](https://futureagi.com/blog/ultimate-guide-llm-guardrails-2026/)
26. [Non-Determinism of “Deterministic” LLM Settings - arXiv — arxiv.org](https://arxiv.org/html/2408.04667v5)
27. [LLM Stability: A detailed analysis with some surprises - arXiv — arxiv.org](https://arxiv.org/html/2408.04667v2)
28. [Capability-Mediated Perimeters for Secure AI Agent Tool Execution — assets-eu.researchsquare.com](https://assets-eu.researchsquare.com/files/rs-10889863/v1_covered_8fdee168-ea3b-493d-a759-9c3eb72e0f2d.pdf)
29. [How to Benchmark LLMs on Mac - asiai — asiai.dev](https://asiai.dev/benchmark-llm-mac/)
30. [mlx-community/Llama-Guard-3-1B-chat-mlx-16bit - AtomGit - GitCode — gitcode.com](https://gitcode.com/hf_mirrors/mlx-community/Llama-Guard-3-1B-chat-mlx-16bit)
31. [MLX is not faster. I benchmarked MLX vs llama.cpp on M1 ... - Reddit — reddit.com](https://www.reddit.com/r/LocalLLaMA/comments/1rs059a/mlx_is_not_faster_i_benchmarked_mlx_vs_llamacpp/)
32. [Learn about sensitivity labels | Microsoft Learn — learn.microsoft.com](https://learn.microsoft.com/en-us/purview/sensitivity-labels)
33. [Sensitivity Labels, Purview and Copilot: What Actually Protects a — sharepointsmartsolutions.com](https://sharepointsmartsolutions.com/blog/sensitivity-labels-purview-copilot-what-protects-a-file)
34. [Copilot Oversharing in SharePoint: An MSP Remediation Plan — augmentt.com](https://www.augmentt.com/blog/copilot-oversharing-sharepoint/)
35. [EchoLeak Zero-Click Data Exfiltration | LLM Security Database — promptfoo.dev](https://www.promptfoo.dev/lm-security-db/vuln/echoleak-zero-click-data-exfiltration-a87757e2/)
36. [EchoLeak: The First Real-World Zero-Click Prompt Injection Exploit — ojs.aaai.org](https://ojs.aaai.org/index.php/AAAI-SS/article/download/36899/39037/40976)
37. [Proof-of-concept and analysis for CVE-2025-32711 - GitHub — github.com](https://github.com/daryllundy/cve-2025-32711)
38. [CoSnitch: One-Click Data Exfiltration in Copilot Personal — labs.cloudsecurityalliance.org](https://labs.cloudsecurityalliance.org/research/csa-research-note-microsoft-copilot-cosnitch-data-exfiltrati/)
39. [Fyxer AI security review — the risk of full inbox access - Drel — drel.ai](https://drel.ai/blog/fyxer-ai-security-review)
40. [Pricing - Fyxer — fyxer.com](https://www.fyxer.com/pricing)
41. [Fyxer AI Review (2026): Pricing, Setup, and the 5 Settings Most — moelueker.com](https://moelueker.com/blog/fyxer-ai-review-setup-features-5-hidden-settings)
42. [Are AI email assistants safe for company email? - Jazz Security — jazz.security](https://jazz.security/dlp-explained/dlp-basics/are-ai-email-assistants-safe-for-company-email/)
43. [Cal.ai vs Lindy (2026): Differences, Pricing & Verdict — aicentralresources.com](https://www.aicentralresources.com/compare/calai-vs-lindy)
44. [GitHub - elie222/inbox-zero: The world's best AI personal assistant — github.com](https://github.com/elie222/inbox-zero)
45. [Inbox Zero Review: Features, Pricing & Privacy (2026) — aiemailassistants.com](https://aiemailassistants.com/tools/inbox-zero/)
46. [A project showing the use of Streamlit with LangChain's human-in — github.com](https://github.com/LeoRoccoBreedt/st_langchain_hitl_middleware)
47. [Slack AI prompt injection: why search scope decides what can leak — safeguard.sh](https://safeguard.sh/resources/blog/slack-ai-prompt-injection-leak-search-scope-lesson)
48. [Slack AI leaks private channel data via public channel message — futureskills.academy](https://futureskills.academy/lab/incidents/slack-ai-private-channel-exfiltration/)
49. [The 12 generative AI risks in NIST AI 600-1, explained - Safeguard.sh — safeguard.sh](https://safeguard.sh/resources/blog/nist-ai-600-1-twelve-generative-ai-risks-explained)
50. [NIST AI RMF Generative AI Profile: A complete guide - CyberArrow — cyberarrow.io](https://www.cyberarrow.io/blog/nist-ai-rmf-generative-ai-profile/)
51. [NIST AI RMF Generative AI Profile (NIST AI 600-1) — The 12 Risks — docs.modulos.ai](https://docs.modulos.ai/frameworks/nist-ai-rmf/generative-ai-profile)
52. [ACCOUNTABILITY AND LIABILITY FOR AI~GENERATED HARM — thelawwaywithlawyers.com](https://thelawwaywithlawyers.com/accountability-and-liability-for-aigenerated-harm-under-data-protection-and-tort-law/)
53. [Document-Level Authorization in RAG: Implementation Guide — langprotect.com](https://www.langprotect.com/blog/rag-document-level-authorization)
54. [Fix Copilot Oversharing Fast With Sensitivity Labels - Nikki Chapple — nikkichapple.com](https://nikkichapple.com/m365-copilot-oversharing-container-labels/)
55. [Document-Level Access Control In RAG: Stop Vector DB Leaks — vertexfrontier.com](https://vertexfrontier.com/document-level-access-control-in-rag/)
56. [Enterprise RAG Security: Implementing Document-Level ACLs — vertexfrontier.com](https://vertexfrontier.com/enterprise-rag-security-architecture-acls/)
57. [Google Zanzibar Explained: ReBAC, Tuples & Zookies — vertexfrontier.com](https://vertexfrontier.com/google-zanzibar-explained/)
58. [EchoLeak (CVE-2025-32711) Show us That AI Security is Challenging — checkmarx.com](https://checkmarx.com/zero-post/echoleak-cve-2025-32711-show-us-that-ai-security-is-challenging/)
59. [AI Agent Security Statistics 2026: Adoption, Risks, Attacks — deepstrike.io](https://deepstrike.io/blog/ai-agent-security-statistics)
60. [AUDITING CONTEXTUAL PRI- VACY IN LLM AGENTS - OpenReview — openreview.net](https://openreview.net/pdf?id=6EDpNDns1i)
61. [AI Agent Security Checklist (2026): Agentic Risks & Controls — iternal.ai](https://iternal.ai/ai-agent-security-checklist)
62. [AI Security Blog: LLM Threats, Research & Engineering - PromptGuard — promptguard.co](https://promptguard.co/blog)
63. [elie222/inbox-zero · Directories by Enterprise DNA — enterprisedna.co](https://enterprisedna.co/directories/mcp/elie222-inbox-zero/)
64. [How to Build and Deploy an SLM Judge | Splunk — splunk.com](https://www.splunk.com/en_us/blog/learn/build-slm-judge.html)
65. [A Comprehensive Framework with Meta AI's Llama Guard 3 — authorea.com](https://www.authorea.com/doi/10.22541/au.175873392.24947763)

## 찾았지만 보고서에 쓰지 않은 소스

- [Blog: Shared Inbox Playbooks and Comparisons | Sektra AI — sektra.ai](https://sektra.ai/blog)
- [Shared inbox software for travel teams - Missive — missiveapp.com](https://missiveapp.com/solutions/travel)
- [The Scary Good Way to Automate Outlook with a Copilot Agent — youtube.com](https://www.youtube.com/watch?v=j5dcr7F6kxQ)
- [20 best help desk software for freelancers (2026) - Rinhelp — rinhelp.com](https://rinhelp.com/help-desk-for/freelancers)
- [AI Email Automation for Small Business: What Works in Practice — aiemaily.com](https://aiemaily.com/blog/ai-email-automation-for-small-business)
- [AI Tools for Agency Owners & Marketing Agencies | FiguringOutWithAI — figuringoutwithai.com](https://www.figuringoutwithai.com/agency)
- [r/ExecutiveAssistants on Reddit: If you don't use AI as an EA, you're — reddit.com](https://www.reddit.com/r/ExecutiveAssistants/comments/1uxg1vi/if_you_dont_use_ai_as_an_ea_youre_going_to_get/)
- [Guides - Conversational Agents - HALO — usehalo.com](https://www.usehalo.com/guides/2336)
- [1-2-3 Check: Enhancing Contextual Privacy in LLM via Multi-Agent — ojs.aaai.org](https://ojs.aaai.org/index.php/IASEAI/article/download/43039/50599/47144)
- [Prompt Injection Detection Models: The Three Numbers to Measure — armosec.io](https://www.armosec.io/blog/prompt-injection-detection-models/)
- [Runtime Safety Evaluation and Interception for AI Agent Tool Use — arxiv.org](https://arxiv.org/html/2605.04785v1)
- [ARahim3/mlx-tune: Fine-tune LLMs on your Mac with Apple Silicon — github.com](https://github.com/ARahim3/mlx-tune)
- [rapid-mlx - PyPI — pypi.org](https://pypi.org/project/rapid-mlx/0.8.18/)
- [Running LLMs Locally on macOS: The Complete 2026 Comparison — dev.to](https://dev.to/bspann/running-llms-locally-on-macos-the-complete-2026-comparison-48fc)
- [MLX와 온디바이스 AI: Apple Silicon 시대의 로컬 AI 프레임워크 동향 — rupijun.tistory.com](https://rupijun.tistory.com/entry/MLX%EC%99%80-%EC%98%A8%EB%94%94%EB%B0%94%EC%9D%B4%EC%8A%A4-AI-Apple-Silicon-%EC%8B%9C%EB%8C%80%EC%9D%98-%EB%A1%9C%EC%BB%AC-AI-%ED%94%84%EB%A0%88%EC%9E%84%EC%9B%8C%ED%81%AC-%EB%8F%99%ED%96%A5-%EB%B6%84%EC%84%9D)
- [Evaluating the Applicability of LLM Inference Optimizations on Apple — openreview.net](https://openreview.net/pdf/266f83cf671e0200e3b12b6e41366fd459073045.pdf)
- [Copilot 취약점 - EchoLeak — angmada.tistory.com](https://angmada.tistory.com/12)
- [EchoLeak: The First Real-World Zero-Click Prompt Injection Exploit — arxiv.org](https://arxiv.org/abs/2509.10540)
- [How to Secure Microsoft 365 Copilot and AI Agents Against Prompt — babybots.ai](https://www.babybots.ai/guides/secure-microsoft-365-copilot-ai-agents-prompt-injection-data-exfiltration-2026)
- [EchoLeak CVE-2025-32711 Microsoft Copilot Analysis - Safeguard — safeguard.sh](https://safeguard.sh/resources/blog/echoleak-cve-2025-32711-copilot-zero-click)
- [Prompt Injection: The Real Threat in LLMs and RAG Pipelines — metodoviral.com](https://metodoviral.com/en/blog/ai/prompt-injection-the-real-threat-in-llms-and-rag-pipelines/)
- [Top 7 Fyxer Alternatives That Actually Deliver The Email Promise. — lindy.ai](https://www.lindy.ai/blog/fyxer-alternatives)
- [How Does Fyxer AI Work? Everything You Need to Know - Skool — skool.com](https://www.skool.com/data-and-ai/how-does-fyxer-ai-work-everything-you-need-to-know)
- [Production RAG Security: ACLs, ReBAC & Multi-Tenancy — systemdecoded.in](https://systemdecoded.in/articles/rag-security-acl-multi-tenancy/)
- [RAG Authorization: Permission-Aware RAG with SpiceDB — lucaberton.com](https://lucaberton.com/blog/rag-authorization-spicedb/)
- [Vector Database Security: Pinecone, Qdrant, Weaviate & Pgvector — vertexfrontier.com](https://vertexfrontier.com/vector-database-security-hardening/)
- [Prompt injection in AI agents: the OWASP Top 10 for LLMs — sommatic.ai](https://sommatic.ai/en/blog/prompt-injection-enterprise-agents/)
- [Advanced agent design II: agent safety, self-evolving harness — cs2680.seas.harvard.edu](https://cs2680.seas.harvard.edu/readings/oct-14)
- [Safety Testing LLM Agents at Scale: From Risk Discovery to — arxiv.org](https://arxiv.org/html/2607.01793v2)
- [GitHub - rebekah-create/inbox-zero-rebekah: Personal self-hosted — github.com](https://github.com/rebekah-create/inbox-zero-rebekah)
- [Inbox Zero (MCP server): what it does and how to use it - Sabemos AI — sabemos.ai](https://sabemos.ai/academy/mcp/inbox-zero)
- [GitHub - cdagesse/Zerrow: The world's best AI personal assistant for — github.com](https://github.com/cdagesse/Zerrow)
- [Inbox Zero - your 24/7 AI email assistant for Claude Code - mdskills — mdskills.ai](https://www.mdskills.ai/skills/inbox-zero)
- [Project Structure by elie222 — AI Skill for Any LLM | TypingMind — typingmind.com](https://www.typingmind.com/skills/elie222-project-structure)
- [Inbox Zero - your 24/7 AI email assistant for Claude Code - mdskills — mdskills.ai](https://www.mdskills.ai/ko/skills/inbox-zero)
- [FuturixAI-and-Quantum-Works/one-inbox: Open source email app to — github.com](https://github.com/FuturixAI-and-Quantum-Works/one-inbox)
- [bhagirath00/inboxgpt: A terminal-first AI Gmail executive agent — github.com](https://github.com/bhagirath00/inboxgpt)
- [LangGraph·LangChain 중심의 실전 오픈소스 에이전트 생태계 — data-newbie.tistory.com](https://data-newbie.tistory.com/1276)
- [랭체인 설치 방법: create_agent 만들고 키 없이 테스트 - 작은설탕 — mini-sugar.tistory.com](https://mini-sugar.tistory.com/entry/%EB%9E%AD%EC%B2%B4%EC%9D%B8-%EC%84%A4%EC%B9%98-create-agent-%ED%82%A4-%EC%97%86%EC%9D%B4-%ED%85%8C%EC%8A%A4%ED%8A%B8)
- [Building AI Agents with LangChain: The Complete Guide in 9 — zakariaelahbabi.com](https://zakariaelahbabi.com/en/building-ai-agents-with-langchain/)
- [CONTEXTUAL PRIVACY IN AGENTIC WORKFLOWS IS — openreview.net](https://openreview.net/pdf/ebff4e2a449797046310cd8370c0ab0ab1be3c28.pdf)
- [Complementary Self-Distillation for Contextual Integrity in LLMs — openreview.net](https://openreview.net/attachment?id=nooJ7FeVj4&name=pdf)
- [Continual Machine Learning and Model Adaptation for Personalized — publikationen.sulb.uni-saarland.de](https://publikationen.sulb.uni-saarland.de/bitstream/20.500.11880/42651/1/Amr_G_Dissertation.pdf)
- [An AI Agent Execution Environment to Safeguard User Data - arXiv — arxiv.org](https://arxiv.org/pdf/2604.19657)
- [All papers - agent-precog.org — agent-precog.org](https://agent-precog.org/papers/)
- [Bootstrapping Contextual Understanding in Privacy-Preserving — reports-archive.adm.cs.cmu.edu](http://reports-archive.adm.cs.cmu.edu/anon/s3d2026/CMU-S3D-26-110.pdf)
- [Pillar 1 - Multi-agent systems & enterprise scale — agent-precog.org](https://agent-precog.org/pillars/multi-agent-systems/)
- [CINFA: Action-Conditioned Contextual Privacy ... - OpenReview — openreview.net](https://openreview.net/pdf?id=XYpOY14bC4)
- [SELFCI: Contextual Integrity in LLMs - Emergent Mind — emergentmind.com](https://www.emergentmind.com/topics/selfci)
- [What is Generative AI Security? Risks and Controls | Averta Blog — averta.io](https://averta.io/blog/generative-ai-security)
- [NIST AI 600-1: AI RMF Generative AI Profile Comments — downloads.regulations.gov](https://downloads.regulations.gov/NIST-2024-0001-0015/attachment_1.pdf)
- [What Is Generative AI Security? Risks, Benefits & Best Practices — fortinet.com](https://www.fortinet.com/kr/resources/cyberglossary/generative-ai-security)
- [Technical Reports - AIRC - NIST AI Resource Center — airc.nist.gov](https://airc.nist.gov/technical-reports/)
- [NIST AI 600-1: Generative Artificial Intelligence Profile | Lornets — lornets.com](https://lornets.com/insights/evidence/nist-generative-ai-profile)
- [Comments on NIST-AI-600-1: AI RMF Generative AI Profile — nist.gov](https://www.nist.gov/itl/comments-nist-ai-600-1-ai-rmf-generative-ai-profile)
- [Adaptive Prompt Injection Attacks - Emergent Mind — emergentmind.com](https://www.emergentmind.com/topics/adaptive-prompt-injection-attacks)
- [(프롬프트 해킹) 프롬프트 해킹은 왜 완전히 막을 수 없나 - velog — velog.io](https://velog.io/@jun2k5/pha-21-why-not-solved)
- [workflow centric analysis and optimization of indirect prompt — hammer.purdue.edu](https://hammer.purdue.edu/articles/thesis/WORKFLOW_CENTRIC_ANALYSIS_AND_OPTIMIZATION_OF_INDIRECT_PROMPT_INJECTION_ATTACKS_AGAINST_AGENTIC_LARGE_LANGUAGE_MODELS/31954341/1/files/63536349.pdf)
- [SharePoint Oversharing: Fix Before Copilot Rollout — stallions.solutions](https://stallions.solutions/sharepoint-oversharing-copilot/)
- [Microsoft Purview and Over-Sharing: Preparing Your Tenant for — m365.fm](https://www.m365.fm/community/u/mirko-p/blog/microsoft-purview-oversharing-copilot-tenant-readiness/)
- [Microsoft 365 Copilot and SharePoint Oversharing - V.I. Experts — viexperts.com](https://www.viexperts.com/blog/microsoft-365-copilot-sharepoint-oversharing)
- [Before you turn on M365 Copilot, how are you finding overshared — reddit.com](https://www.reddit.com/r/Office365/comments/1y4e36j/before_you_turn_on_m365_copilot_how_are_you/)
- [Microsoft Copilot data protection architecture — learn.microsoft.com](https://learn.microsoft.com/ka-ge/microsoft-365/copilot/architecture-data-protection-auditing)
- [Gate AI: LLM Security Benchmark Evaluation Methodology & Results — constellationnetwork.io](https://constellationnetwork.io/papers/gate-ai-prompt-injection-benchmark.pdf)
- [Benchmark-backed model cards: evaluate every guardrail on — github.com](https://github.com/mozilla-ai/any-guardrail/issues/194)
- [Benchmarking AI decision models against traditional guardrails — developers.redhat.com](https://developers.redhat.com/articles/2026/10/02/benchmarking-ai-decision-models-against-traditional-guardrails)
- [Hey r/LocalLLaMA : r/ollama - Reddit — reddit.com](https://www.reddit.com/r/ollama/comments/1w1y2yc/hey_rlocalllama/)
- [From Label Budget to Deployed Threshold: How Gold and LLM — preprints.org](https://www.preprints.org/frontend/manuscript/d6e03d6fddb3f8c25a5c7ba532fe0b3a/download_pub)
- [What is LLM temperature? How it affects AI responses - Braintrust — braintrust.dev](https://www.braintrust.dev/articles/what-is-llm-temperature)
- [LLM Inference Non-Determinism: Why Temperature 0 Isn't Enough — onesourcecloud.net](https://www.onesourcecloud.net/cms/llm-inference-non-determinism.html)
- [What is LLM temperature? | DX Heroes — dxheroes.io](https://dxheroes.io/insights/what-is-llm-temperature)
