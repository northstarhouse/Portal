// Emails a branded copy of a submitted form to a group of staff, every time that form is submitted.
// Called by a database trigger (nsh_form_responses insert) with { response_id }. Add a form by adding it to RULES below.
// Also called by a trigger on form_response_comments (insert) with { comment_id }: a new comment or question on a submission
// is emailed to the same team, except the person who wrote it.
//   Women's History Month partner form -> everyone on the Fundraising team (Development) in the Volunteer Hub.
import { brandedEmail, esc } from "../_shared/rehearsal.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type Rule = { title: string; team: string; heading: string };
const RULES: Record<string, Rule> = {
  "7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff": { title: "Women's History Month Partner Event", team: "Fundraising", heading: "New Women's History Month Event" },
};

// Commemorative brick order form on the website. Only orders where the buyer chose "pay by check" email the team
// (orders that go on to PayPal are recorded by the payment itself).
const BRICK_FORM = "4ae24bac-f327-44fe-bb63-0db137df952f";
const BRICK_TEAM = "Fundraising";

async function rest(path: string) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}

// One answer as plain text (choices may carry a note; lists are joined).
function show(v: any): string {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(show).filter(Boolean).join(", ");
  if (typeof v === "object") {
    const main = show(v.value ?? v.answer ?? v.selected ?? "");
    const note = show(v.note ?? v.notes ?? "");
    return [main, note ? `(${note})` : ""].filter(Boolean).join(" ");
  }
  return String(v).trim();
}
const prettyDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : s;

async function teamEmails(team: string, exceptFirstName = "") {
  const vols: any[] = await rest(`2026%20Volunteers?select=Email,Team,First%20Name&Team=ilike.*${encodeURIComponent(team)}*&Email=not.is.null`);
  const skip = exceptFirstName.trim().toLowerCase();
  return [...new Set(vols
    .filter((v) => !skip || String(v["First Name"] || "").trim().toLowerCase() !== skip)
    .map((v) => String(v.Email || "").trim().toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e)))];
}

// A new comment or question on a submission -> email the team (not the writer) with the comment and a link to the Portal.
async function notifyComment(commentId: string | number) {
  const c = (await rest(`form_response_comments?select=*&id=eq.${encodeURIComponent(String(commentId))}`))?.[0];
  const rule = c ? RULES[c.form_id] : null;
  if (!c || !rule) return Response.json({ ok: true, skipped: "no rule for this form" });
  const resp = (await rest(`nsh_form_responses?select=answers&id=eq.${encodeURIComponent(c.response_id)}`))?.[0];
  const a = resp?.answers || {};
  const title = show(a["whm_title"]) || show(a["whm_what"]).slice(0, 60) || "a request";
  const org = show(a["whm_org"]);
  const to = await teamEmails(rule.team, c.author);
  if (!to.length) return Response.json({ ok: true, skipped: "no one else on the team has an email" });
  const isQ = c.kind === "question";
  const what = isQ ? "asked a question" : "left a comment";
  const link = "https://northstarhouse.github.io/Portal/#whm";
  const html = `<p style="margin:0 0 16px;"><b>${esc(c.author)}</b> ${what} on <b>${esc(title)}</b>${org ? ` from <b>${esc(org)}</b>` : ""}.</p>`
    + `<div style="background:#f5f0e8;border-left:3px solid #886c44;padding:12px 16px;margin:0 0 8px;white-space:pre-wrap;">${esc(c.text)}</div>`;
  const text = `${c.author} ${what} on ${title}${org ? " from " + org : ""}:\n\n${c.text}\n\nReply in the Portal: ${link}`;
  const subject = `${c.author} ${isQ ? "asked a question" : "commented"}: ${title}`;
  const res = await fetch(`${URL_}/functions/v1/send-email`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to, subject, body: text, html: brandedEmail(isQ ? "New Question" : "New Comment", html, { text: "Open in the Portal", url: link }), sender: "North Star House" }),
  });
  if (!res.ok) throw new Error(`send-email ${res.status}: ${await res.text()}`);
  return Response.json({ ok: true, sent_to: to.length });
}

async function notifyBrickCheck(resp: any) {
  const a = resp.answers || {};
  if (String(a.payment_method || "").toLowerCase() !== "check") return Response.json({ ok: true, skipped: "brick order is going to PayPal" });
  const to = await teamEmails(BRICK_TEAM);
  if (!to.length) return Response.json({ ok: true, skipped: "no one on the team has an email" });
  const name = show(a.full_name) || "Someone";
  const size = show(a.brick_size);
  const amount = show(a.amount);
  const lines = [1, 2, 3, 4, 5].map((i) => show(a["line_" + i])).filter(Boolean);
  const link = "https://northstarhouse.github.io/Portal/#brick-orders";
  const rows: [string, string][] = [["Name", name], ["Email", show(a.email)], ["Brick", [size, amount].filter(Boolean).join(" · ")], ["Engraving", lines.join(" / ")]];
  const html = `<p style="margin:0 0 16px;"><b>${esc(name)}</b> chose to <b>pay by check</b> for a commemorative brick. Watch for the check at PO Box 1538, then enter the order in the Portal.</p>`
    + `<table role="presentation" style="border-collapse:collapse;width:100%;margin:0 0 8px;">${rows.filter((r) => r[1]).map((r) => `<tr><td style="padding:8px 12px 8px 0;vertical-align:top;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#8a7a62;width:30%;border-top:1px solid #e5ddcf;">${esc(r[0])}</td><td style="padding:8px 0;vertical-align:top;font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2a2a2a;border-top:1px solid #e5ddcf;">${esc(r[1])}</td></tr>`).join("")}</table>`;
  const text = `${name} chose to pay by check for a commemorative brick (${[size, amount].filter(Boolean).join(", ")}).\n\n` + rows.filter((r) => r[1]).map((r) => `${r[0]}: ${r[1]}`).join("\n") + "\n\nWatch for the check at PO Box 1538, then enter the order in the Portal: " + link;
  const res = await fetch(`${URL_}/functions/v1/send-email`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to, subject: `Brick order by check: ${name}${size ? " (" + size + ")" : ""}`, body: text, html: brandedEmail("Brick Order — Paying by Check", html, { text: "Open Brick Orders", url: link }), sender: "North Star House" }),
  });
  if (!res.ok) throw new Error(`send-email ${res.status}: ${await res.text()}`);
  return Response.json({ ok: true, sent_to: to.length });
}

Deno.serve(async (req) => {
  try {
    const { response_id, comment_id, preview, preview_answers } = await req.json().catch(() => ({}));
    if (comment_id) return await notifyComment(comment_id);
    if (!response_id && !preview) return new Response(JSON.stringify({ error: "response_id required" }), { status: 400 });
    // preview: render the email for made-up answers and return it without sending anything
    const resp = preview ? { id: "preview", form_id: "7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff", answers: preview_answers || {}, created_at: "" } : (await rest(`nsh_form_responses?select=id,form_id,answers,created_at&id=eq.${encodeURIComponent(response_id)}`))?.[0];
    if (resp && resp.form_id === BRICK_FORM) return await notifyBrickCheck(resp);
    const rule = resp ? RULES[resp.form_id] : null;
    if (!resp || !rule) return Response.json({ ok: true, skipped: "no rule for this form" });
    const form = (await rest(`nsh_forms?select=title,fields&id=eq.${resp.form_id}`))?.[0];

    // Everyone on the team (the Team column holds names like "Staff|Fundraising|TeamLead") with an email.
    const to = await teamEmails(rule.team);
    if (!to.length) return Response.json({ ok: true, skipped: "no one on the team has an email" });

    const answers = resp.answers || {};
    const rows: { label: string; value: string }[] = [];
    for (const q of form?.fields || []) {
      const val = show(answers[q.id]);
      if (val) rows.push({ label: String(q.label || "").replace(/\s*\(time\)\s*$/i, ""), value: q.type === "date" ? prettyDate(val) : val });
    }
    const title = show(answers["whm_title"]) || "Untitled event";
    const org = show(answers["whm_org"]);
    const row = (r: { label: string; value: string }) => `<tr><td style="padding:8px 12px 8px 0;vertical-align:top;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#8a7a62;width:42%;border-top:1px solid #e5ddcf;">${esc(r.label)}</td><td style="padding:8px 0;vertical-align:top;font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2a2420;border-top:1px solid #e5ddcf;white-space:pre-wrap;">${esc(r.value)}</td></tr>`;
    const html = `<p style="margin:0 0 16px;"><b>${esc(title)}</b>${org ? ` from <b>${esc(org)}</b>` : ""} was just submitted on the partner event form.</p>`
      + `<table role="presentation" style="border-collapse:collapse;width:100%;margin:0 0 8px;">${rows.map(row).join("")}</table>`;
    const text = `${title}${org ? " from " + org : ""} was just submitted on the Women's History Month partner event form.\n\n` + rows.map((r) => `${r.label}: ${r.value}`).join("\n");

    if (preview) return Response.json({ ok: true, preview: true, recipients: to.length, subject: `New Women's History Month event: ${title}`, html: brandedEmail(rule.heading, html) });
    const res = await fetch(`${URL_}/functions/v1/send-email`, {
      method: "POST",
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to, subject: `New Women's History Month event: ${title}${org ? " (" + org + ")" : ""}`, body: text, html: brandedEmail(rule.heading, html), sender: "North Star House" }),
    });
    if (!res.ok) throw new Error(`send-email ${res.status}: ${await res.text()}`);
    return Response.json({ ok: true, sent_to: to.length });
  } catch (e) {
    console.error("form-submission-notify:", (e as Error).message);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500 });
  }
});
