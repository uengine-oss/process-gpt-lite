// What a Google connection that came back to a page may say went wrong (?google_error=<code>, server lib/googleAccount.js
// CONNECT_ERRORS): a fixed sentence for each code, nothing for any other value — a link must not put its own words on the app's pages
// (components/GoogleBack.vue, SettingsSheet.vue).
const WORDS = {
  expired: '연결 요청이 만료됐어요. 처음부터 다시 시도해 주세요.',
  other_browser: '이 브라우저에서 시작한 연결 요청이 아니에요. 처음부터 다시 시도해 주세요.',
  other_workspace: '다른 작업 공간에서 시작한 연결 요청이에요. 처음부터 다시 시도해 주세요.',
  denied: 'Google에서 허용하지 않았어요.',
  google_failed: 'Google 로그인에 실패했어요.',
  no_code: 'Google 인증 코드가 없어요.',
  client_removed: '이 회사의 Google 연결 설정이 지워졌어요. 관리자에게 알려 주세요.',
  exchange_failed: 'Google 인증 코드를 확인하지 못했어요. 다시 시도해 주세요.',
  unverified_email: 'Google에서 확인된 이메일 계정이 필요해요.',
  consent_no_sheets: '시트 쓰기 권한을 허용하지 않았어요. 패널의 「시트 쓰기 허용」을 다시 눌러, Google 화면에서 시트 편집을 허용해 주세요.',
  consent_no_drive_upload: 'Drive 에 파일 올리기 권한을 허용하지 않았어요. 채팅의 「Drive 에 올리기 허용」을 다시 눌러, Google 화면에서 Drive 파일 만들기를 허용해 주세요.',
  consent_no_gmail: '메일을 연결하려면 Gmail 읽기 권한이 필요해요. 다시 연결하면서 Gmail을 허용해 주세요.',
  consent_other_account: '다른 Google 계정으로 허용했어요. 지금 연결된 계정으로 다시 허용해 주세요(「시트 쓰기 허용」 · 「Drive 에 올리기 허용」). 연결은 그대로 두었어요.',
  consent_dropped_mail: '메일 권한을 빼면 메일 읽기가 멈춰요. 누른 단추(「시트 쓰기 허용」 · 「Drive 에 올리기 허용」)를 다시 누르고 Gmail 도 허용해 주세요. 연결은 그대로 두었어요.',
  failed: 'Google 연결을 마치지 못했어요. 다시 시도해 주세요.',
}
export const googleErrorText = (code) => (typeof code === 'string' && Object.hasOwn(WORDS, code) ? WORDS[code] : '')
