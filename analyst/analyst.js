"use strict";

// Analyst view: renders the deterministic campaign cards and, when an AmanStep
// relay with a model is configured, asks the agent for a checked summary.
(function analystView() {
  const C = window.AmanStepCampaigns;
  const $ = (selector) => document.querySelector(selector);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/gu, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const relayBase = (() => {
    const value = document.querySelector('meta[name="amanstep-relay-url"]')?.content?.trim();
    try { return value ? new URL(value).origin : ""; } catch (_error) { return ""; }
  })();
  const RESPONSE_KEYS = "brief_template,checked,latency_seconds,model,slots_used,stored";
  let briefEnabled = false;
  let campaigns = [];

  function listText(counts, labels) {
    return Object.entries(counts).map(([key, n]) => `${labels[key] || key} (${n})`).join(", ");
  }

  function renderCard(campaign) {
    const chips = [
      ...campaign.shared.iban.map((v) => `IBAN ${v}`),
      ...campaign.shared.phone.map((v) => `Phone ${v}`),
      ...campaign.shared.host.map((v) => `Web ${v}`),
    ].map((text) => `<span class="chip">${escapeHtml(text)}</span>`).join("");
    const warning = campaign.official_warnings.map((w) => `<p class="badge-warning">On the UAE CMA public warning list: ${escapeHtml(w.host)} (record ${escapeHtml(w.record_id)}, published ${escapeHtml(w.published_date || "n/a")})</p>`).join("");
    return `<article class="card" id="${escapeHtml(campaign.id)}">
      <div class="card-head"><h2>${escapeHtml(campaign.id)} · ${campaign.case_count} linked reports</h2>
        <span class="recency">Latest report ${campaign.days_since_last === 0 ? "today" : `${campaign.days_since_last} day(s) ago`}</span></div>
      <div class="chips" aria-label="Shared identifiers">${chips}</div>
      ${warning}
      <dl class="facts">
        <div><dt>Reported losses</dt><dd>AED ${campaign.total_amount_aed.toLocaleString("en-US")}</dd></div>
        <div><dt>First / latest report</dt><dd>${escapeHtml(campaign.first_seen)} → ${escapeHtml(campaign.last_seen)}</dd></div>
        <div><dt>Type</dt><dd>${escapeHtml(listText(campaign.scam_types, C.TYPE_LABELS))}</dd></div>
        <div><dt>Contact channel</dt><dd>${escapeHtml(listText(campaign.channels, C.CHANNEL_LABELS))}</dd></div>
      </dl>
      <p class="brief" data-brief>${escapeHtml(C.templateBrief(campaign))}<small>Template summary (fixed rules).</small></p>
      ${briefEnabled ? `<button type="button" data-agent-brief="${escapeHtml(campaign.id)}">Write the summary with the AmanStep agent</button>` : ""}
      <div><strong>Suggested next steps (fixed rules)</strong><ul class="actions">${campaign.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul></div>
      <details><summary>Case references</summary><p>${campaign.case_refs.map(escapeHtml).join(", ")}</p></details>
    </article>`;
  }

  async function agentBrief(button) {
    const campaign = campaigns.find((item) => item.id === button.dataset.agentBrief);
    if (!campaign) return;
    const target = button.closest(".card").querySelector("[data-brief]");
    button.disabled = true;
    button.textContent = "The agent is writing…";
    try {
      const response = await fetch(`${relayBase}/api/agent/campaign-brief`, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", cache: "no-store",
        body: JSON.stringify(C.briefRequest(campaign)),
      });
      if (response.status === 502) throw new Error("rejected");
      if (!response.ok) throw new Error("unavailable");
      const data = await response.json();
      if (Object.keys(data).sort().join(",") !== RESPONSE_KEYS || data.checked !== true || data.stored !== false) throw new Error("rejected");
      const text = C.fillBrief(data.brief_template, C.briefSlots(campaign));
      if (!text) throw new Error("rejected");
      target.innerHTML = `${escapeHtml(text)}<small>Written by the AmanStep agent and checked: every count, date, amount and warning comes from the card.</small>`;
      button.remove();
    } catch (error) {
      button.disabled = false;
      button.textContent = error.message === "rejected"
        ? "The agent's summary failed a check; the template is kept. Try again"
        : "Agent not reachable; the template is kept. Try again";
    }
  }

  async function start() {
    const [data, warnings] = await Promise.all([
      fetch("synthetic-cases.json", { cache: "no-store" }).then((r) => r.json()),
      fetch("warning-hosts.json", { cache: "no-store" }).then((r) => r.json()),
    ]);
    if (relayBase) {
      try {
        const health = await (await fetch(`${relayBase}/health`, { cache: "no-store", credentials: "omit" })).json();
        briefEnabled = health?.campaign_brief?.enabled === true && health.campaign_brief.stores_text === false;
      } catch (_error) { briefEnabled = false; }
    }
    const asOf = data.cases.map((item) => item.reported_on).sort().at(-1);
    campaigns = C.linkCases(data.cases, { warnings: warnings.hosts, asOf });
    const linked = campaigns.reduce((sum, item) => sum + item.case_count, 0);
    $("#stats").innerHTML = [
      [data.cases.length, "consented reports (synthetic)"], [campaigns.length, "linked campaigns"],
      [linked, "reports inside a campaign"], [data.cases.length - linked, "reports with no shared identifier"],
    ].map(([n, label]) => `<div class="stat"><b>${n}</b><span>${escapeHtml(label)}</span></div>`).join("");
    $("#campaigns").innerHTML = campaigns.map(renderCard).join("");
    $("#source-note").textContent = `Warning list: ${warnings.attribution} Data as of ${asOf}.`;
    $("#campaigns").addEventListener("click", (event) => {
      const button = event.target.closest("[data-agent-brief]");
      if (button) void agentBrief(button);
    });
  }

  start().catch(() => { $("#campaigns").textContent = "The demo data could not be loaded."; });
}());
