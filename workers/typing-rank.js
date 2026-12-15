/**
 * 모하딩 레트로 타자 — 실시간 TOP 100 순위표 API (Cloudflare Worker + KV)
 *
 *   🌧️ 산성비 (기본값, mode 없음)
 *     GET                        → { ok, top: [{rank, nick, score, level}], at }   KV "top10"
 *     POST { nick, score, level } → 검증·저장 후 갱신된 TOP 100 반환
 *     검증: 닉네임 1~12자, 점수 0~99999 정수, 단계 1~99 정수
 *
 *   📝 짧은 글 (12문장 완주 기록, mode=quote)
 *     GET  ?mode=quote                  → { ok, top: [{rank, nick, cpm, acc, eff}], at }   KV "top100_quote"
 *     POST { mode: "quote", nick, cpm, acc } → 검증·저장 후 갱신된 TOP 100 반환
 *     검증: 닉네임 1~12자, cpm 10~2000 정수, acc 0~100 정수
 *
 * KV 바인딩 이름: RANKS (namespace: typing-rank-kv)
 * 저장 형태
 *   "top10"        = [{ n: 닉네임, s: 점수, l: 단계, t: 등록시각 }]           (최대 100개)
 *   "top100_quote" = [{ n: 닉네임, c: 평균타수, a: 평균정확도, e: 유효점수, t: 등록시각 }] (최대 100개)
 *   → 산성비 키 이름은 처음 만든 값("top10")을 그대로 쓴다. 이름을 바꾸면 기존 기록이 사라진다.
 *
 * 정렬
 *   산성비    : 점수 내림차순 → 먼저 등록한 사람
 *   짧은 글   : 유효점수 eff 내림차순 → 정확도 내림차순 → 타수 내림차순 → 먼저 등록한 사람
 *   eff = Math.round(cpm * acc / 100) — 타수만 높고 정확도가 낮은 꼼수 기록을 눌러 앉히기 위한 값.
 *   같은 닉네임은 가장 좋은 기록 하나만 남긴다(도배 방지). 각 모드 100명까지 보관·반환.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
const KEY = { rain: "top10", quote: "top100_quote" };
const KEEP = 100;   // 서버에 보관하는 최대 인원
const SHOW = 100;   // 응답으로 내보내는 순위 수

const HDR = Object.assign({ "Content-Type": "application/json; charset=utf-8" }, CORS);
const out = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: HDR });

const cleanNick = (v) => Array.from(
  String(v == null ? "" : v)
    .replace(/[<>&]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
).slice(0, 12).join("");

const pickMode = (v) => (String(v == null ? "" : v).toLowerCase() === "quote" ? "quote" : "rain");

const byRain = (a, b) => (b.s - a.s) || (a.t - b.t);
const byQuote = (a, b) => (b.e - a.e) || (b.a - a.a) || (b.c - a.c) || (a.t - b.t);
const sorter = (m) => (m === "quote" ? byQuote : byRain);

const shape = (m) => (m === "quote"
  ? (e, i) => ({ rank: i + 1, nick: e.n, cpm: e.c, acc: e.a, eff: e.e })
  : (e, i) => ({ rank: i + 1, nick: e.n, score: e.s, level: e.l || 1 }));

const board = (m, list) => list.slice(0, SHOW).map(shape(m));

async function readTop(env, m) {
  try {
    const raw = await env.RANKS.get(KEY[m], "json");
    if (!Array.isArray(raw)) return [];
    return m === "quote"
      ? raw.filter((x) => x && x.n && typeof x.c === "number" && typeof x.a === "number" && typeof x.e === "number")
      : raw.filter((x) => x && x.n && typeof x.s === "number");
  } catch (e) {
    return [];
  }
}

async function saveTop(env, m, list) {
  const top = list.slice().sort(sorter(m)).slice(0, KEEP);
  try {
    await env.RANKS.put(KEY[m], JSON.stringify(top));
  } catch (e) { /* 저장 실패해도 응답은 계산된 목록으로 준다 */ }
  return top;
}

const rankIn = (top, n) => top.findIndex((e) => e.n === n) + 1 || null;

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (req.method === "GET") {
      const m = pickMode(new URL(req.url).searchParams.get("mode"));
      const top = (await readTop(env, m)).slice().sort(sorter(m));
      return out({ ok: true, mode: m, top: board(m, top), at: Date.now() });
    }
    if (req.method !== "POST") return out({ ok: false, error: "method_not_allowed" }, 405);

    let body = null;
    try { body = await req.json(); } catch (e) { return out({ ok: false, error: "bad_json" }, 400); }
    if (!body || typeof body !== "object") return out({ ok: false, error: "bad_json" }, 400);

    const m = pickMode(body.mode);
    const n = cleanNick(body.nick);
    if (!n) return out({ ok: false, error: "bad_nick" }, 400);

    const list = await readTop(env, m);
    const now = Date.now();

    if (m === "quote") {
      const c = Number(body.cpm);
      const a = Number(body.acc);
      if (!Number.isInteger(c) || c < 10 || c > 2000) return out({ ok: false, error: "bad_cpm" }, 400);
      if (!Number.isInteger(a) || a < 0 || a > 100) return out({ ok: false, error: "bad_acc" }, 400);
      const e = Math.round((c * a) / 100);

      const i = list.findIndex((x) => x.n === n);
      if (i >= 0) {
        if (list[i].e >= e) {
          const sorted = list.slice().sort(byQuote);
          return out({ ok: true, mode: m, kept: true, rank: rankIn(sorted, n), top: board(m, sorted) });
        }
        list[i] = { n, c, a, e, t: now };
      } else {
        list.push({ n, c, a, e, t: now });
      }

      const top = await saveTop(env, m, list);
      return out({ ok: true, mode: m, rank: rankIn(top, n), top: board(m, top) });
    }

    const s = Number(body.score);
    const l = Number(body.level == null ? 1 : body.level);
    if (!Number.isInteger(s) || s < 0 || s > 99999) return out({ ok: false, error: "bad_score" }, 400);
    if (!Number.isInteger(l) || l < 1 || l > 99) return out({ ok: false, error: "bad_level" }, 400);

    const i = list.findIndex((e) => e.n === n);
    if (i >= 0) {
      if (list[i].s >= s) {
        const sorted = list.slice().sort(byRain);
        return out({ ok: true, mode: m, kept: true, rank: rankIn(sorted, n), top: board(m, sorted) });
      }
      list[i] = { n, s, l, t: now };
    } else {
      list.push({ n, s, l, t: now });
    }

    const top = await saveTop(env, m, list);
    return out({ ok: true, mode: m, rank: rankIn(top, n), top: board(m, top) });
  },
};
