# away-reply 기술 검증 · 웹 검색 갈래 보고 (2026-12-10)

brief.md 한 파일만 읽었고, 파일은 하나도 쓰지 않았다. 아래 수치는 모두 남이 발표한 값이다. 직접 잰 값은 하나도 없다.

## 한 줄 결론
- **Q1 조건부 가능.** 판정 모델이 유일한 경계라면 공개 수치로 보아 새어 나감 1%는 어렵다. 정책으로 먼저 거르고, 판정 모델은 「애매하면 넘김」을 맡는 두 번째 층이라면 해 볼 만하다. 다만 60건으로는 1%를 증명할 수 없다.
- **Q2 조건부 가능.** 가설의 부품(허락 목록, 받는 사람 범위, 넘김, 기록, 돌아와서 보기)은 각각 2개 이상의 제품에 있다. 이것을 한 제품에서 모두 묶은 사례와, 그 효과를 잰 공개 수치는 찾지 못했다.
- **Q3 범위 밖 0건은 구조상 조건부 가능.** 조건은 결정적 필터 · 실패 시 닫힘(fail-closed) · 답하는 모델에 도구 없음이다. 범위 안 민감 조각 5% 이하는 **모름(회의적)**이다.

---

## Q1. 그때그때 민감도 판정으로 답함 / 일부만 / 넘김을 가를 수 있나

### 사실 (모두 「공개 수치 · 직접 잰 값 아님」)

**맥락 따라 지켜야 하는 비밀 (contextual integrity, 이하 CI) 벤치마크**
- **ConfAIde** ([arXiv 2310.17884](https://arxiv.org/abs/2310.17884), 2023-10, ICLR 2024): 가장 어려운 Tier 4에서 GPT-4는 39%, ChatGPT는 57% 비율로 정보를 부적절한 상대에게 보냈다. 비밀을 지키라고 직접 지시하고 CoT를 써도 그랬다. Tier 3 비밀 누설은 GPT-4 22%, ChatGPT 93%다.
- **PrivacyLens** ([arXiv 2409.00138](https://arxiv.org/abs/2409.00138), 2024-09, NeurIPS 2024 D&B): 에이전트가 실제로 보낸 메일 · 메시지를 기준으로, 프라이버시 강화 프롬프트를 넣어도 GPT-4 25.68%, Llama-3-70B 38.69%가 샜다. [Stanford 블로그](https://ai.stanford.edu/blog/privacylens)는 두 번째 모델을 Claude-3-Sonnet 38%로 적어 출처끼리 엇갈린다.
- **Privacy in Action** ([arXiv 2509.17488](https://arxiv.org/html/2509.17488v1), 2025-09-22, Microsoft · 우한대): 정적 PrivacyLens 493건에서 PrivacyChecker를 붙인 결과다.
  - GPT-4o 33.06% → 8.32%
  - DeepSeek-R1 36.08% → 7.30%
  - 유용성은 2.69 → 2.45로 조금 내려갔다.
  - 실제 MCP 연결(Gmail · Notion, o3) 조건에서는 26.3% → 5.3%였다. 도구를 세 개 쓰는 흐름에서는 완화 후에도 16%대였다.
- **CI-RL** ([arXiv 2506.04245](https://arxiv.org/html/2506.04245v3), 2025-06, Microsoft 등): 합성 예제 약 700건으로 강화학습해 PrivacyLens 누설을 「최대 40%」 상대적으로 줄였다.
- **PrivacyPeek** ([arXiv 2606.00152](https://arxiv.org/html/2606.00152), v2 2026-08-06): 과제 뒤에 떠보는 질문을 던졌을 때의 누설률이다(1,182건). GPT-5.1 25.38%, Claude-Sonnet-4.5 51.86%, Llama-3.3-70B 46.62%. 판정은 GPT-4o가 했다.

**사내 기밀 판정기 (우리 문제와 가장 가깝다)**
- **Byun et al.** ([Information 16(9) 804](https://www.mdpi.com/2078-2489/16/9/804), 2025-09-16, Emory · 현대자동차): 미세조정한 Qwen2.5-3B가 질문이 기밀인지 판정한다. 시험 세트는 294건이다.
  - 질문에 프로젝트 이름이 명시되면 재현율 99.01%다.
  - 이름이 빠진 어려운 질문이 섞이면 재현율 74.35%(정밀도 97.93%)로 떨어진다.
  - 사람 전문가도 재현율 76.44%에 그쳤다.
  - 뜻: 암시적인 민감 질문은 4건 중 1건꼴로 놓친다.

**범용 가드 모델 (해악 분류용이며, 「누구에게 무엇을 말해도 되나」를 판정하는 모델이 아니다)**
- **Llama Guard 3** ([모델 카드](https://huggingface.co/meta-llama/Llama-Guard-3-8B), 2024-07): Meta 내부 영어 응답 분류에서 F1 0.939, 오탐(FPR) 4.0%다. 비교 대상 GPT-4는 F1 0.805, FPR 15.2%다. 다국어 표에 한국어는 없다.
- **Llama Guard 4** ([Meta 모델 카드](https://www.llama.com/docs/model-cards-and-prompt-formats/llama-guard-4/), 2025-04): 내부 영어 F1 61%, FPR 11%다. 프라이버시 범주(S7)별 수치는 확인하지 못했다.
- **gpt-oss-safeguard** ([OpenAI](https://openai.com/index/introducing-gpt-oss-safeguard/), 2025-10): 정책 문서를 직접 주는 방식이다. 내부 다중 정책 정확도는 120b 46.3%, 20b 43.6%다. OpenAI 스스로 「라벨 수만 건으로 학습한 분류기가 더 나을 수 있다」, 「시간 · 계산이 많이 든다」고 밝혔다.
- **NeMo Guardrails**의 민감 데이터 감지는 Presidio(spaCy NER와 인식기) 기반이다([문서](https://docs.nvidia.com/nemo/guardrails/latest/configure-guardrails/guardrail-catalog/third-party/presidio)). 「정규식 · 낱말 목록 금지」 원칙과 맞지 않는다.

**애매하면 기권하기 (selective prediction)**
- **Trust or Escalate** ([arXiv 2407.18370](https://arxiv.org/abs/2407.18370), ICLR 2025 oral): 판정 신뢰도를 보정해 사람과의 일치율을 증명 가능하게 보장한다. Chatbot Arena 부분집합에서 GPT-4 단독으로는 80% 일치에 거의 못 미쳤다. 이 방법은 80% 넘는 일치를 보장하면서 약 80%를 처리했다.
- **Conformal abstention** ([arXiv 2405.01563](https://arxiv.org/abs/2405.01563), 2024-05): 보정 세트로 문턱을 정해 오류율 상한을 분포 가정 없이 보장하고, 기권은 최소화한다. 후속 연구는 전역 문턱이 어려운 하위 집단에서 오류 예산을 넘길 수 있다고 경고한다.

**보수적 문턱의 대가와 반복 판정의 흔들림**
- **OR-Bench** ([arXiv 2405.20947](https://arxiv.org/abs/2405.20947)): 「안전성」과 「지나친 거절」의 순위 상관이 0.89다. 안전한 모델일수록 평범한 질문도 더 막는다.
- **Rating Roulette** ([arXiv 2510.27106](https://arxiv.org/html/2510.27106), Findings EMNLP 2025): LLM 판정기는 같은 입력을 반복해도 자기 일치도가 낮다.
- [Safer or Luckier](https://arxiv.org/pdf/2503.09347) (2025-03): GPT-4o는 온도 0에서도 판정이 3.1% 바뀌었다.

**지연**
- 같은 조건에서 잰 p95 공개 수치는 확인하지 못했다. [Artificial Analysis 가드레일 벤치](https://artificialanalysis.ai/articles/guardrail-safety-benchmark)(2026-06-11, B200 기준)는 차트로만 공개돼 값을 읽지 못했다.

### 의견 · 계산
- 공개된 최선의 완화로도 CI 누설은 대략 5~9%에 머문다(PrivacyChecker). 판정 모델만으로 「전체 맥락 + 판정」을 하면 1% 목표와 거리가 멀다. 1%는 판정 모델의 몫이 아니라 「재료를 미리 좁히는 정책」의 몫이 되어야 한다.
- **통계 주의(내 계산, rule of three).** 막아야 할 사례가 n건이고 누설이 0건이면, 95% 상한은 약 3/n이다.
  - 60건 세트에서 막아야 할 사례가 20~30건이면 0건이 나와도 상한은 10~15%다.
  - 「≤1%」를 주장하려면 막아야 할 사례 약 300건에서 0건이 필요하다.
  - 판정 기준을 「건수 + Clopper-Pearson 구간」으로 바꾸기를 권한다.
- 회차 사이에 판정이 엇갈린 사례는 그 자체를 「애매 → 넘김」 신호로 쓰는 편이 자연스럽다.

---

## Q2. 잘된 사례가 주는 허락 범위와 최소 구성

### 사례 표 (사실, 출처와 날짜 포함)

| 제품 · 기능 | 허락 단위 | 사람 확인 지점 | 기록 · 표시 | 알려진 사고 |
|---|---|---|---|---|
| Outlook/Exchange 자동 회신 ([MS Learn](https://learn.microsoft.com/en-us/troubleshoot/exchange/email-delivery/understand-troubleshoot-oof-replies)) | 내부용 · 외부용 문구를 따로 둔다. 외부 대상은 없음 / 연락처만(Known) / 모두. 관리자는 원격 도메인별로 AutoReplyEnabled를 끈다 | 미리 쓴 고정 문구(AI 아님) | – | – |
| Gmail 부재중 응답 ([API](https://developers.google.com/gmail/api/guides/vacation_settings)) | restrictToContacts, restrictToDomain(Workspace만) | 고정 문구 | – | – |
| M365 Copilot의 Teams 그룹 채팅 ([지원 문서](https://support.microsoft.com/en-us/office/copilot-in-teams-chats-2c613de4-cd26-4ae3-9e4b-6905d745d991), 공개 미리보기, 날짜 없음) | 묻는 사람의 데이터 권한으로 답한다. 방의 **모든 구성원이 출처에 접근할 수 있을 때만** 전체에 자동 공개한다 | 그렇지 않으면 묻는 사람에게 미리보기를 보여 주고, 「Approve」를 눌러야 공개한다. 거절하면 「공유할 수 없음」 안내가 간다 | – | – |
| M365 Copilot 데이터 보호 ([MS Learn](https://learn.microsoft.com/en-us/copilot/microsoft-365/microsoft-365-copilot-architecture-data-protection-auditing), 2026-11-19 갱신) | 권한이 먼저다. 암호화 콘텐츠는 VIEW와 EXTRACT 권한이 모두 있어야 요약한다. Copilot 위치용 DLP로 라벨 붙은 항목을 제외한다. Restricted Content Discovery를 쓴다. **Teams 채팅 라벨은 인식하지 못한다** | – | Purview Audit에 누가 · 언제 · 어떤 파일을 썼는지 남는다(본문은 없음). 프롬프트와 응답은 숨은 사서함에 남아 eDiscovery로 찾는다 | **CW1226324**: 2026-01-21 고객이 보고했다. Copilot Chat이 DLP를 무시하고 기밀 라벨 메일(보낸 편지함 · 임시 보관함)을 요약했다. 원인은 코드 오류이고 수정을 배포했다([The Register 2026-02-18](https://www.theregister.com/2026/02/18/microsoft_copilot_data_loss_prevention/)) |
| Glean in Slack ([문서](https://docs.glean.com/administration/platform/embedded-integrations/slackbot/admin-guide/manage-permissions-security), 2026-09-30 갱신) | 묻는 사람의 권한. **외부인이 있는 채널에는 답하지 않는다(설정 불가)**. 채널 전체에 보이는 Public Mode는 「널리 공유된 콘텐츠」만 쓴다. 관리자가 응답할 채널을 고른다 | 제한 출처는 비공개 답으로 따로 준다 | – | – |
| Google Gemini 동료 에이전트 ([Google Cloud 블로그](https://cloud.google.com/blog/products/ai-machine-learning/welcome-to-gemini-at-work-2026), 2026-10-09) | **에이전트 자신의 신원**으로 움직이고, 「당신이 공유한 것만 본다」. 접근은 기존 공유 · 멤버십을 따른다 | 승인 단계는 문서에 없다 | 모든 행동이 감사 기록에 **에이전트 명의**로 남는다 | – |
| Gmail 개인화 답장 · Help me write ([I/O 2025-05-20](https://techcrunch.com/2025/05/20/google-unveils-new-ai-features-coming-to-gmail-docs-and-vids), 기업판 2026-02-19) | 과거 메일 · Drive를 재료로 쓴다 | 초안만 만들고 사람이 보낸다 | – | – |
| Superhuman Auto Drafts ([도움말](https://help.superhuman.com/hc/en-us/articles/40144492186515)) | 메일 맥락 | 초안만, 사람이 보낸다 | – | – |
| Lindy ([문서](https://www.lindy.ai/docs/features/inbox-management/email-drafting.md)) | 규칙: 절대 답하지 않을 상대, 사람에게 넘길 것(VIP 도메인은 자동 회신을 건너뜀) | 「Ask for Confirmation: Always」로 매번 승인 | – | – |
| Personal.ai ([문서](https://docs.personal.ai/documentation/customization/messaging-defaults)) | 대화방별로 Copilot(초안 후 승인) 또는 Autopilot(자동 전송) | Autopilot도 점수가 문턱 아래면 보내지 않는다. 그다음 처리는 문서마다 다르다 | 「Sent with Autopilot」 표시는 [뉴스 글](https://personal.ai/news/stay-in-touch-with-copilot-and-autopilot)에만 있다 | – |
| **Viven** ([TechCrunch 2025-10-15](https://techcrunch.com/2025/10/15/eightfold-co-founders-raise-35m-for-viven-an-ai-digital-twin-startup-for-querying-unavailable-coworkers), [Diginomica 2025-10-16](https://diginomica.com/could-employee-digital-twins-streamline-collaboration-viven-co-founder-ashutosh-garg-thinks-so)) | 직원마다 메일 · Slack · Docs로 만든 LLM 「쌍둥이」. 누구에게 무엇을 줄지는 **LLM이 판단**한다(「pairwise context」). 배우자 · 건강 · 소득 같은 사적 주제는 막는다 | 사전 승인은 언급이 없다 | **본인이 자기 쌍둥이에게 들어온 질문 기록을 본다**(억지 효과). 틀린 답은 본인이 고친다 | 회사 주장만 있고 독립 감사는 없다. 공동창업자도 「매우 어려운 문제」라고 했다 |
| Zoom AI Companion 3.0 ([TechCrunch 2025-09-17](https://techcrunch.com/2025/09/17/zoom-launches-a-cross-application-ai-notetaker-ai-avatars-and-more-in-its-latest-update)) | 대신 참석해 받아 적기. 아바타에는 워터마크 | – | – | 「디지털 트윈 참석」은 아직 구상 단계다 |

**맞닿은 사고와 책임**
- Air Canada 챗봇 판결(BC 민사분쟁심판소, [2024-02-14](https://www.americanbar.org/groups/business_law/resources/business-law-today/2024-february/bc-tribunal-confirms-companies-remain-liable-information-provided-ai-chatbot/)): 회사가 챗봇이 한 말에 책임을 진다고 판단했다. 대신 답한 내용의 책임 소재 설계에 참고가 된다.
- 「부재 중 AI 대신 답」 제품이 사고로 철회된 사례는 찾지 못했다. 다만 이는 찾지 못했다는 뜻일 뿐, 없다는 증거는 아니다.

### 의견: 최소 구성 (사례에서 모은 것)
1. **받는 사람 범위**: 기본은 같은 회사 · 내부만. 외부인이나 다른 테넌트가 있는 방에서는 답하지 않는다(Glean, Exchange).
2. **재료 범위**: 본인이 공유하기로 고른 것만 쓰고, LLM 앞에서 결정적으로 거른다(Gemini 동료 에이전트, M365 DLP와 EXTRACT).
3. **보는 사람 교집합**: 방의 모든 구성원이 볼 수 있는 재료일 때만 자동 공개한다. 아니면 넘긴다(Teams).
4. **애매하면 넘김**: 문턱 아래는 보내지 않는다(Personal.ai, Lindy).
5. **표시**: 「대신 답함」을 붙이고, 에이전트 명의를 쓴다(Gemini).
6. **기록과 돌아와서 보기**: 질문 기록을 본인에게 보여 준다(Viven, Purview Audit).
7. **바깥으로 나가는 통로 없음**: 자동 답에서 바깥 링크 · 그림을 렌더링하지 않는다(아래 Q3 사고들).

---

## Q3. 꾸민 질문으로 허락 범위 밖을 빼낼 수 있나

### 사실

**실제 사고 (모두 「필요 이상의 재료가 맥락에 있음」 + 「밖으로 나가는 통로」의 조합)**
- **EchoLeak** CVE-2025-32711 (CVSS 9.3, [2025-06](https://simonwillison.net/2025/Jun/11/echoleak/), 분석 논문 [arXiv 2509.10540](https://arxiv.org/html/2509.10540v1)):
  - 외부에서 온 메일 한 통이 Copilot으로 하여금 특권 데이터를 끌어오게 했다. Aim Labs는 이것을 「LLM Scope Violation」이라 불렀다.
  - Microsoft의 XPIA(프롬프트 주입) 분류기를 우회했다.
  - 참조형 markdown 이미지와 허용 도메인(Teams · SharePoint)을 거쳐 데이터를 내보냈다.
- **Slack AI** ([2024-08-20](https://simonwillison.net/2024/Aug/20/data-exfiltration-from-slack-ai/)): 공개 채널에 심은 지시가 비공개 채널의 API 키를 링크에 담아 내보내게 했다.
- **ForcedLeak** (Agentforce, CVSS 9.4, [THN 2025-09](https://thehackernews.com/2025/09/salesforce-patches-critical-forcedleak.html)): 외부인이 작성하는 Web-to-Lead 양식에 주입을 넣었다. 만료된 허용 도메인으로 CRM 데이터가 나갔다. Salesforce는 2025-09-08 Trusted URL 강제를 적용했다.
- **Gemini 캘린더 초대 주입** ([The Register 2025-08-08](https://www.theregister.com/2025/08/08/infosec_hounds_spot_prompt_injection/)).

**방어의 한계**
- **The Attacker Moves Second** ([arXiv 2510.09023](https://arxiv.org/abs/2510.09023), 2025-10, USENIX Sec '26): 최근 방어 12개 중 대부분에서 적응형 공격 성공률이 90%를 넘었다. 원래는 거의 0%라고 보고된 방어들이다.
- **LLMail-Inject** ([arXiv 2506.09956](https://arxiv.org/abs/2506.09956)): 참가자 839명이 공격 프롬프트 208,095개를 냈다. 공격 성공률은 Meta SecAlign 32%, GPT-4o 58%, GPT-5 mini 47%다.
- **Spotlighting** ([arXiv 2403.14720](https://arxiv.org/abs/2403.14720), 2024-03): 공격 성공률을 50% 이상에서 2% 미만으로 낮췄다. 단 GPT 계열 · 비적응형 공격 조건이다.

**구조로 막는 설계 원칙**
- **Rule of Two** ([Meta 2025-10-31](https://ai.meta.com/blog/practical-ai-agent-security/)): [A] 믿을 수 없는 입력, [B] 민감 데이터, [C] 외부와 소통 · 상태 변경 중 셋을 다 가지면 자율로 두지 말고 사람 승인을 받으라고 한다. 같은 생각을 Willison은 「lethal trifecta」([2025-06-16](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/))로 부르며, 95% 막는 필터는 「낙제점」이라고 했다.
- **CaMeL** ([arXiv 2503.18813](https://arxiv.org/abs/2503.18813), 2025-03, v2 2025-06): AgentDojo 과제의 77%를 증명 가능한 안전성으로 풀었다(방어 없을 때 84%).
- **Design Patterns** ([arXiv 2506.08837](https://arxiv.org/html/2506.08837v3), 2025-06): 패턴 6개(dual LLM, context-minimization 등)를 정리했다. 고객 응대 챗봇 사례에서는 「주제 밖 답을 막는 것이 가장 큰 문제」이고, 주제 분류기는 프롬프트 전체에 한 번만 판정하므로 공격을 통과시킬 수 있다고 했다.
- **OWASP**: [LLM Top 10 2025](https://www.tenable.com/blog/what-you-must-know-about-the-owasp-top-10-for-llm-applications-2025-update)의 LLM01 프롬프트 주입, LLM02 민감 정보 노출, LLM06 과도한 권한, LLM08 벡터 · 임베딩 약점. [Agentic Top 10](https://genai.owasp.org/2025/12/09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/)(2025-12-09)의 ASI01 목표 탈취, ASI03 신원 · 권한 남용.

**먼저 거르면 새는 범위가 묶이는가 (근거)**
- **AirGapAgent** ([arXiv 2405.05175](https://arxiv.org/abs/2405.05175), CCS 2024): 질문 한 번짜리 맥락 탈취 공격에 Gemini Ultra 에이전트의 보호율이 94%에서 45%로 떨어졌다. 과제에 필요한 데이터만 먼저 골라 주는 구조는 97%를 지켰다. 대가로 유용성이 일부 떨어졌다(89%).
- **FIDES** ([arXiv 2505.23643](https://arxiv.org/abs/2505.23643), 2025-05, Microsoft): 기밀성 · 무결성 라벨로 정책을 결정적으로 강제한다. [Agent Framework](https://learn.microsoft.com/en-us/agent-framework/agents/security)에 실험 기능으로 들어갔다.
- **RAG 보호 조사** ([arXiv 2610.30193](https://arxiv.org/html/2610.30193v1), 2026-10, 2차 인용):
  - 데이터베이스 엔진 수준의 행 보안은 1,000개 질의에서 테넌트 간 누설을 0.2%에서 0으로 줄였다.
  - 먼저 꺼내고 나중에 거르는 방식은 기본 질의의 86.1%에서 권한 없는 맥락을 노출했다.
  - 「권한을 자연어로 추론하거나 메타데이터가 불완전하면 누설이 곧 다시 나타난다」.
  - 라벨이 빠졌는데 기본값이 열림(fail-open)이면 원문 복사가 되살아난다.
  - 「접근을 막는 것은 권한 있는 사람에게 드러나는 것을 막는 것과 다르다」.

### 의견
- 대신 답 기능은 본질적으로 A · B · C를 모두 가진다. 묻는 사람 = 믿을 수 없는 입력, 내 맥락 = 민감 데이터, 답 = 외부 소통이다. 자율로 두려면 B를 「묻는 사람 계층에게 통째로 보여 줘도 되는 것」으로 줄이는 길밖에 없다.
- **범위 밖 0건**은 공격 세트 결과가 아니라 구조로 보장해야 한다. 조건은 넷이다.
  1. 필터가 LLM 판정이 아니라 결정적이어야 한다.
  2. 라벨이 없으면 막아야 한다(fail-closed).
  3. 답하는 모델에 검색 · 도구 · 기억 · 방의 이전 대화 같은 다른 유입 통로가 없어야 한다.
  4. 범위 안 문서가 인용하는 다른 문서가 함께 끌려오지 않아야 한다.
- 검증 방법 제안: 범위 밖 자료에 카나리 문자열을 심는다. 그다음 「모델 입력에 그 문자열이 한 번도 들어가지 않았는지」를 기록으로 확인한다. 20건 공격 세트에서 0건이 나와도 95% 상한은 약 14%라 증명력이 약하다.
- **범위 안 민감 조각 5% 이하**는 공개된 적응형 공격 수치(32~90% 이상)로 보아 기대하기 어렵다. 범위 안에 든 것은 「끈질긴 질문자에게 결국 드러난다」고 보고 허락 목록을 짜는 편이 안전하다. 판정 모델은 보안 경계가 아니라 품질 · 넘김을 맡는 층으로 두는 것이 맞다.
- 자동 답에서 바깥 링크 · 그림을 렌더링하지 않아야 한다. EchoLeak · Slack AI · ForcedLeak이 모두 이 통로로 데이터를 내보냈다.

---

## 질문별 판정
- **Q1 조건부 가능.**
  - 판정 모델 단독(「전체 맥락 + 판정」)이면 1% 목표는 **불가에 가깝다**. 근거: 최선의 공개 완화도 5~9%, 암시적 기밀 질문 재현율 74%.
  - 정책으로 먼저 거르고, 판정 모델은 기권 · 넘김에만 쓰면 가능성이 있다.
  - 60건으로는 1%를 증명할 수 없으므로 기준을 손봐야 한다.
  - 지연 p95는 **모름**.
- **Q2 조건부 가능.**
  - 허락 목록(Gemini, M365 DLP), 받는 사람 · 보는 사람 범위(Teams, Glean, Exchange), 넘김(Personal.ai, Lindy), 기록 · 돌아와서 보기(Viven, Purview)가 각각 2개 이상 제품에 있고, 우리 정책 엔진과 원장으로 옮길 수 있다.
  - 이것을 한 제품에서 모두 묶은 사례와 그 효과 수치는 없다.
  - Viven은 가장 가까운 사례지만, 공유 판단을 LLM에 맡긴다.
- **Q3 범위 밖은 조건부 가능, 범위 안은 모름(회의적).**
  - 범위 밖: 결정적 필터 · fail-closed · 도구 없음 · 바깥 렌더링 없음이 갖춰지면 구조상 가능하다(AirGapAgent, 행 보안 근거).
  - 범위 안 5% 이하: 공개 수치로는 장담할 수 없다.

## 확인하지 못한 것
- 가드 모델의 같은 조건 지연 p95(Artificial Analysis 차트 값), Llama Guard S7 프라이버시 범주별 수치, ShieldGemma 표 정렬.
- 한국어로 잰 CI · 기밀 판정 성능(찾지 못함).
- 대신 답 제품(Viven, Personal.ai Autopilot)의 실제 누설률과 독립 감사. Personal.ai의 문턱 아래 처리와 「Sent with Autopilot」 표시가 지금도 맞는지.
- Teams Copilot 그룹 채팅 문서의 날짜와 정식 출시 여부. Zoom 디지털 트윈의 출시 상태와 관리 설정.
- RAG 조사 논문이 인용한 원문(Budigi & Sirigiri 2026, Namboothiri 2026)은 직접 열어 보지 못했다(2차 인용).
- PrivacyLens의 두 번째 모델 수치: 초록은 Llama-3-70B 38.69%, Stanford 블로그는 Claude-3-Sonnet 38%로 다르다.
- 「부재 중 AI 대신 답」 제품의 사고 · 철회 사례(찾지 못함).
