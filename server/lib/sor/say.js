// 회사 자료의 글 — L() 과 같고, 「이름」 뒤의 조사를 이름의 받침에 맞춘다: 「금액」을(를) → 「금액」을 (문법일 뿐, 뜻을 보지 않는다)
import { L as pick } from '../lang.js'
import { josa, ro } from '../josa.js'
const PAIRS = { '이(가)': ['이', '가'], '을(를)': ['을', '를'], '은(는)': ['은', '는'], '과(와)': ['과', '와'] }
export const fit = (s) => String(s).replace(/([^\s「」]+)(」?)(이\(가\)|을\(를\)|은\(는\)|과\(와\)|\(으\)로)/g, (_, w, q, p) => `${w}${q}${p === '(으)로' ? ro(w) : josa(w, ...PAIRS[p])}`)
export const L = (ko, en) => fit(pick(ko, en))
