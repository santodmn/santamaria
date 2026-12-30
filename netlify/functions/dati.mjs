import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore({ name: "affitti", consistency: "strong" });
  const q = new URL(req.url).searchParams;
  const p = q.get("p");

  if (req.method === "GET") {
    const tutto = { prenotazioni: {}, settimane: {} };
    const { blobs } = await store.list();
    await Promise.all(blobs.map(async ({ key }) => {
      const [col, id] = key.split("/");
      const v = await store.get(key, { type: "json" });
      if (tutto[col] && v) tutto[col][id] = v;
    }));
    return Response.json(tutto, { headers: { "cache-control": "no-store" } });
  }

  if (!/^(prenotazioni|settimane)\/[\w-]{1,40}$/.test(p || "")) return new Response("Richiesta non valida", { status: 400 });

  if (req.method === "PUT") {
    const testo = await req.text();
    if (testo.length > 2000) return new Response("Troppo grande", { status: 413 });
    let v;
    try { v = JSON.parse(testo); } catch { return new Response("JSON non valido", { status: 400 }); }
    if (!v || typeof v.nome !== "string" || !v.nome.trim()) return new Response("Dati non validi", { status: 400 });
    const periodo = (k, x) => k.startsWith("settimane/")
      ? [k.slice(10), new Date(Date.parse(k.slice(10)) + 7 * 864e5).toISOString().slice(0, 10)]
      : [x.da, x.a];
    const [da, a] = periodo(p, v);
    if (!(da < a)) return new Response("Date non valide", { status: 400 });
    const vecchia = q.get("al_posto") || (q.get("modifica") ? p : null);
    if (vecchia && !(await store.get(vecchia, { type: "json" }))) return new Response("Prenotazione tolta", { status: 410 });
    const { blobs } = await store.list();
    for (const { key } of blobs) {
      const altro = await store.get(key, { type: "json" });
      if (!altro) continue;
      if (key === p) {
        if (q.get("nuovo") && JSON.stringify(altro) !== JSON.stringify(v)) return new Response("Esiste già", { status: 409 });
        continue;
      }
      if (key === q.get("al_posto")) continue;
      const [da2, a2] = periodo(key, altro);
      if (da < a2 && da2 < a) return new Response("Date occupate", { status: 409 });
    }
    await store.setJSON(p, v);
  } else if (req.method === "DELETE") {
    await store.delete(p);
  } else {
    return new Response("Metodo non ammesso", { status: 405 });
  }
  return Response.json({ ok: true });
};

export const config = { path: "/api/dati" };
