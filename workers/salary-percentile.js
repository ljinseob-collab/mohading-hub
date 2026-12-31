/**
 * 모하딩 세금 계산기 — 연봉 상위 % 익명 구간 집계 API (Cloudflare Worker + KV)
 *   엔드포인트: https://salary-percentile.ljinseob.workers.dev/
 *
 *   GET  /                 → { ok, total, buckets: { "b_0": 3, ... }, at }
 *   POST /  { bucket }     → 해당 버킷 +1 후 { ok, total, buckets, at, bucket }
 *   OPTIONS                → 204 (CORS 프리플라이트)
 *
 * 저장하는 것 (전부): 500만 원 단위 버킷 41개(0 ~ 2억 미만 40개 + 2억 이상 1개)의 정수 카운트와 합계 total 뿐.
 *   KV 바인딩 이름: STATS (namespace: salary-percentile-kv), 키 "buckets" = { total, buckets }
 *
 * 저장하지 않는 것: IP 주소, User-Agent, 쿠키, 정확한 연봉 원본, 타임스탬프별 개별 기록,
 *   기기 식별자, Referer, 세션 — 요청 본문에서 bucket 문자열 하나만 읽고 나머지는 버린다.
 *   Cloudflare의 요청 로그(플랫폼 기본 동작)도 이 Worker 코드가 만들거나 저장하는 것이 아니다.
 *
 * CORS: 허용 Origin 화이트리스트(https://mohading.com, https://www.mohading.com)에만 응답 헤더를 붙인다.
 *   페이지는 https://mohading.com/tax/salary/ 에서만 이 API를 호출한다.
 *
 * 표본이 30명 미만일 때는 %를 만들지 않고 인원만 보여 주는 것은 클라이언트(percentile-data.js)가 판단한다.
 */

const ALLOWED_ORIGINS = [
  "https://mohading.com",
  "https://www.mohading.com",
];

const STEP_MAN = 500;      // 500만 원 단위 (버킷 이름은 만원 단위: b_0, b_500, ..., b_19500, b_20000)
const MAX_I = 40;          // index 40 = 2억 원 이상
const KEY = "buckets";
const ALLOWED_BUCKETS = (() => {
  const set = new Set();
  for (let i = 0; i <= MAX_I; i++) set.add("b_" + i * STEP_MAN);
  return set;
})();

function corsHeaders(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  const h = { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
  if (ok) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Vary"] = "Origin";
    h["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

const json = (obj, status, origin) =>
  new Response(JSON.stringify(obj), { status: status || 200, headers: corsHeaders(origin) });

function sanitize(raw) {
  const buckets = {};
  if (!raw || typeof raw !== "object") return { total: 0, buckets };
  const src = raw.buckets && typeof raw.buckets === "object" ? raw.buckets : {};
  let total = 0;
  for (const k of ALLOWED_BUCKETS) {
    const v = Math.max(0, Math.floor(Number(src[k]) || 0));
    if (v > 0) { buckets[k] = v; total += v; }
  }
  return { total, buckets };
}

async function load(env) {
  try {
    return sanitize(await env.STATS.get(KEY, "json"));
  } catch (e) {
    return { total: 0, buckets: {} };
  }
}

async function save(env, state) {
  try {
    await env.STATS.put(KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    return false;
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.includes(origin);

    if (req.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403, headers: corsHeaders(origin) });
    }

    // 브라우저에서 다른 사이트가 만든 요청(Origin 이 화이트리스트 밖)은 거부한다.
    if (!allowed) {
      return json({ ok: false, error: "origin_not_allowed" }, 403, origin);
    }

    if (req.method === "GET") {
      const state = await load(env);
      return json({ ok: true, total: state.total, buckets: state.buckets, at: Date.now() }, 200, origin);
    }

    if (req.method !== "POST") {
      return json({ ok: false, error: "method_not_allowed" }, 405, origin);
    }

    let body = null;
    try { body = await req.json(); } catch (e) { body = null; }
    if (!body || typeof body !== "object") {
      return json({ ok: false, error: "bad_json" }, 400, origin);
    }

    const bucket = typeof body.bucket === "string" ? body.bucket : "";
    if (!ALLOWED_BUCKETS.has(bucket)) {
      return json({ ok: false, error: "bad_bucket" }, 400, origin);
    }

    const state = await load(env);
    state.buckets[bucket] = (state.buckets[bucket] || 0) + 1;
    state.total += 1;
    const saved = await save(env, state);
    if (!saved) {
      return json({ ok: false, error: "store_failed" }, 503, origin);
    }
    return json({ ok: true, total: state.total, buckets: state.buckets, at: Date.now(), bucket }, 200, origin);
  },
};
