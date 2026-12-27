"""results/*.jsonl → 요약 표(마크다운). 줄 = (무엇, 안), 칸 = 건수. 값 = 중앙값 ms (p95, 20회 미만이면 최댓값)"""
import json, glob, sys, collections
R = collections.OrderedDict(); ns = set()
for f in sys.argv[1:]:
    for l in open(f):
        d = json.loads(l); ns.add(d['n'])
        k = (d['kind'], d['what'], d.get('plan', ''))
        if d['kind'] == 'time': v = f"{d['ms']:,} ({d['p95']:,}{'' if d['reps'] >= 20 else ' 최대'})"
        elif d['kind'] == 'once': v = f"{d['ms']:,}"
        elif d['kind'] == 'size': v = f"{d['bytes']/1e6:,.1f}"
        elif d['kind'] == 'note': v = str(d['value'])
        else: v = json.dumps({a: b for a, b in d.items() if a not in ('n', 'kind', 'what')}, ensure_ascii=False)
        R.setdefault(k, {})[d['n']] = v
ns = sorted(ns)
for kind, head in (('size', '용량 MB'), ('time', '시간 ms: 중앙값 (p95)'), ('once', '한 번 잰 시간 ms'), ('note', '확인한 값'), ('rewind', '기록으로 되돌리기')):
    print(f"\n## {head}\n\n| 무엇 | 안 | " + ' | '.join(f'{n:,}건' for n in ns) + ' |\n|---|---|' + '---|' * len(ns))
    for (k, w, p), v in sorted(R.items(), key=lambda x: (x[0][1] if kind == 'time' else 0)):
        if k == kind: print(f"| {w} | {p} | " + ' | '.join(v.get(n, '–') for n in ns) + ' |')
