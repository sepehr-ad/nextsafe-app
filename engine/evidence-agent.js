"use strict";

// Capability 1 on the phone: reading one receipt screenshot.
// The image is re-encoded on the phone (which drops photo metadata such as
// location), sent only after the user's consent, and read by the server's
// vision model. The server checks every field (IBAN checksum, real dates,
// reviewed bank list); this file checks the shape again. Nothing enters the
// case until the user ticks each value. Mirrors amanstep_app/evidence_reader.py.
(function attachAmanStepEvidenceAgent(globalScope) {
  const MAX_IMAGE_BYTES = 1500000;
  const MAX_SIDE = 1600;
  const FIELDS = Object.freeze([
    "amount", "currency", "date", "time", "bank_name",
    "beneficiary_name", "beneficiary_iban", "beneficiary_account_last4", "reference",
  ]);
  const DOCUMENT_TYPES = new Set(["transfer_receipt", "card_statement", "chat", "other", "unreadable"]);
  const RESPONSE_KEYS = Object.freeze([
    "document_type", "dropped", "fields", "image_stored", "language", "latency_seconds",
    "model", "needs_user_confirmation", "stored",
  ]);
  const SHAPES = Object.freeze({
    amount: /^\d{1,9}(?:\.\d{1,2})?$/u,
    currency: /^(?:AED|USD|EUR|GBP|SAR|INR|PKR|PHP|EGP|USDT|OTHER)$/u,
    date: /^\d{4}-\d{2}-\d{2}$/u,
    time: /^(?:[01]\d|2[0-3]):[0-5]\d$/u,
    bank_name: /^[^<>{}]{2,80}$/u,
    beneficiary_name: /^[^\d<>{}@]{2,80}$/u,
    beneficiary_iban: /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/u,
    beneficiary_account_last4: /^\d{4}$/u,
    reference: /^[A-Za-z0-9][A-Za-z0-9/-]{3,39}$/u,
  });

  function ibanIsValid(value) {
    const iban = String(value || "").replace(/[\s-]/gu, "").toUpperCase();
    if (!SHAPES.beneficiary_iban.test(iban) || (iban.startsWith("AE") && iban.length !== 23)) return false;
    const rearranged = iban.slice(4) + iban.slice(0, 4);
    let remainder = 0;
    for (const character of rearranged) {
      const digits = /\d/u.test(character) ? character : String(character.charCodeAt(0) - 55);
      for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder === 1;
  }

  function dataUrlBytes(dataUrl) {
    const base64 = String(dataUrl).split(",", 2)[1] || "";
    return Math.floor((base64.length * 3) / 4) - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
  }

  // Browser only: decode the chosen file and re-encode it as a bounded JPEG.
  async function prepareImage(file, documentRef = globalScope.document) {
    if (!file || !/^image\/(?:jpeg|png|webp)$/u.test(file.type)) throw new Error("evidence_image_type");
    const bitmap = await globalScope.createImageBitmap(file);
    let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const canvas = documentRef.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      if (dataUrlBytes(dataUrl) <= MAX_IMAGE_BYTES) {
        bitmap.close?.();
        return Object.freeze({ dataUrl, width: canvas.width, height: canvas.height, bytes: dataUrlBytes(dataUrl) });
      }
      scale *= 0.75;
    }
    bitmap.close?.();
    throw new Error("evidence_image_too_large");
  }

  function buildRequest({ language, dataUrl }) {
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/u.test(String(dataUrl))
      || dataUrlBytes(dataUrl) > MAX_IMAGE_BYTES) {
      throw new Error("evidence_image_invalid");
    }
    return Object.freeze({ payload: { language: language === "ar" ? "ar" : "en", kind: "transfer_receipt", image: dataUrl } });
  }

  function validateResponse(data, request) {
    if (!data || typeof data !== "object" || Array.isArray(data)
      || Object.keys(data).sort().join(",") !== RESPONSE_KEYS.join(",")
      || data.stored !== false || data.image_stored !== false || data.needs_user_confirmation !== true
      || data.language !== request.payload.language || !DOCUMENT_TYPES.has(data.document_type)
      || !data.fields || typeof data.fields !== "object" || Array.isArray(data.fields)
      || !Array.isArray(data.dropped)) {
      throw new Error("evidence_response_invalid");
    }
    const fields = {};
    for (const [field, entry] of Object.entries(data.fields)) {
      const value = entry?.value;
      if (!FIELDS.includes(field) || typeof value !== "string" || !SHAPES[field].test(value)
        || (field === "beneficiary_iban" && !ibanIsValid(value))) {
        throw new Error("evidence_response_invalid");
      }
      fields[field] = Object.freeze({ value, check: String(entry.check || "").slice(0, 40) });
    }
    const dropped = data.dropped
      .filter((item) => FIELDS.includes(item?.field))
      .map((item) => Object.freeze({ field: item.field, reason: String(item.reason || "").slice(0, 40) }));
    return Object.freeze({ documentType: data.document_type, fields: Object.freeze(fields), dropped: Object.freeze(dropped) });
  }

  // Turn the values the user ticked into the evidence-form values.
  function formValues(fields, accepted) {
    const take = (field) => (accepted.includes(field) && fields[field] ? fields[field].value : "");
    const out = {};
    const amount = take("amount");
    if (amount) {
      const currency = take("currency");
      const [whole, cents] = amount.split(".");
      const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/gu, ",");
      out.amount = `${currency && currency !== "OTHER" ? `${currency} ` : ""}${grouped}${cents ? `.${cents}` : ""}`;
    }
    const day = take("date");
    if (day) out.when = [day, take("time")].filter(Boolean).join(" ");
    if (take("reference")) out.reference = take("reference");
    if (take("bank_name")) out.bank = take("bank_name");
    if (take("beneficiary_name")) out.beneficiary_name = take("beneficiary_name");
    const iban = take("beneficiary_iban");
    const last4 = take("beneficiary_account_last4");
    if (iban) out.beneficiary_account = iban.replace(/(.{4})/gu, "$1 ").trim();
    else if (last4) out.beneficiary_account = `•••• ${last4}`;
    return Object.freeze(out);
  }

  globalScope.AmanStepEvidenceAgent = Object.freeze({
    FIELDS, buildRequest, formValues, ibanIsValid, prepareImage, validateResponse,
  });
}(globalThis));
