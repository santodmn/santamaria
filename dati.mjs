import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore({ name: "affitti", consistency: "strong" });
  const p = new URL(req.url).searchParams.get("p");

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
    await store.setJSON(p, v);
  } else if (req.method === "DELETE") {
    await store.delete(p);
  } else {
    return new Response("Metodo non ammesso", { status: 405 });
  }
  return Response.json({ ok: true });
};

export const config = { path: "/api/dati" };
