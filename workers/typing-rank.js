/**
 * 모하딩 레트로 타자 — 실시간 TOP 100 순위표 API (Cloudflare Worker + KV)
 *
 *   GET  /api/typing-rank   → { ok, top: [{rank, nick, score, level}], at }
 *   POST /api/typing-rank   → body { nick, score, level } 를 검증·저장하고 갱신된 TOP 100 반환
 *
 * KV 바인딩 이름: RANKS (namespace: typing-rank-kv)
 * 저장 형태: 단일 키 "top10" = [{ n: 닉네임, s: 점수, l: 단계, t: 등록시각 }]  (최대 100개 유지)
 *   → 키 이름은 처음 만든 값("top10")을 그대로 쓴다. 이름을 바꾸면 기존 기록이 사라진다.
 * 같은 닉네임은 가장 높은 점수 하나만 남긴다(도배 방지). 닉네임 1~12자, 점수 0~99999 정수, 단계 1~99 정수.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
const KEY = "top10";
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

const byScore = (a, b) => (b.s - a.s) || (a.t - b.t);
const shape = (e, i) => ({ rank: i + 1, nick: e.n, score: e.s, level: e.l || 1 });
const board = (list) => list.slice(0, SHOW).map(shape);

async function readTop(env) {
  try {
    const raw = await env.RANKS.get(KEY, "json");
    return Array.isArray(raw) ? raw.filter((x) => x && x.n && typeof x.s === "number") : [];
  } catch (e) {
    return [];
  }
}

async function saveTop(env, list) {
  const top = list.slice().sort(byScore).slice(0, KEEP);
  try {
    await env.RANKS.put(KEY, JSON.stringify(top));
  } catch (e) { /* 저장 실패해도 응답은 계산된 목록으로 준다 */ }
  return top;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (req.method === "GET") {
      const top = (await readTop(env)).slice().sort(byScore);
      return out({ ok: true, top: board(top), at: Date.now() });
    }
    if (req.method !== "POST") return out({ ok: false, error: "method_not_allowed" }, 405);

    let body = null;
    try { body = await req.json(); } catch (e) { return out({ ok: false, error: "bad_json" }, 400); }
    if (!body || typeof body !== "object") return out({ ok: false, error: "bad_json" }, 400);

    const n = cleanNick(body.nick);
    const s = Number(body.score);
    const l = Number(body.level == null ? 1 : body.level);
    if (!n) return out({ ok: false, error: "bad_nick" }, 400);
    if (!Number.isInteger(s) || s < 0 || s > 99999) return out({ ok: false, error: "bad_score" }, 400);
    if (!Number.isInteger(l) || l < 1 || l > 99) return out({ ok: false, error: "bad_level" }, 400);

    const list = await readTop(env);
    const now = Date.now();
    const i = list.findIndex((e) => e.n === n);
    if (i >= 0) {
      if (list[i].s >= s) {
        const sorted = list.slice().sort(byScore);
        return out({
          ok: true, kept: true,
          rank: sorted.findIndex((e) => e.n === n) + 1,
          top: board(sorted),
        });
      }
      list[i] = { n, s, l, t: now };
    } else {
      list.push({ n, s, l, t: now });
    }

    const top = await saveTop(env, list);
    const rank = top.findIndex((e) => e.n === n) + 1;
    return out({ ok: true, rank: rank > 0 ? rank : null, top: board(top) });
  },
};
