"use strict";

// Capability 3: linking consented cases into campaigns for a bank fraud analyst.
// Deterministic: cases are linked only by an exact shared IBAN (valid checksum),
// phone number or web host, after normalising formats. Names never link cases.
// The language model (campaign_brief.py) only writes the summary sentence; the
// links, totals, warning matches and suggested actions all come from here.
(function attachAmanStepCampaigns(globalScope) {
  const TYPE_LABELS = Object.freeze({
    bank_impersonation: "bank impersonation", family_new_number: "family 'new number'", parcel_link: "parcel-fee link",
    investment: "investment", rental_deposit: "rental deposit", police_fine: "police-fine call",
    job_offer: "job offer", marketplace: "marketplace",
  });
  const CHANNEL_LABELS = Object.freeze({
    phone_call: "phone call", whatsapp: "WhatsApp", sms: "SMS", instagram: "Instagram",
    classifieds: "classified ads", email: "email",
  });

  function ibanKey(value) {
    const iban = String(value || "").replace(/[\s-]/gu, "").toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/u.test(iban) || (iban.startsWith("AE") && iban.length !== 23)) return null;
    let remainder = 0;
    for (const character of iban.slice(4) + iban.slice(0, 4)) {
      const digits = /\d/u.test(character) ? character : String(character.charCodeAt(0) - 55);
      for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder === 1 ? iban : null;
  }

  function phoneKey(value) {
    let digits = String(value || "").replace(/\D/gu, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (/^0\d{8,9}$/u.test(digits)) digits = `971${digits.slice(1)}`;
    return /^\d{9,15}$/u.test(digits) ? `+${digits}` : null;
  }

  function hostKey(value) {
    const host = String(value || "").trim().toLowerCase().replace(/^https?:\/\//u, "").split(/[/?#]/u)[0].replace(/^www\./u, "");
    return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/u.test(host) ? host : null;
  }

  function maskIban(iban) { return `${iban.slice(0, 4)} •••• ${iban.slice(-4)}`; }
  function maskPhone(phone) { return `${phone.slice(0, 6)}•••${phone.slice(-3)}`; }

  function warningFor(host, warnings) {
    for (const entry of warnings) {
      if (host === entry.host || host.endsWith(`.${entry.host}`)) return entry;
    }
    return null;
  }

  function tally(values) {
    const counts = {};
    for (const value of values) if (value) counts[value] = (counts[value] || 0) + 1;
    return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  }

  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }

  function amountBand(total) {
    if (!total) return "none";
    if (total < 5000) return "under_5k";
    if (total <= 50000) return "5k_50k";
    return "over_50k";
  }

  function linkCases(cases, { warnings = [], asOf } = {}) {
    const parent = cases.map((_case, index) => index);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map();
    const keysByCase = cases.map((item) => {
      const keys = [];
      const iban = ibanKey(item.beneficiary_iban);
      const phone = phoneKey(item.contact_phone);
      const host = hostKey(item.domain);
      if (iban) keys.push(`iban:${iban}`);
      if (phone) keys.push(`phone:${phone}`);
      if (host) keys.push(`host:${host}`);
      return keys;
    });
    keysByCase.forEach((keys, index) => {
      for (const key of keys) {
        if (owner.has(key)) parent[find(index)] = find(owner.get(key));
        else owner.set(key, index);
      }
    });
    const groups = new Map();
    cases.forEach((_item, index) => {
      const root = find(index);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(index);
    });
    const reference = asOf || cases.map((item) => item.reported_on).sort().at(-1);
    const campaigns = [];
    for (const members of groups.values()) {
      if (members.length < 2) continue;
      const keyCounts = {};
      for (const index of members) for (const key of keysByCase[index]) keyCounts[key] = (keyCounts[key] || 0) + 1;
      const shared = Object.keys(keyCounts).filter((key) => keyCounts[key] > 1).sort();
      const memberCases = members.map((index) => cases[index]).sort((a, b) => a.reported_on.localeCompare(b.reported_on));
      const hosts = shared.filter((key) => key.startsWith("host:")).map((key) => key.slice(5));
      const matches = hosts.map((host) => warningFor(host, warnings)).filter(Boolean);
      const total = memberCases.reduce((sum, item) => sum + (Number(item.amount_aed) || 0), 0);
      const firstSeen = memberCases[0].reported_on;
      const lastSeen = memberCases.at(-1).reported_on;
      campaigns.push({
        case_refs: memberCases.map((item) => item.case_ref),
        case_count: memberCases.length,
        shared: {
          iban: shared.filter((key) => key.startsWith("iban:")).map((key) => maskIban(key.slice(5))),
          phone: shared.filter((key) => key.startsWith("phone:")).map((key) => maskPhone(key.slice(6))),
          host: hosts,
        },
        link_basis: [...new Set(shared.map((key) => key.split(":")[0]))].sort(),
        total_amount_aed: total,
        amount_band: amountBand(total),
        first_seen: firstSeen,
        last_seen: lastSeen,
        days_active: daysBetween(firstSeen, lastSeen) + 1,
        days_since_last: daysBetween(lastSeen, reference),
        scam_types: tally(memberCases.map((item) => item.scam_type)),
        channels: tally(memberCases.map((item) => item.channel)),
        languages: tally(memberCases.map((item) => item.language)),
        official_warnings: matches,
      });
    }
    campaigns.sort((a, b) => a.days_since_last - b.days_since_last || b.case_count - a.case_count);
    campaigns.forEach((campaign, index) => { campaign.id = `C${index + 1}`; campaign.actions = suggestedActions(campaign); });
    return campaigns;
  }

  // Rule-based next steps for the analyst. The model never chooses these.
  function suggestedActions(campaign) {
    const actions = [];
    if (campaign.shared.iban.length && campaign.days_since_last <= 3) {
      actions.push("Ask the receiving bank to review and hold the linked account(s): the latest report is under 72 hours old.");
    }
    if (campaign.shared.iban.length) actions.push("Search your own transfers for other payments to the linked IBAN(s).");
    if (campaign.shared.phone.length) actions.push("Pass the linked number(s) to the police eCrime channel under your bank's procedure.");
    if (campaign.shared.host.length) actions.push("Report the linked web address(es) for takedown and check whether customers visited them.");
    if (campaign.official_warnings.length) actions.push("Cite the official warning in the case file (see the badge).");
    if (campaign.case_count >= 5) actions.push("Consider a customer warning about this pattern.");
    return actions;
  }

  function templateBrief(campaign) {
    const type = TYPE_LABELS[Object.keys(campaign.scam_types)[0]] || "mixed";
    const channel = CHANNEL_LABELS[Object.keys(campaign.channels)[0]] || "mixed channels";
    const basis = campaign.link_basis.map((kind) => ({ iban: "a receiving IBAN", phone: "a phone number", host: "a web address" })[kind]).join(" and ");
    return `${campaign.case_count} consented reports between ${campaign.first_seen} and ${campaign.last_seen} share ${basis}. `
      + `Most are ${type} reports, mainly by ${channel}. Reported losses total AED ${campaign.total_amount_aed.toLocaleString("en-US")}.`;
  }

  function briefRequest(campaign) {
    return {
      case_count: campaign.case_count,
      days_active: campaign.days_active,
      scam_types: campaign.scam_types,
      channels: campaign.channels,
      link_basis: campaign.link_basis,
      official_warning: campaign.official_warnings.length > 0,
      amount_band: campaign.amount_band,
    };
  }

  function briefSlots(campaign) {
    return {
      case_count: String(campaign.case_count),
      first_seen: campaign.first_seen,
      last_seen: campaign.last_seen,
      total_amount: `AED ${campaign.total_amount_aed.toLocaleString("en-US")}`,
      main_type: TYPE_LABELS[Object.keys(campaign.scam_types)[0]] || "mixed",
      main_channel: CHANNEL_LABELS[Object.keys(campaign.channels)[0]] || "mixed channels",
      warning: campaign.official_warnings.length
        ? `the UAE CMA warning list (${campaign.official_warnings.map((w) => w.record_id).join(", ")})` : "",
    };
  }

  function fillBrief(template, slots) {
    const text = String(template || "");
    if (/[0-9٠-٩۰-۹]/u.test(text.replace(/\{\{[a-z_]+\}\}/gu, ""))) return "";
    let unknown = false;
    const filled = text.replace(/\{\{([a-z_]+)\}\}/gu, (_m, name) => {
      if (!slots[name]) { unknown = true; return ""; }
      return slots[name];
    });
    return unknown || /[{}]/u.test(filled) ? "" : filled;
  }

  globalScope.AmanStepCampaigns = Object.freeze({
    CHANNEL_LABELS, TYPE_LABELS, briefRequest, briefSlots, fillBrief, hostKey, ibanKey, linkCases, phoneKey, templateBrief,
  });
}(globalThis));
