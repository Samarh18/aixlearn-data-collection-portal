import { randomInt } from "node:crypto";
import { db, transaction } from "../db";
import { fail, readJson } from "../lib/http";
import { shortCodeMap } from "../lib/records";
import { audit, researcherRoute } from "../lib/researcher";

// Collection rounds and the lottery draws, kept on the server so that opening or closing a round really changes
// what students can do, and so that every draw and its winners are on record.

const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : null);

researcherRoute("research-rounds", "research/rounds", ["POST"], async (request, session) => {
  const body = await readJson(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const opens = day(body?.opens), closes = day(body?.closes);
  if (name.length < 1 || name.length > 60 || !opens || !closes || closes < opens) return fail(400, "invalid");
  const base = "R_" + (name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 20) || "ROUND");
  let id = base;
  for (let n = 2; (await db().query("SELECT 1 FROM rounds WHERE id = $1", [id])).rowCount; n++) id = `${base}_${n}`;
  const { rows } = await db().query(
    `INSERT INTO rounds (id, name, opens, closes, is_open) VALUES ($1, $2, $3, $4, false)
     RETURNING id, name, to_char(opens, 'YYYY-MM-DD') AS opens, to_char(closes, 'YYYY-MM-DD') AS closes, is_open AS open`,
    [id, JSON.stringify({ en: name, he: name, ar: name }), opens, closes]);
  await audit(session.email, "round added", `${id} ${opens} to ${closes}`);
  return { status: 201, jsonBody: { round: rows[0] } };
});

// Opening a round closes any other: only one is open at a time.
researcherRoute("research-round", "research/rounds/{id}", ["POST"], async (request, session) => {
  const body = await readJson(request);
  if (typeof body?.open !== "boolean") return fail(400, "invalid");
  const id = request.params.id;
  const found = await transaction(async client => {
    if (!(await client.query("SELECT 1 FROM rounds WHERE id = $1", [id])).rowCount) return false;
    if (body.open) await client.query("UPDATE rounds SET is_open = false WHERE id <> $1", [id]);
    await client.query("UPDATE rounds SET is_open = $2 WHERE id = $1", [id, body.open]);
    return true;
  });
  if (!found) return fail(404, "notFound");
  await audit(session.email, body.open ? "round opened" : "round closed", id);
  return { jsonBody: { ok: true } };
});

// A draw: every student with tickets is in the pool once per ticket, and each winner is taken out of the pool
// after winning. Done here, with the database's own ticket count, so the result is the one on record.
const draws = async () => {
  const short = await shortCodeMap();
  const { rows } = await db().query(
    `SELECT d.id, d.created_at AS "at", d.created_by AS "by", d.round_id AS round,
            coalesce(json_agg(json_build_object('pid', 'P' || p.id, 'code', p.code) ORDER BY w.ctid) FILTER (WHERE w.draw_id IS NOT NULL), '[]') AS winners,
            count(w.draw_id)::int AS "winnerCount"
     FROM draws d LEFT JOIN draw_winners w ON w.draw_id = d.id LEFT JOIN participants p ON p.id = w.participant_id
     GROUP BY d.id ORDER BY d.id DESC`);
  return rows.map(r => ({
    ...r,
    // A winner who withdrew later has no code any more.
    winners: (r.winners as { pid: string | null; code: string | null }[]).map(w => (w.pid && w.code ? { pid: w.pid, short: short.get(w.code) ?? w.code } : { pid: null, short: null })),
  }));
};

researcherRoute("research-draws", "research/draws", ["GET", "POST"], async (request, session) => {
  if (request.method === "GET") return { jsonBody: { draws: await draws() } };
  const body = await readJson(request);
  const count = Number(body?.winners);
  if (!Number.isInteger(count) || count < 1 || count > 200) return fail(400, "invalid");
  const round = (await db().query(
    "SELECT id FROM rounds WHERE is_open ORDER BY opens DESC NULLS LAST LIMIT 1")).rows[0]
    ?? (await db().query("SELECT id FROM rounds ORDER BY opens DESC NULLS LAST LIMIT 1")).rows[0];
  if (!round) return fail(400, "noRound");
  const pool = (await db().query("SELECT participant_id AS id, tickets FROM participant_tickets WHERE tickets > 0 ORDER BY participant_id")).rows as { id: string; tickets: number }[];
  if (!pool.length) return fail(400, "noTickets");

  const chosen: string[] = [];
  const left = pool.map(p => ({ ...p }));
  while (chosen.length < count && left.length) {
    let pick = randomInt(left.reduce((sum, p) => sum + p.tickets, 0));
    const at = left.findIndex(p => (pick -= p.tickets) < 0);
    chosen.push(left[at].id);
    left.splice(at, 1);
  }
  const id = await transaction(async client => {
    const made = await client.query("INSERT INTO draws (round_id, created_by) VALUES ($1, $2) RETURNING id", [round.id, session.email]);
    for (const pid of chosen) await client.query("INSERT INTO draw_winners (draw_id, participant_id) VALUES ($1, $2)", [made.rows[0].id, pid]);
    return made.rows[0].id as string;
  });
  await audit(session.email, "draw run", `${chosen.length} winner(s), draw ${id}`);
  return { status: 201, jsonBody: { draw: (await draws()).find(d => String(d.id) === String(id)) } };
});
