#!/usr/bin/env bash
# 안드로이드 앱 공개 릴리스 — 정식 키로 서명한 APK 를 만들고, 서명 지문을 확인하고, 내려받기 파일 · sha256 · 릴리스 본문을
# dist/android/ 에 둔다. --publish 면 GitHub 릴리스 「초안」까지 만든다(공개 전환은 사람이 GitHub 에서).
# 설명서(키 위치 · 백업 · 릴리스 순서): docs/android-app/release.md
#
#   scripts/android-release.sh                          clean assembleRelease(lint 포함) → 지문 확인 → dist/android/
#   scripts/android-release.sh --skip-lint              lint vital 을 빼고(-x lintVitalRelease) — lint 가 빌드를 막는 동안만
#   scripts/android-release.sh --publish [--changes <파일>]
#                                                       위에 더해 gh release create android-v<판> --draft
#                                                       (--changes: 「<판>에서 바뀐 점」 절에 넣을 마크다운 — 없으면 절을 뺌)
#   scripts/android-release.sh --verify <apk>           빌드 없이 그 APK 의 서명 지문만 확인
#
# 환경 변수
#   ANDROID_SIGNING_PROPERTIES  서명 설정 파일(기본 ~/.config/process-gpt-lite-android/signing.properties, 저장소 밖, 권한 600)
#                               java properties 꼴: storeFile · storePassword · keyAlias · keyPassword (선택 storeType)
#   JAVA_HOME                   JDK 17(없으면 macOS java_home -v 17 → /opt/homebrew/opt/openjdk@17)
#   ANDROID_HOME                android/local.properties 에 sdk.dir 이 없을 때의 SDK
#
# 비밀번호: 이 셸 스크립트는 비밀번호를 변수 · 명령줄 · 파일에 두지 않는다. 아래 파이썬 도우미가 설정 파일을 읽어 Gradle 자식
# 프로세스의 환경 변수(ORG_GRADLE_PROJECT_android.injected.signing.*)로만 넘기고, Gradle 출력에 그 값이 나오면 가리고 실패한다.
# 빌드 뒤 환경을 품은 프로세스가 남지 않게 Gradle 데몬(--no-daemon) · Kotlin 데몬(in-process)을 쓰지 않는다.
set -euo pipefail

# 정식 릴리스 키(~/.config/process-gpt-lite-android/release.jks, alias pgpt-lite)의 인증서 SHA-256 — docs/android-app/release.md 와 같아야 한다
# (scripts/android-release.test.sh 가 견준다). 키를 바꾸지 않는 한 바꾸지 않는다 — 바뀌면 설치된 앱이 업데이트를 받지 못한다.
EXPECTED_CERT_SHA256='DC:F0:83:75:8B:C6:EC:F4:7D:DC:34:49:53:3E:28:17:F6:10:C2:FB:F0:F9:8E:32:98:1C:2C:21:3A:7C:2F:EC'
RELEASE_REPO='uengine-oss/process-gpt-lite'
APK_PREFIX='ProcessGPT-Lite-android'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT/android"
DIST="$ROOT/dist/android"
SIGNING_PROPERTIES="${ANDROID_SIGNING_PROPERTIES:-$HOME/.config/process-gpt-lite-android/signing.properties}"

SKIP_LINT=0 PUBLISH=0 CHANGES="" VERIFY_APK=""
usage() { sed -n '6,11p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' >&2; }
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-lint) SKIP_LINT=1; shift;;
    --publish) PUBLISH=1; shift;;
    --changes) [ $# -ge 2 ] || { usage; exit 2; }; CHANGES="$2"; shift 2;;
    --verify) [ $# -ge 2 ] || { usage; exit 2; }; VERIFY_APK="$2"; shift 2;;
    -h|--help) usage; exit 0;;
    *) echo "모르는 인자: $1" >&2; usage; exit 2;;
  esac
done
if [ -n "$VERIFY_APK" ] && { [ "$PUBLISH" = 1 ] || [ "$SKIP_LINT" = 1 ] || [ -n "$CHANGES" ]; }; then
  echo "--verify 는 다른 인자와 함께 쓰지 않습니다" >&2; exit 2
fi
[ -z "$CHANGES" ] || [ "$PUBLISH" = 1 ] || { echo "--changes 는 --publish 와 함께 씁니다" >&2; exit 2; }
[ -z "$CHANGES" ] || [ -f "$CHANGES" ] || { echo "--changes 파일이 없습니다: $CHANGES" >&2; exit 2; }

fail() { echo "✘ $*" >&2; exit 1; }
step() { echo "▶ $*"; }

# ---- 도구: JDK 17 · 안드로이드 SDK · apksigner ----
if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 17 2>/dev/null || true)"
  [ -n "$JAVA_HOME" ] || [ ! -x /opt/homebrew/opt/openjdk@17/bin/java ] || JAVA_HOME=/opt/homebrew/opt/openjdk@17
fi
[ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ] || fail "JDK 17 을 찾지 못했습니다 — JAVA_HOME 을 정하세요"
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"

SDK_DIR=""
if [ -f "$ANDROID_DIR/local.properties" ]; then
  SDK_DIR="$(sed -n 's/^sdk\.dir[[:space:]]*=[[:space:]]*//p' "$ANDROID_DIR/local.properties" | tail -1)"
fi
[ -n "$SDK_DIR" ] || SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[ -n "$SDK_DIR" ] && [ -d "$SDK_DIR" ] || fail "안드로이드 SDK 를 찾지 못했습니다 — android/local.properties 의 sdk.dir 또는 ANDROID_HOME"
APKSIGNER=""
for d in $(ls -1 "$SDK_DIR/build-tools" 2>/dev/null | sort -t. -k1,1n -k2,2n -k3,3n); do
  [ -x "$SDK_DIR/build-tools/$d/apksigner" ] && APKSIGNER="$SDK_DIR/build-tools/$d/apksigner"
done
[ -n "$APKSIGNER" ] || fail "apksigner 가 없습니다 — SDK build-tools 를 설치하세요($SDK_DIR/build-tools)"

# ---- 서명 지문 확인: 서명자가 하나이고 그 인증서 SHA-256 이 정식 키의 것이어야 한다 ----
verify_cert() {
  local apk="$1" out digests count got
  [ -f "$apk" ] || fail "APK 가 없습니다: $apk"
  if ! out="$("$APKSIGNER" verify --print-certs "$apk" 2>&1)"; then
    printf '%s\n' "$out" >&2
    fail "apksigner 가 서명을 받아들이지 않습니다: $apk"
  fi
  digests="$(printf '%s\n' "$out" | sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: *//p' | tr 'abcdef' 'ABCDEF')"
  count="$(printf '%s\n' "$digests" | grep -c . || true)"
  [ "$count" = 1 ] || fail "서명자가 하나가 아닙니다(${count}): $apk"
  got="$(printf '%s' "$digests" | sed 's/../&:/g; s/:$//')"
  if [ "$got" != "$EXPECTED_CERT_SHA256" ]; then
    echo "✘ 서명 지문이 다릅니다 — 정식 릴리스 키로 서명하지 않은 APK 입니다: $apk" >&2
    echo "  기대: $EXPECTED_CERT_SHA256" >&2
    echo "  실제: $got" >&2
    exit 3
  fi
  echo "✔ 서명 지문 일치: $got"
}

if [ -n "$VERIFY_APK" ]; then
  verify_cert "$VERIFY_APK"
  exit 0
fi

# ---- 서명 설정 파일: 있는지 · 남이 못 읽는지(값은 여기서 읽지 않는다) ----
[ -f "$SIGNING_PROPERTIES" ] || fail "서명 설정 파일이 없습니다: $SIGNING_PROPERTIES (ANDROID_SIGNING_PROPERTIES 로 바꿀 수 있음 — docs/android-app/release.md)"
if [ "$(uname)" = Darwin ]; then MODE="$(stat -f '%Lp' "$SIGNING_PROPERTIES")"; else MODE="$(stat -c '%a' "$SIGNING_PROPERTIES")"; fi
case "$MODE" in
  600|400) ;;
  *) fail "서명 설정 파일 권한이 ${MODE} 입니다 — 600 으로(chmod 600 \"$SIGNING_PROPERTIES\")";;
esac

# ---- --publish 는 빌드 전에 막을 것을 먼저 본다(오래 빌드한 뒤 막히지 않게) ----
if [ "$PUBLISH" = 1 ]; then
  command -v gh >/dev/null || fail "--publish 에는 gh(GitHub CLI)가 필요합니다"
  gh auth status >/dev/null 2>&1 || fail "gh 가 로그인되어 있지 않습니다(gh auth login)"
  git -C "$ROOT" diff --quiet HEAD -- || fail "추적하는 파일에 커밋하지 않은 변경이 있습니다 — 릴리스는 커밋된 main 에서 만듭니다"
  git -C "$ROOT" fetch --quiet origin main || fail "origin main 을 받아 오지 못했습니다"
  git -C "$ROOT" merge-base --is-ancestor HEAD origin/main \
    || fail "지금 커밋($(git -C "$ROOT" rev-parse --short HEAD))이 origin/main 에 없습니다 — 릴리스는 병합된 main 에서 만듭니다"
fi

# ---- 빌드: 파이썬 도우미가 설정 파일을 읽어 Gradle 환경 변수로만 넘긴다 ----
GRADLE_ARGS=(--no-daemon --console=plain -Pkotlin.compiler.execution.strategy=in-process clean assembleRelease)
if [ "$SKIP_LINT" = 1 ]; then
  GRADLE_ARGS+=(-x lintVitalRelease)
  step "lint vital 을 뺍니다(--skip-lint) — lint 가 통과하는 main 에서는 빼지 마세요"
fi
step "서명 빌드: ./gradlew ${GRADLE_ARGS[*]} (서명 설정: $SIGNING_PROPERTIES)"

python3 - "$SIGNING_PROPERTIES" "$ANDROID_DIR" "${GRADLE_ARGS[@]}" <<'PY'
import os, signal, subprocess, sys

# --- properties parser begin (android-release.test.sh AR-T10 이 이 사이를 꺼내 java.util.Properties 와 견준다) ---
def die(msg, code=1):
    sys.stderr.write("✘ " + msg + "\n")
    sys.exit(code)

def unescape(s, where):
    out, i, n = [], 0, len(s)
    while i < n:
        c = s[i]
        if c != "\\":
            out.append(c); i += 1; continue
        if i + 1 >= n:
            break                                   # a lone trailing backslash is dropped (java.util.Properties)
        d = s[i + 1]
        if d == "u":
            h = s[i + 2:i + 6]
            if len(h) != 4 or any(ch not in "0123456789abcdefABCDEF" for ch in h):
                die("서명 설정 파일의 \\u 이스케이프가 잘못되었습니다(" + where + ")")
            out.append(chr(int(h, 16))); i += 6; continue
        out.append({"t": "\t", "n": "\n", "r": "\r", "f": "\f"}.get(d, d)); i += 2
    return "".join(out)

def load_properties(path):
    """java.util.Properties.load 와 같은 규칙(주석 # ! · 구분자 = : 공백 · 줄 이음 · 이스케이프). 값은 어디에도 찍지 않는다."""
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()
    props, i = {}, 0
    def odd_backslashes(t):
        k = len(t) - len(t.rstrip("\\"))
        return k % 2 == 1
    while i < len(lines):
        line = lines[i].lstrip(" \t\f"); i += 1
        if not line or line[0] in "#!":
            continue
        while odd_backslashes(line):
            line = line[:-1]
            if i >= len(lines):
                break
            line += lines[i].lstrip(" \t\f"); i += 1
        j, n = 0, len(line)
        while j < n:
            if line[j] == "\\":
                j += 2; continue
            if line[j] in "=: \t\f":
                break
            j += 1
        key = unescape(line[:j], "키")
        rest = line[j:].lstrip(" \t\f")
        if rest[:1] in ("=", ":"):
            rest = rest[1:].lstrip(" \t\f")
        props[key] = unescape(rest, key)
    return props
# --- properties parser end ---

props_path, android_dir, gradle_args = sys.argv[1], sys.argv[2], sys.argv[3:]
try:
    props = load_properties(props_path)
except UnicodeDecodeError:
    die("서명 설정 파일을 UTF-8 로 읽지 못했습니다: " + props_path)
except OSError as e:
    die("서명 설정 파일을 읽지 못했습니다: " + props_path + " (" + (e.strerror or "오류") + ")")

required = ["storeFile", "storePassword", "keyAlias", "keyPassword"]
missing = [k for k in required if not props.get(k)]
if missing:
    die("서명 설정 파일에 값이 없습니다: " + ", ".join(missing) + " (" + props_path + ")")

store = os.path.expanduser(props["storeFile"])
if not os.path.isabs(store):
    store = os.path.join(os.path.dirname(os.path.abspath(props_path)), store)
if not os.path.isfile(store):
    die("서명 설정 파일의 storeFile 이 가리키는 키 파일이 없습니다: " + store)

PREFIX = "ORG_GRADLE_PROJECT_android.injected.signing."
env = {k: v for k, v in os.environ.items() if not k.startswith(PREFIX)}   # only this file decides the signing
env[PREFIX + "store.file"] = store
env[PREFIX + "store.password"] = props["storePassword"]
env[PREFIX + "key.alias"] = props["keyAlias"]
env[PREFIX + "key.password"] = props["keyPassword"]
if props.get("storeType"):
    env[PREFIX + "store.type"] = props["storeType"]

secrets = sorted({props["storePassword"], props["keyPassword"]}, key=len, reverse=True)
proc = subprocess.Popen([os.path.join(android_dir, "gradlew")] + gradle_args, cwd=android_dir, env=env,
                        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
del env, props
masked = 0
try:
    for raw in proc.stdout:
        line = raw.decode("utf-8", "replace")
        for s in secrets:
            if s in line:
                masked += 1
                line = line.replace(s, "****")
        sys.stdout.write(line); sys.stdout.flush()
    rc = proc.wait()
except KeyboardInterrupt:
    proc.send_signal(signal.SIGINT)
    proc.wait()
    sys.exit(130)
if masked:
    die("Gradle 출력에 서명 비밀번호가 " + str(masked) + "번 나와 가렸습니다 — 빌드 설정을 확인하세요", 4)
if rc != 0:
    die("Gradle 빌드가 실패했습니다(종료 코드 " + str(rc) + ")", rc)
PY

# ---- 만든 APK · 판(versionName)은 AGP 가 남긴 output-metadata.json 에서 ----
OUT_DIR="$ANDROID_DIR/app/build/outputs/apk/release"
[ -f "$OUT_DIR/output-metadata.json" ] || fail "빌드 결과 정보가 없습니다: $OUT_DIR/output-metadata.json"
META="$(python3 -c '
import json, sys
e = json.load(open(sys.argv[1]))["elements"]
if len(e) != 1:
    sys.exit("✘ APK 가 하나가 아닙니다(%d)" % len(e))
print(e[0]["outputFile"]); print(e[0]["versionName"])
' "$OUT_DIR/output-metadata.json")" || fail "빌드 결과 정보를 읽지 못했습니다: $OUT_DIR/output-metadata.json"
APK_NAME="$(printf '%s\n' "$META" | sed -n 1p)"
VERSION="$(printf '%s\n' "$META" | sed -n 2p)"
BUILT_APK="$OUT_DIR/$APK_NAME"
case "$VERSION" in ''|*[!0-9A-Za-z.+-]*) fail "versionName 을 읽지 못했습니다: '$VERSION'";; esac

step "서명 지문 확인: $BUILT_APK"
verify_cert "$BUILT_APK"

# ---- dist/android/: 내려받기 파일 · sha256 · 릴리스 본문 ----
mkdir -p "$DIST"
NAME="$APK_PREFIX-$VERSION.apk"
rm -f "$DIST/$NAME" "$DIST/$NAME.sha256"
cp "$BUILT_APK" "$DIST/$NAME"
(cd "$DIST" && shasum -a 256 "$NAME" > "$NAME.sha256")
SHA256="$(cut -d' ' -f1 "$DIST/$NAME.sha256")"
NOTES="$DIST/release-notes-$VERSION.md"
TAG="android-v$VERSION"

{
  echo "Process GPT Lite 안드로이드 앱 ${VERSION}입니다. 회사의 Process GPT Lite 주소를 입력해 휴대폰에서도 대화 · 알림 · 업무를 이어서 이용합니다. Play 스토어를 거치지 않고 이 페이지에서 직접 배포합니다."
  echo
  echo "## 내려받기"
  echo
  echo "| 대상 | 파일 |"
  echo "|---|---|"
  echo "| 안드로이드 8.0 이상 · 64비트 ARM 휴대폰 | \`$NAME\` |"
  echo
  echo "\`$NAME.sha256\` 파일에는 APK 파일의 SHA-256 값이 들어 있습니다."
  if [ -n "$CHANGES" ]; then
    echo
    echo "## ${VERSION}에서 바뀐 점"
    echo
    cat "$CHANGES"
  fi
  echo
  echo "## 설치 방법"
  echo
  echo "1. 휴대폰 브라우저에서 이 페이지를 열고 \`$NAME\` 파일을 눌러 내려받습니다."
  echo "2. 내려받은 파일을 엽니다. 「출처를 알 수 없는 앱」을 설치할 수 없다는 안내가 나오면 「설정」을 누른 뒤, 파일을 연 앱(브라우저 또는 파일 앱)의 「이 출처 허용」을 켜고 돌아옵니다."
  echo "3. 「설치」를 누릅니다. Play 프로텍트가 앱 검사를 권하거나 알 수 없는 개발자의 앱이라고 알리면, 아래 「확인」 항목의 지문을 확인한 뒤 「앱 검사」 또는 「세부정보 더보기 › 무시하고 설치」를 선택합니다."
  echo "4. 앱을 열고 회사 Process GPT 주소(또는 회사 이름)를 입력합니다."
  echo
  echo "설치가 끝나면 2단계에서 켠 「이 출처 허용」은 다시 꺼도 됩니다."
  echo
  echo "## 이미 설치한 앱이 있다면"
  echo
  echo "- 이 페이지에서 받은 이전 버전 위에 설치하면 업데이트되며, 설정과 로그인 상태가 그대로 유지됩니다."
  echo "- 테스트용으로 따로 받은 앱(서명이 다른 버전)이 설치되어 있으면 「앱이 설치되지 않았습니다」 또는 「기존 패키지와 충돌」이 표시됩니다. 해당 앱을 삭제한 뒤 다시 설치하세요. 삭제하면 앱에 저장된 설정도 지워지므로 서버 주소부터 다시 입력합니다."
  echo
  echo "## 확인"
  echo
  echo "- 서명 인증서 SHA-256: \`$EXPECTED_CERT_SHA256\`"
  echo "- 파일 SHA-256: \`$SHA256\`"
  echo
  echo "PC에서 확인하려면 안드로이드 SDK의 \`apksigner verify --print-certs $NAME\` 명령이 보여 주는 「certificate SHA-256 digest」가 위 지문과 같은지 대소문자와 콜론은 무시하고 비교한 뒤, \`shasum -a 256 -c $NAME.sha256\` 명령의 실행 결과가 OK인지 확인합니다."
} > "$NOTES"

echo "✔ $DIST/$NAME"
echo "✔ $DIST/$NAME.sha256 ($SHA256)"
echo "✔ $NOTES"

if [ "$PUBLISH" = 1 ]; then
  if gh release view "$TAG" --repo "$RELEASE_REPO" >/dev/null 2>&1; then
    fail "$TAG 릴리스(초안 포함)가 이미 있습니다 — 판(versionName · versionCode)을 올리거나 GitHub 에서 그 릴리스를 정리하세요"
  fi
  TARGET="$(git -C "$ROOT" rev-parse HEAD)"
  step "GitHub 릴리스 초안: $TAG ($RELEASE_REPO, 커밋 ${TARGET:0:8})"
  gh release create "$TAG" --repo "$RELEASE_REPO" --draft --target "$TARGET" \
    --title "Process GPT Lite 안드로이드 $VERSION" --notes-file "$NOTES" \
    "$DIST/$NAME" "$DIST/$NAME.sha256"
  echo "✔ 초안을 만들었습니다 — 본문 · 자산을 확인한 뒤 GitHub 에서 공개로 바꾸세요(이 스크립트는 공개하지 않습니다)"
fi
