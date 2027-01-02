#!/bin/bash
# 벤치 결과 머리에 붙일 기기 · 런타임 정보(tech-spike bench-guide 4절)
echo "# 잰 때: $(date '+%Y-%m-%d %H:%M:%S %z')"
echo "# OS: $(sw_vers -productName 2>/dev/null) $(sw_vers -productVersion 2>/dev/null) ($(uname -sm))"
echo "# CPU: $(sysctl -n machdep.cpu.brand_string 2>/dev/null) · 코어 $(sysctl -n hw.ncpu 2>/dev/null)"
echo "# 메모리: $(( $(sysctl -n hw.memsize 2>/dev/null || echo 0) / 1073741824 ))GB"
echo "# 전원: $(pmset -g batt 2>/dev/null | head -1 | sed "s/.*'\(.*\)'.*/\1/")"
for c in "python3 --version" "node --version" "rustc --version" "go version" "java -version"; do
  v="$($c 2>&1 | head -1)" && echo "# ${c%% *}: $v"
done
