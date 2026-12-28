"""합성 자료. 사람 · 회사 이름 없음. 시드 고정. 건 하나 = 끝난 단계 둘(접수 · 마무리) = 회사 테이블 한 행."""
import numpy as np, pyarrow as pa, pyarrow.parquet as pq, os, sys, uuid
SEED = 20261227
SYL = np.array([ord(c) for c in ''.join(chr(0xAC00 + i * 27) for i in range(400))], dtype=np.uint32)
def text(rng, n, size):            # 무작위 음절 + 여섯 글자에 하나꼴 띄어쓰기: 실제 글보다 덜 되풀이되고 덜 눌린다
    a = SYL[rng.integers(0, len(SYL), (n, size))]
    a[rng.random((n, size)) < 1 / 6] = 32
    a[:, 0] = a[:, -1] = SYL[7]
    return np.ascontiguousarray(a).view(f'<U{size}').ravel()
def uuids(rng, n):
    b = rng.bytes(16 * n); return [str(uuid.UUID(bytes=b[i * 16:i * 16 + 16], version=4)) for i in range(n)]
def make(n, out, chunk=250_000):
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(SEED)
    nc = max(50, n // 200)
    cust = uuids(rng, nc)
    pq.write_table(pa.table({'id': cust, 'name': [f'cust-{i:06d}' for i in range(nc)]}), f'{out}/customers.parquet')
    people = np.array(uuids(rng, 50)); cust = np.array(cust)
    t0 = np.datetime64('2023-12-01T00:00:00'); span = 3 * 365 * 86400
    w = None
    for at in range(0, n, chunk):
        m = min(chunk, n - at)
        # 접수 시각은 차례대로 늘어난다(실제로도 그렇게 쌓임)
        sec = ((at + np.sort(rng.random(m)) * m) / n * span).astype('int64')
        opened = t0 + sec.astype('timedelta64[s]')
        t = pa.table({
            'id': uuids(rng, m), 'case_id': uuids(rng, m), 's1': uuids(rng, m), 's2': uuids(rng, m),
            'customer_id': cust[rng.integers(0, nc, m)], 'title': text(rng, m, 18),
            'amount': (rng.lognormal(15, 1.2, m).astype('int64') // 1000 * 1000),
            'currency': np.where(rng.random(m) < .95, 'KRW', 'USD'),
            'kind': np.array(['k1', 'k2', 'k3', 'k4', 'k5'])[rng.integers(0, 5, m)],
            'region': np.array([f'r{i:02d}' for i in range(17)])[rng.integers(0, 17, m)],
            'channel': np.array(['web', 'mail', 'phone', 'visit'])[rng.integers(0, 4, m)],
            'stage': np.array(['won', 'lost', 'hold', 'open'])[rng.choice(4, m, p=[.35, .3, .1, .25])],
            'owner': people[rng.integers(0, 50, m)],
            'email': [f'u{x:010d}@example.invalid' for x in rng.integers(0, 10**10, m)],
            'phone': [f'000-{x:04d}-{y:04d}' for x, y in zip(rng.integers(0, 10**4, m), rng.integers(0, 10**4, m))],
            'opened_at': opened.astype('datetime64[us]'), 'closed_at': (opened + rng.integers(3600, 40 * 86400, m).astype('timedelta64[s]')).astype('datetime64[us]'),
            'note': text(rng, m, 110), 'result': text(rng, m, 160), 'edited': rng.random(m) < .05})
        w = w or pq.ParquetWriter(f'{out}/gen.parquet', t.schema, compression='zstd')
        w.write_table(t)
    w.close()
if __name__ == '__main__': make(int(sys.argv[1]), sys.argv[2])
