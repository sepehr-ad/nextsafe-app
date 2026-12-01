"use strict";

// Capability 2 on the phone: the grounded report writer.
// The phone sends confirmed fact codes, the NAMES of the report fields it holds
// (never their values) and the summary after redaction. The server's language
// model returns one paragraph with {{placeholders}}; the server checks it, and
// this file checks it again before engine/case.js fills the placeholders with
// values that never left the phone. Anything unexpected falls back to the
// reviewed template. Mirrors amanstep_app/report_writer.py.
(function attachAmanStepReportAgent(globalScope) {
  const SLOTS = Object.freeze(["amount", "timing", "institution", "reference", "method", "bank_outcome"]);
  const STAGES = new Set(["suspected", "active", "compromised", "paid", "reported", "monitoring", "closed"]);
  const CONFIRMED = Object.freeze({
    live_call: new Set(["yes"]),
    money: new Set(["requested", "sent"]),
    payment_method: new Set(["bank_transfer", "card", "crypto", "other"]),
    code: new Set(["requested", "shared"]),
    card_exposure: new Set(["requested", "details_shared", "unauthorised_charge"]),
    approval: new Set(["requested", "approved"]),
    remote_access: new Set(["requested", "granted"]),
    link: new Set(["present", "opened"]),
    account_takeover: new Set(["yes"]),
  });
  const INTAKE_METHOD = Object.freeze({
    bank_transfer: "bank_transfer", card_payment: "card", crypto_transfer: "crypto", gift_card: "other",
  });
  const RESPONSE_KEYS = Object.freeze([
    "checked", "checks", "language", "latency_seconds", "model", "narrative_template", "slots_used", "stored",
  ]);
  const MAX_SUMMARY = 1000;
  const SLOT_TOKEN = /\{\{([a-z_]{1,20})\}\}/g;
  const DIGIT = /[0-9٠-٩۰-۹]/u;
  const LINK = /(?:https?:\/\/|www\.|@)/i;

  function confirmedFacts(caseData) {
    const facts = {};
    for (const [field, value] of Object.entries(caseData?.confirmed_agent_facts || {})) {
      if (CONFIRMED[field]?.has(value)) facts[field] = value;
    }
    const method = INTAKE_METHOD[caseData?.intake_facts?.payment_method || caseData?.incident_type];
    if (method && !facts.payment_method) facts.payment_method = method;
    // The user chose "money already left" to reach this stage.
    if (caseData?.stage === "paid" && !facts.money) facts.money = "sent";
    return facts;
  }

  function buildRequest({ caseData, slots, summary }) {
    if (!caseData || !STAGES.has(caseData.stage)) throw new Error("report_case_invalid");
    const language = caseData.language === "ar" ? "ar" : "en";
    const trimmed = Array.from(String(summary || "").trim()).slice(0, MAX_SUMMARY).join("");
    const redacted = globalScope.AmanStepRedact.redactForAgent(trimmed).text;
    const facts = confirmedFacts(caseData);
    if (!Object.keys(facts).length && !redacted.trim()) throw new Error("report_nothing_to_write");
    const payload = {
      language,
      stage: caseData.stage,
      confirmed_facts: facts,
      slots: SLOTS.filter((slot) => Object.hasOwn(slots || {}, slot)),
      summary: redacted,
    };
    return Object.freeze({
      payload,
      removed: globalScope.AmanStepRedact.removedKinds(redacted),
      factCount: Object.keys(facts).length,
    });
  }

  function validateResponse(data, request) {
    if (!data || typeof data !== "object" || Array.isArray(data)
      || Object.keys(data).sort().join(",") !== RESPONSE_KEYS.join(",")) {
      throw new Error("report_response_invalid");
    }
    const template = data.narrative_template;
    if (data.checked !== true || data.stored !== false || data.language !== request.payload.language
      || typeof template !== "string" || template.length < 40 || template.length > 900
      || !Array.isArray(data.slots_used) || typeof data.model !== "string") {
      throw new Error("report_response_invalid");
    }
    const used = [...template.matchAll(SLOT_TOKEN)].map((match) => match[1]);
    const bare = template.replace(SLOT_TOKEN, " ");
    if (used.some((slot) => !request.payload.slots.includes(slot))
      || data.slots_used.some((slot) => !request.payload.slots.includes(slot))
      || /[{}]/.test(bare) || DIGIT.test(bare) || LINK.test(bare)) {
      throw new Error("report_response_invalid");
    }
    return Object.freeze({ language: data.language, template, model: data.model.slice(0, 80) });
  }

  globalScope.AmanStepReportAgent = Object.freeze({ buildRequest, confirmedFacts, validateResponse, SLOTS });
}(globalThis));
