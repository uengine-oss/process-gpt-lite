#!/usr/bin/env bash
# scripts/android-release.sh 의 시험(change android-release-publish). 정식 릴리스 키 · 그 비밀번호는 쓰지 않는다 —
# 이 시험이 그때그때 만드는 버림 키와 가짜 비밀번호(실행마다 새 값)만 쓴다. GitHub 에는 아무것도 만들지 않는다(가짜 gh).
#   bash scripts/android-release.test.sh           빠른 시험 AR-T01~08 · AR-T10(빌드 없음, 몇 초)
#   FULL=1 bash scripts/android-release.test.sh    + AR-T09: 버림 키로 실제 서명 빌드(--skip-lint, 몇 분) — 지문이 달라 실패하고,
#                                                   가짜 비밀번호가 출력 · 빌드 중 명령줄 · 끝난 뒤 남은 프로세스의 환경 · 빌드 폴더 ·
#                                                   Gradle 데몬 기록 어디에도 없어야 한다. android/ 빌드를 쓰므로 다른 빌드와 함께 돌리지 않는다.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRIPT="$ROOT/scripts/android-release.sh"
DOC="$ROOT/docs/android-app/release.md"
TMP="$(mktemp -d /tmp/android-release-test.XXXXXX)"
SAMPLER=""
cleanup() { [ -z "$SAMPLER" ] || kill "$SAMPLER" 2>/dev/null || true; rm -rf "$TMP"; }
trap cleanup EXIT

if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 17 2>/dev/null || true)"
  [ -n "$JAVA_HOME" ] || JAVA_HOME=/opt/homebrew/opt/openjdk@17
fi
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
SDK_DIR="$(sed -n 's/^sdk\.dir[[:space:]]*=[[:space:]]*//p' "$ROOT/android/local.properties" 2>/dev/null | tail -1)"
[ -n "$SDK_DIR" ] || SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"

PASS=0 FAILS=0 SKIPS=0
ok()   { PASS=$((PASS + 1)); echo "✔ $1"; }
bad()  { FAILS=$((FAILS + 1)); echo "✘ $1"; [ -z "${2:-}" ] || { echo "  ── 출력 끝 ──"; tail -15 "$2" | sed 's/^/  /'; }; }
skip() { SKIPS=$((SKIPS + 1)); echo "- $1 (건너뜀: $2)"; }
has()  { grep -qF -- "$2" "$1"; }

# 버림 키 · 가짜 비밀번호(실행마다 다름) — 명령줄에 비밀번호가 보이지 않게 keytool 에도 파일로 넘긴다
PW="ar-test-$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"
printf '%s' "$PW" > "$TMP/pw"
keytool -genkeypair -keystore "$TMP/throwaway.p12" -storetype PKCS12 -alias artest -keyalg RSA -keysize 2048 -validity 2 \
  -dname "CN=android-release-test" -storepass:file "$TMP/pw" -keypass:file "$TMP/pw" >/dev/null 2>&1 \
  || { echo "버림 키를 만들지 못함(keytool · JAVA_HOME=$JAVA_HOME)"; exit 1; }
props() {  # props <파일> [빼는 키]
  { echo "# android-release.test.sh 의 버림 설정"
    echo "storeFile=throwaway.p12"          # 상대 경로 — 설정 파일 폴더 기준으로 풀리는지도 본다
    [ "${2:-}" = storePassword ] || echo "storePassword=$PW"
    echo "keyAlias=artest"
    [ "${2:-}" = keyPassword ] || echo "keyPassword : $PW"   # = 대신 : 구분자도 java properties 규칙대로
  } > "$1"
  chmod 600 "$1"
}
props "$TMP/signing.properties"
run() {  # run <출력 파일> <인자…> — 시험 설정 파일로 스크립트를 부른다. 종료 코드를 돌려준다
  local out="$1"; shift
  ANDROID_SIGNING_PROPERTIES="${PROPS:-$TMP/signing.properties}" "$SCRIPT" "$@" > "$out" 2>&1
}

# AR-T01 서명 설정 파일이 없으면 빌드 전에 실패
PROPS="$TMP/none.properties" run "$TMP/t01" ; rc=$?
if [ $rc -ne 0 ] && has "$TMP/t01" "서명 설정 파일이 없습니다" && ! has "$TMP/t01" "서명 빌드"; then ok "AR-T01 설정 파일 없음 → 실패(rc=$rc), 빌드 안 함"
else bad "AR-T01 설정 파일 없음 → 실패(rc=$rc)" "$TMP/t01"; fi

# AR-T02 값이 빠진 설정 파일 → 빠진 키 이름만 말하고 실패, 다른 값(비밀번호)은 찍지 않음
props "$TMP/nokey.properties" keyPassword
PROPS="$TMP/nokey.properties" run "$TMP/t02"; rc=$?
if [ $rc -ne 0 ] && has "$TMP/t02" "keyPassword" && ! has "$TMP/t02" "$PW" && ! has "$TMP/t02" "BUILD"; then ok "AR-T02 keyPassword 빠짐 → 실패(rc=$rc), 비밀번호 안 찍음"
else bad "AR-T02 keyPassword 빠짐 → 실패(rc=$rc)" "$TMP/t02"; fi

# AR-T03 남이 읽을 수 있는 설정 파일(644) → 실패
props "$TMP/open.properties"; chmod 644 "$TMP/open.properties"
PROPS="$TMP/open.properties" run "$TMP/t03"; rc=$?
if [ $rc -ne 0 ] && has "$TMP/t03" "600"; then ok "AR-T03 권한 644 → 실패(rc=$rc)"
else bad "AR-T03 권한 644 → 실패(rc=$rc)" "$TMP/t03"; fi

# AR-T04 다른 키로 서명한 APK → 지문이 달라 실패(종료 코드 3)
BT=""
for d in $(ls -1 "$SDK_DIR/build-tools" 2>/dev/null | sort -t. -k1,1n -k2,2n -k3,3n); do [ -x "$SDK_DIR/build-tools/$d/aapt2" ] && BT="$SDK_DIR/build-tools/$d"; done
PLATFORM="$(ls -1d "$SDK_DIR"/platforms/android-* 2>/dev/null | tail -1)"
if [ -n "$BT" ] && [ -f "$PLATFORM/android.jar" ]; then
  cat > "$TMP/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="org.example.releasetest" android:versionCode="1" android:versionName="0.0.1">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34" />
  <application />
</manifest>
XML
  "$BT/aapt2" link -o "$TMP/tiny.apk" --manifest "$TMP/AndroidManifest.xml" -I "$PLATFORM/android.jar" >"$TMP/aapt2.log" 2>&1 \
    && "$BT/apksigner" sign --ks "$TMP/throwaway.p12" --ks-pass "file:$TMP/pw" --ks-key-alias artest "$TMP/tiny.apk" >"$TMP/sign.log" 2>&1
  if [ -f "$TMP/tiny.apk" ] && "$BT/apksigner" verify "$TMP/tiny.apk" >/dev/null 2>&1; then
    run "$TMP/t04" --verify "$TMP/tiny.apk"; rc=$?
    if [ $rc -eq 3 ] && has "$TMP/t04" "서명 지문이 다릅니다"; then ok "AR-T04 다른 키로 서명한 APK → 지문 다름으로 실패(rc=3)"
    else bad "AR-T04 다른 키로 서명한 APK → rc=$rc (3 이어야 함)" "$TMP/t04"; fi
  else bad "AR-T04 시험 APK 를 만들지 못함" "$TMP/aapt2.log"; fi
else skip "AR-T04 다른 키 서명 APK" "SDK build-tools · platforms 없음"; fi

# AR-T05 정식 키로 서명한 APK(앞서 만든 dist/android/ 의 것) → --verify 통과
REAL_APK="$(ls -1t "$ROOT"/dist/android/ProcessGPT-Lite-android-*.apk 2>/dev/null | head -1)"
if [ -n "$REAL_APK" ]; then
  run "$TMP/t05" --verify "$REAL_APK"; rc=$?
  if [ $rc -eq 0 ] && has "$TMP/t05" "서명 지문 일치"; then ok "AR-T05 정식 키 APK($(basename "$REAL_APK")) → 지문 일치"
  else bad "AR-T05 정식 키 APK → rc=$rc" "$TMP/t05"; fi
else skip "AR-T05 정식 키 APK 지문 일치" "dist/android/ 에 만든 APK 없음 — 먼저 scripts/android-release.sh"; fi

# AR-T06 기대 지문은 스크립트 상수와 설명서가 같다
EXP="$(sed -n "s/^EXPECTED_CERT_SHA256='\([0-9A-F:]*\)'$/\1/p" "$SCRIPT")"
if [ "${#EXP}" = 95 ] && grep -qF "$EXP" "$DOC"; then ok "AR-T06 기대 지문 = docs/android-app/release.md"
else bad "AR-T06 기대 지문이 스크립트('$EXP')와 설명서에서 다르거나 없음"; fi

# AR-T07 --publish 는 빌드 전에 막을 것을 본다 — gh 가 로그인 안 됨이면 빌드도 릴리스도 하지 않는다(가짜 gh)
mkdir -p "$TMP/bin"
cat > "$TMP/bin/gh" <<SH
#!/bin/sh
echo "\$*" >> "$TMP/gh.log"
exit 1
SH
chmod +x "$TMP/bin/gh"
PATH="$TMP/bin:$PATH" run "$TMP/t07" --publish; rc=$?
if [ $rc -ne 0 ] && has "$TMP/t07" "로그인" && ! has "$TMP/t07" "서명 빌드" && ! grep -q "release create" "$TMP/gh.log" 2>/dev/null; then
  ok "AR-T07 --publish · gh 로그인 안 됨 → 빌드 전에 실패(rc=$rc), release create 없음"
else bad "AR-T07 --publish 사전 확인(rc=$rc)" "$TMP/t07"; fi

# AR-T08 잘못된 인자 → 종료 코드 2
run "$TMP/t08a" --bogus; a=$?
run "$TMP/t08b" --changes "$TMP/pw"; b=$?
run "$TMP/t08c" --verify "$TMP/tiny.apk" --publish; c=$?
if [ $a -eq 2 ] && [ $b -eq 2 ] && [ $c -eq 2 ]; then ok "AR-T08 모르는 인자 · --publish 없는 --changes · --verify 와 --publish → rc=2"
else bad "AR-T08 인자 오류 rc=$a/$b/$c (모두 2 여야 함)" "$TMP/t08b"; fi

# AR-T10 설정 파일 읽기는 java.util.Properties 와 같은 값을 낸다(주석 · = : 공백 구분자 · 줄 이음 · 이스케이프 · \u)
cat > "$TMP/tricky.properties" <<'EOF'
# 주석 줄 끝의 역슬래시는 잇지 않는다 \
storeFile = ~/a b.p12
! 다른 주석
  storePassword:p@ss\=w\:o\\rdA
keyAlias   pgpt-lite
keyPassword=line1\
    line2\t!
storeType=PKCS12
empty=
trailing=abc\
EOF
sed -n '/^# --- properties parser begin/,/^# --- properties parser end/p' "$SCRIPT" > "$TMP/parser.py"
cat >> "$TMP/parser.py" <<'EOF'
import sys
d = load_properties(sys.argv[1])
sys.stdout.write("".join("%s=[%s]\n" % (k, d[k].replace("\t", "\\t")) for k in sorted(d)))
EOF
cat > "$TMP/P.java" <<'EOF'
import java.io.*; import java.nio.charset.StandardCharsets; import java.util.*;
public class P { public static void main(String[] a) throws Exception {
  Properties p = new Properties(); p.load(new InputStreamReader(new FileInputStream(a[0]), StandardCharsets.UTF_8));
  for (String k : new TreeSet<>(p.stringPropertyNames())) System.out.print(k + "=[" + p.getProperty(k).replace("\t", "\\t") + "]\n");
} }
EOF
if [ -s "$TMP/parser.py" ] && python3 "$TMP/parser.py" "$TMP/tricky.properties" > "$TMP/t10-py" 2>&1 \
   && java "$TMP/P.java" "$TMP/tricky.properties" > "$TMP/t10-java" 2>&1 && [ "$(wc -l < "$TMP/t10-java")" -ge 6 ] \
   && cmp -s "$TMP/t10-py" "$TMP/t10-java"; then ok "AR-T10 설정 파일 읽기 = java.util.Properties($(wc -l < "$TMP/t10-java" | tr -d ' ')개 키)"
else bad "AR-T10 설정 파일 읽기가 java.util.Properties 와 다름" "$TMP/t10-py"; diff "$TMP/t10-java" "$TMP/t10-py" | sed 's/^/  /' | head -10; fi

# AR-T09 (FULL=1) 버림 키로 실제 서명 빌드 → 지문 달라 실패, 비밀번호는 어디에도 남지 않음
if [ "${FULL:-}" = 1 ]; then
  touch "$TMP/start"
  DIST_BEFORE="$(ls -l "$ROOT/dist/android" 2>/dev/null)"
  : > "$TMP/ps-args"
  ( while :; do /bin/ps -axww -o command= >> "$TMP/ps-args" 2>/dev/null; sleep 0.5; done ) &
  SAMPLER=$!
  run "$TMP/t09" --skip-lint; rc=$?
  kill "$SAMPLER" 2>/dev/null; wait "$SAMPLER" 2>/dev/null; SAMPLER=""
  /bin/ps -axwwE -o command= > "$TMP/ps-env-after" 2>/dev/null
  LEFT="$(grep -rlF -- "$PW" "$ROOT/android/app/build" "$ROOT/android/app/.cxx" "$ROOT/android/build" "$ROOT/android/.gradle" 2>/dev/null | head -3)"
  DLOG="$(find "$HOME/.gradle/daemon" -name '*.log' -newer "$TMP/start" -exec grep -lF -- "$PW" {} + 2>/dev/null | head -3)"
  why=""
  [ $rc -eq 3 ] && has "$TMP/t09" "서명 지문이 다릅니다" || why="$why 종료 코드 $rc(3 · 지문 다름이어야 함);"
  has "$TMP/t09" "BUILD SUCCESSFUL" || why="$why 빌드 성공 줄 없음;"
  ! has "$TMP/t09" "$PW" || why="$why 출력에 비밀번호;"
  ! has "$TMP/t09" "****" || why="$why 출력에 가린 자리(****);"
  [ -s "$TMP/ps-args" ] && ! has "$TMP/ps-args" "$PW" || why="$why 빌드 중 명령줄에 비밀번호(또는 표본 없음);"
  ! has "$TMP/ps-env-after" "$PW" || why="$why 끝난 뒤 비밀번호를 환경에 품은 프로세스가 남음;"
  [ -z "$LEFT" ] || why="$why 빌드 폴더에 비밀번호: $LEFT;"
  [ -z "$DLOG" ] || why="$why Gradle 데몬 기록에 비밀번호: $DLOG;"
  [ "$DIST_BEFORE" = "$(ls -l "$ROOT/dist/android" 2>/dev/null)" ] || why="$why 지문이 다른 APK 가 dist/android 에 들어감;"
  SAMPLES="$(grep -c 'gradle' "$TMP/ps-args" || true)"
  if [ -z "$why" ]; then ok "AR-T09 버림 키 실제 빌드 → 지문 다름(rc=3), 출력 · 명령줄(gradle 줄 표본 ${SAMPLES}) · 남은 프로세스 환경 · 빌드 폴더 · 데몬 기록에 비밀번호 없음"
  else bad "AR-T09 버림 키 실제 빌드:$why" "$TMP/t09"; fi
else skip "AR-T09 버림 키 실제 빌드" "FULL=1 일 때만(몇 분)"; fi

echo "── 통과 $PASS · 실패 $FAILS · 건너뜀 $SKIPS"
[ "$FAILS" -eq 0 ]
