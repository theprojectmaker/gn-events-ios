// GN Events shared posts. Anyone can send a post; it stays hidden until an admin approves it.
// Storage is one KV namespace: "index" holds the post list, "img:<id>" holds each poster picture.
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type,x-admin",
  "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
};
const J = (d, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });

const MAX_IMAGE_B64 = 4_000_000; // about 3 MB of JPEG
const MAX_POSTS = 400;
const PER_IP_PER_DAY = 12;

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function onRequest({ request, env, params }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const path = (params.path || []).join("/");
  const method = request.method;
  const admin = !!env.ADMIN_CODE && same(request.headers.get("x-admin") || "", env.ADMIN_CODE);

  const load = async () => JSON.parse((await env.KV.get("index")) || "[]");
  const save = (list) => env.KV.put("index", JSON.stringify(list));

  try {
    if (path === "posts" && method === "GET") {
      const list = await load();
      return J(list.filter((p) => p.status === "live" || (admin && p.status === "pending")));
    }

    if (path === "admin/check") return J({ ok: admin }, admin ? 200 : 401);

    if (path === "posts" && method === "POST") {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const rlKey = `rl:${ip}:${day}`;
      const used = Number((await env.KV.get(rlKey)) || 0);
      if (!admin && used >= PER_IP_PER_DAY) return J({ error: "Too many posts today. Try again tomorrow." }, 429);

      const b = await request.json().catch(() => null);
      if (!b) return J({ error: "Bad request" }, 400);
      const title = str(b.title, 120);
      if (!title) return J({ error: "A title is needed" }, 400);
      const date = str(b.date, 10);
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return J({ error: "Date must look like 2026-12-24" }, 400);
      const url = str(b.url, 500);
      if (url && !/^https?:\/\//i.test(url)) return J({ error: "Links must start with http" }, 400);

      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      let image;
      if (typeof b.image === "string" && b.image.length) {
        if (b.image.length > MAX_IMAGE_B64) return J({ error: "That picture is too big" }, 413);
        const bin = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0));
        const jpeg = bin[0] === 0xff && bin[1] === 0xd8;
        const png = bin[0] === 0x89 && bin[1] === 0x50;
        if (!jpeg && !png) return J({ error: "Pictures must be JPEG or PNG" }, 400);
        await env.KV.put(`img:${id}`, bin, { metadata: { type: jpeg ? "image/jpeg" : "image/png" } });
        image = `/api/img/${id}`;
      }
      const ratio = Number(b.ratio);
      const iso = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v, 10)) ? str(v, 10) : undefined);
      const signupUrl = str(b.signupUrl, 500);
      if (signupUrl && !/^https?:\/\//i.test(signupUrl)) return J({ error: "The sign-up link must start with http" }, 400);
      let endDate = iso(b.endDate);
      if (endDate && (!date || endDate <= date)) endDate = undefined;
      const time = str(b.time, 40);
      const post = {
        id,
        kind: b.kind === "announcement" ? "announcement" : "event",
        title,
        body: str(b.body, 2000),
        date: date || undefined,
        endDate,
        time: time || undefined,
        endTime: time ? str(b.endTime, 40) || undefined : undefined,
        host: str(b.host, 120) || undefined,
        cost: str(b.cost, 60) || undefined,
        signup: b.signup ? true : undefined,
        signupUrl: b.signup ? signupUrl || undefined : undefined,
        signupContact: b.signup ? str(b.signupContact, 120) || undefined : undefined,
        signupBy: b.signup ? iso(b.signupBy) : undefined,
        location: str(b.location, 120) || undefined,
        url: url || undefined,
        image,
        ratio: image && ratio > 0.2 && ratio < 5 ? ratio : undefined,
        source: "manual",
        status: admin ? "live" : "pending",
        createdAt: new Date().toISOString(),
      };
      const list = await load();
      list.unshift(post);
      const kept = list.slice(0, MAX_POSTS);
      await save(kept);
      for (const old of list.slice(MAX_POSTS)) if (old.image) await env.KV.delete(`img:${old.id}`);
      if (!admin) await env.KV.put(rlKey, String(used + 1), { expirationTtl: 172800 });
      return J(post, 201);
    }

    const img = /^img\/([a-z0-9]+)$/.exec(path);
    if (img && method === "GET") {
      const { value, metadata } = await env.KV.getWithMetadata(`img:${img[1]}`, "arrayBuffer");
      if (!value) return new Response("Not found", { status: 404, headers: CORS });
      return new Response(value, {
        headers: { "content-type": metadata?.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable", ...CORS },
      });
    }

    const approve = /^posts\/([a-z0-9]+)\/approve$/.exec(path);
    if (approve && method === "POST") {
      if (!admin) return J({ error: "Admin only" }, 401);
      const list = await load();
      const p = list.find((x) => x.id === approve[1]);
      if (!p) return J({ error: "Not found" }, 404);
      p.status = "live";
      await save(list);
      return J(p);
    }

    const del = /^posts\/([a-z0-9]+)$/.exec(path);
    if (del && method === "DELETE") {
      if (!admin) return J({ error: "Admin only" }, 401);
      const list = await load();
      const p = list.find((x) => x.id === del[1]);
      await save(list.filter((x) => x.id !== del[1]));
      if (p?.image) await env.KV.delete(`img:${p.id}`);
      return J({ ok: true });
    }

    return J({ error: "Not found" }, 404);
  } catch (e) {
    return J({ error: "Server error" }, 500);
  }
}
