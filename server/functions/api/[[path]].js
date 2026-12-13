// GN Events shared posts. Anyone can send a post; it stays hidden until an admin approves it.
// Storage is one KV namespace: "index" holds the post list, "img:<id>" holds each poster picture,
// "devices" the phones that get a notification for each new post.
import ADMINS from "../../admins.json";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type,x-admin,x-account",
  "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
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

// Accounts live on the phone as an id plus a secret token; the server keeps only a hash of the token.
async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pub = (a) => ({ id: a.id, name: a.name, email: a.email, phone: a.phone, org: a.org, role: a.role, app: a.app, createdAt: a.createdAt, verified: a.verifiedEmail ? true : undefined });

// Admins: an account whose email is proven by Sign in with Apple and is on server/admins.json (stored
// as hashes, the repo is public) or in the ADMIN_EMAILS setting. Typing an email into an account proves nothing.
async function isAdminAcct(a, env) {
  if (!a?.verifiedEmail) return false;
  const e = a.verifiedEmail.toLowerCase();
  const extra = (env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  return extra.includes(e) || (ADMINS.sha256 || []).includes(await sha(e));
}

// Sign in with Apple: check the identity token the phone got from Apple.
const BUNDLE_ID = "com.solyapps.gnevents";
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
async function appleClaims(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const [h, p, sig] = parts;
  const header = JSON.parse(new TextDecoder().decode(b64u(h)));
  const claims = JSON.parse(new TextDecoder().decode(b64u(p)));
  const keys = (await (await fetch("https://appleid.apple.com/auth/keys")).json()).keys || [];
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok || claims.iss !== "https://appleid.apple.com" || claims.aud !== BUNDLE_ID || claims.exp * 1000 < Date.now()) return null;
  return claims;
}

// A notification to every phone that asked for them, through Expo's push service.
const PUSH_TOKEN = /^ExponentPushToken\[[A-Za-z0-9_-]{10,}\]$/;
async function notifyAll(env, origin, post) {
  const tokens = JSON.parse((await env.KV.get("devices")) || "[]");
  if (!tokens.length) return;
  const day = post.date
    ? new Date(post.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })
    : "";
  const subtitle = [post.kind === "announcement" ? "New announcement" : "New event", day, post.time].filter(Boolean).join(" · ");
  const text = (post.body || "").replace(/\s+/g, " ").trim();
  const body = (text.length > 160 ? text.slice(0, 157) + "…" : text) || [post.location, post.host].filter(Boolean).join(" · ") || subtitle;
  const image = post.image ? origin + post.image : undefined;
  const gone = new Set();
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    const msgs = batch.map((to) => ({
      to, title: post.title, subtitle, body, sound: "default", mutableContent: true, categoryId: "post",
      data: { postId: post.id, image },
    }));
    const r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(msgs),
    }).catch(() => null);
    const res = r ? await r.json().catch(() => null) : null;
    (res?.data || []).forEach((t, k) => { if (t?.details?.error === "DeviceNotRegistered") gone.add(batch[k]); });
  }
  if (gone.size) await env.KV.put("devices", JSON.stringify(tokens.filter((t) => !gone.has(t))));
}

export async function onRequest({ request, env, params, waitUntil }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const path = (params.path || []).join("/");
  const method = request.method;
  const codeAdmin = !!env.ADMIN_CODE && same(request.headers.get("x-admin") || "", env.ADMIN_CODE);
  const origin = new URL(request.url).origin;

  const load = async () => JSON.parse((await env.KV.get("index")) || "[]");
  const save = (list) => env.KV.put("index", JSON.stringify(list));
  const getAcct = async () => {
    const h = request.headers.get("x-account") || "";
    const [id, token] = h.split(".");
    if (!id || !token || !/^[a-z0-9]{16}$/.test(id)) return null;
    const a = JSON.parse((await env.KV.get(`acct:${id}`)) || "null");
    if (!a) return null;
    const hash = await sha(token);
    return same(a.tokenHash, hash) || (a.tokenHashes || []).some((t) => same(t, hash)) ? a : null;
  };
  const putAcct = (a) => env.KV.put(`acct:${a.id}`, JSON.stringify(a));
  const apps = async () => JSON.parse((await env.KV.get("apps")) || "[]");
  const ipDay = async (kind, max) => {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const k = `rl:${kind}:${ip}:${new Date().toISOString().slice(0, 10)}`;
    const used = Number((await env.KV.get(k)) || 0);
    if (used >= max) return false;
    await env.KV.put(k, String(used + 1), { expirationTtl: 172800 });
    return true;
  };

  const me = await getAcct();
  const meAdmin = await isAdminAcct(me, env);
  const admin = codeAdmin || meAdmin;
  const pubMe = (a) => ({ ...pub(a), role: meAdmin && a.id === me?.id ? "admin" : a.role });
  const goLive = (post) => { if (waitUntil) waitUntil(notifyAll(env, origin, post)); };

  try {
    if (path === "posts" && method === "GET") {
      const list = await load();
      return J(list.filter((p) => p.status === "live" || (admin && p.status === "pending")));
    }

    // ---- accounts ----
    if (path === "account" && method === "POST") {
      if (!(await ipDay("acct", 6))) return J({ error: "Too many new accounts from here today." }, 429);
      const b = await request.json().catch(() => null);
      const name = str(b?.name, 60);
      const email = str(b?.email, 120).toLowerCase();
      if (!name) return J({ error: "Add your name" }, 400);
      if (!EMAIL.test(email)) return J({ error: "That email doesn't look right" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const a = { id, name, email, phone: str(b?.phone, 30) || undefined, role: "member", createdAt: new Date().toISOString(), tokenHash: await sha(token) };
      await putAcct(a);
      return J({ account: pub(a), key: `${id}.${token}` }, 201);
    }
    // Sign in with Apple: makes an account, links one, or brings yours back on a new phone. It also
    // proves the email, which is what admin rights hang on.
    if (path === "account/apple" && method === "POST") {
      const b = await request.json().catch(() => null);
      const c = await appleClaims(b?.token).catch(() => null);
      if (!c?.sub) return J({ error: "Apple couldn't confirm the sign-in. Try again." }, 401);
      const email = c.email && (c.email_verified === true || c.email_verified === "true") ? String(c.email).toLowerCase() : undefined;
      const linked = await env.KV.get(`apple:${c.sub}`);
      let a = linked ? JSON.parse((await env.KV.get(`acct:${linked}`)) || "null") : null;
      let key;
      if (a) {
        if (me && me.id === a.id) key = undefined; // this phone is already signed in to it
        else {
          const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
          a.tokenHashes = [await sha(token), ...(a.tokenHashes || [])].slice(0, 6);
          key = `${a.id}.${token}`;
        }
      } else if (me) {
        a = me;
      } else {
        if (!(await ipDay("acct", 6))) return J({ error: "Too many new accounts from here today." }, 429);
        const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
        const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const name = str(b?.name, 60) || (email ? email.split("@")[0] : "") || "GN Events member";
        a = { id, name, email: email || "", role: "member", createdAt: new Date().toISOString(), tokenHash: await sha(token) };
        key = `${id}.${token}`;
      }
      a.appleSub = c.sub;
      if (email) { a.verifiedEmail = email; if (!a.email || !EMAIL.test(a.email)) a.email = email; }
      if (!a.name && b?.name) a.name = str(b.name, 60);
      await putAcct(a);
      await env.KV.put(`apple:${c.sub}`, a.id);
      const isAdm = await isAdminAcct(a, env);
      return J({ account: { ...pub(a), role: isAdm ? "admin" : a.role }, key });
    }
    if (path === "account") {
      const a = me;
      if (!a) return J({ error: "Signed out" }, 401);
      if (method === "GET") return J({ account: pubMe(a) });
      if (method === "PUT") {
        const b = await request.json().catch(() => ({}));
        if (b.name !== undefined) a.name = str(b.name, 60) || a.name;
        if (b.email !== undefined) {
          const e = str(b.email, 120).toLowerCase();
          if (!EMAIL.test(e)) return J({ error: "That email doesn't look right" }, 400);
          a.email = e;
        }
        if (b.phone !== undefined) a.phone = str(b.phone, 30) || undefined;
        await putAcct(a);
        return J({ account: pubMe(a) });
      }
      if (method === "DELETE") {
        await env.KV.delete(`acct:${a.id}`);
        if (a.appleSub) await env.KV.delete(`apple:${a.appleSub}`);
        await env.KV.put("apps", JSON.stringify((await apps()).filter((x) => x !== a.id)));
        return J({ ok: true });
      }
    }
    if (path === "apply" && method === "POST") {
      const a = me;
      if (!a) return J({ error: "Make an account first" }, 401);
      if (a.role === "poster" || meAdmin) return J({ account: pubMe(a) });
      const b = await request.json().catch(() => null);
      const org = str(b?.org, 100);
      const reason = str(b?.reason, 800);
      if (!org) return J({ error: "Say who you post for (a shul, school, group, or yourself)" }, 400);
      if (!reason) return J({ error: "Tell the admins what you'd post" }, 400);
      a.org = org;
      if (b?.phone) a.phone = str(b.phone, 30);
      a.app = { org, role: str(b?.role, 60) || undefined, reason, status: "pending", at: new Date().toISOString() };
      await putAcct(a);
      const list = (await apps()).filter((x) => x !== a.id);
      list.unshift(a.id);
      await env.KV.put("apps", JSON.stringify(list.slice(0, 300)));
      return J({ account: pubMe(a) });
    }
    if (path === "mine" && method === "GET") {
      const a = me;
      if (!a) return J({ error: "Signed out" }, 401);
      return J((await load()).filter((p) => p.by === a.id));
    }
    if (path === "admin/applications" && method === "GET") {
      if (!admin) return J({ error: "Admin only" }, 401);
      const out = [];
      for (const id of await apps()) {
        const a = JSON.parse((await env.KV.get(`acct:${id}`)) || "null");
        if (a?.app) out.push(pub(a));
      }
      return J(out);
    }
    const decide = /^admin\/applications\/([a-z0-9]{16})\/(approve|deny|revoke)$/.exec(path);
    if (decide && method === "POST") {
      if (!admin) return J({ error: "Admin only" }, 401);
      const a = JSON.parse((await env.KV.get(`acct:${decide[1]}`)) || "null");
      if (!a) return J({ error: "Not found" }, 404);
      const b = await request.json().catch(() => ({}));
      const ok = decide[2] === "approve";
      a.role = ok ? "poster" : "member";
      a.app = { ...(a.app || {}), status: ok ? "approved" : decide[2] === "revoke" ? "revoked" : "denied", note: str(b?.note, 300) || undefined, decidedAt: new Date().toISOString() };
      await putAcct(a);
      return J(pub(a));
    }

    if (path === "admin/check") return J({ ok: admin }, admin ? 200 : 401);

    // Phones that want a notification for each new post (Expo push tokens).
    if (path === "devices" && (method === "POST" || method === "DELETE")) {
      const b = await request.json().catch(() => null);
      const token = str(b?.token, 200);
      if (!PUSH_TOKEN.test(token)) return J({ error: "Bad token" }, 400);
      if (method === "POST" && !(await ipDay("dev", 20))) return J({ error: "Too many" }, 429);
      const list = JSON.parse((await env.KV.get("devices")) || "[]").filter((t) => t !== token && t !== b?.old);
      if (method === "POST") list.unshift(token);
      await env.KV.put("devices", JSON.stringify(list.slice(0, 20000)));
      return J({ ok: true });
    }

    // Turn a sent form into post fields (shared by new posts and edits).
    const fields = async (b, id, keepImage) => {
      const title = str(b.title, 120);
      if (!title) return { error: "A title is needed" };
      const date = str(b.date, 10);
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Date must look like 2026-12-24" };
      const url = str(b.url, 500);
      if (url && !/^https?:\/\//i.test(url)) return { error: "Links must start with http" };
      let image = keepImage;
      if (typeof b.image === "string" && b.image.length) {
        if (b.image.length > MAX_IMAGE_B64) return { error: "That picture is too big", status: 413 };
        const bin = Uint8Array.from(atob(b.image), (c) => c.charCodeAt(0));
        const jpeg = bin[0] === 0xff && bin[1] === 0xd8;
        const png = bin[0] === 0x89 && bin[1] === 0x50;
        if (!jpeg && !png) return { error: "Pictures must be JPEG or PNG" };
        await env.KV.put(`img:${id}`, bin, { metadata: { type: jpeg ? "image/jpeg" : "image/png" } });
        image = `/api/img/${id}?v=${Date.now().toString(36)}`;
      } else if (b.removeImage) {
        image = undefined;
        await env.KV.delete(`img:${id}`);
      }
      const ratio = Number(b.ratio);
      const iso = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v, 10)) ? str(v, 10) : undefined);
      const signupUrl = str(b.signupUrl, 500);
      if (signupUrl && !/^https?:\/\//i.test(signupUrl)) return { error: "The sign-up link must start with http" };
      let endDate = iso(b.endDate);
      if (endDate && (!date || endDate <= date)) endDate = undefined;
      const time = str(b.time, 40);
      return {
        post: {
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
          ratio: image ? (ratio > 0.2 && ratio < 5 ? ratio : undefined) : undefined,
        },
      };
    };

    if (path === "posts" && method === "POST") {
      const ip = request.headers.get("cf-connecting-ip") || "unknown";
      const day = new Date().toISOString().slice(0, 10);
      const rlKey = `rl:${ip}:${day}`;
      const used = Number((await env.KV.get(rlKey)) || 0);
      if (!admin && used >= PER_IP_PER_DAY) return J({ error: "Too many posts today. Try again tomorrow." }, 429);
      const acct = me;
      if (!admin && acct?.role !== "poster") return J({ error: "Only approved posters can post. Apply in Settings." }, 403);
      const b = await request.json().catch(() => null);
      if (!b) return J({ error: "Bad request" }, 400);
      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      const r = await fields(b, id);
      if (r.error) return J({ error: r.error }, r.status || 400);
      const post = {
        id,
        ...r.post,
        ratio: r.post.image ? Number(b.ratio) > 0.2 && Number(b.ratio) < 5 ? Number(b.ratio) : undefined : undefined,
        host: r.post.host || acct?.org || undefined,
        source: "manual",
        by: acct?.id,
        // Shown under the post; an admin's name is in bold.
        author: acct?.name || undefined,
        authorAdmin: meAdmin || undefined,
        status: admin ? "live" : "pending",
        createdAt: new Date().toISOString(),
      };
      const list = await load();
      list.unshift(post);
      const kept = list.slice(0, MAX_POSTS);
      await save(kept);
      for (const old of list.slice(MAX_POSTS)) if (old.image) await env.KV.delete(`img:${old.id}`);
      if (!admin) await env.KV.put(rlKey, String(used + 1), { expirationTtl: 172800 });
      if (post.status === "live") goLive(post);
      return J(post, 201);
    }

    // Edit: admins any post, posters their own (an edited post goes back for approval).
    const edit = /^posts\/([a-z0-9]+)$/.exec(path);
    if (edit && method === "PUT") {
      const acct = me;
      const list = await load();
      const i = list.findIndex((x) => x.id === edit[1]);
      if (i < 0) return J({ error: "Not found" }, 404);
      const old = list[i];
      if (!admin && !(acct && acct.role === "poster" && old.by === acct.id)) return J({ error: "You can only edit your own posts" }, 403);
      const b = await request.json().catch(() => null);
      if (!b) return J({ error: "Bad request" }, 400);
      const r = await fields(b, old.id, old.image);
      if (r.error) return J({ error: r.error }, r.status || 400);
      const ratio = Number(b.ratio) > 0.2 && Number(b.ratio) < 5 ? Number(b.ratio) : old.ratio;
      list[i] = { ...old, ...r.post, ratio: r.post.image ? ratio : undefined, status: admin ? old.status : "pending", editedAt: new Date().toISOString() };
      await save(list);
      return J(list[i]);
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
      const wasLive = p.status === "live";
      p.status = "live";
      await save(list);
      if (!wasLive) goLive(p);
      return J(p);
    }

    // Admins mark a post as important: it shows a star and comes first.
    const star = /^posts\/([a-z0-9]+)\/star$/.exec(path);
    if (star && method === "POST") {
      if (!admin) return J({ error: "Admin only" }, 401);
      const b = await request.json().catch(() => ({}));
      const list = await load();
      const p = list.find((x) => x.id === star[1]);
      if (!p) return J({ error: "Not found" }, 404);
      p.starred = b?.on === false ? undefined : true;
      await save(list);
      return J(p);
    }

    const del = /^posts\/([a-z0-9]+)$/.exec(path);
    if (del && method === "DELETE") {
      const list = await load();
      const p = list.find((x) => x.id === del[1]);
      if (!admin) {
        if (!p || !me || p.by !== me.id) return J({ error: "Admin only" }, 401);
      }
      await save(list.filter((x) => x.id !== del[1]));
      if (p?.image) await env.KV.delete(`img:${p.id}`);
      return J({ ok: true });
    }

    return J({ error: "Not found" }, 404);
  } catch (e) {
    return J({ error: "Server error" }, 500);
  }
}
