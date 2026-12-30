"use strict";

// "Before you pay a deposit": the rental check. Runs on the phone, no network.
//
// The loop: read the ad, ask the user what an ad cannot show, decide, prepare
// one message asking for the missing evidence, read the reply, decide again.
// Rules decide. A model (when a server is configured) may only add a sign with
// an exact quote; it can never remove one or improve the verdict.
//
// There is no "safe" verdict. The best result says that no stop sign was found
// in what the user gave, after the user did the official checks.
(function attachAmanStepRental(globalScope) {
  const VERSION = "rental-2";
  const MAX_TEXT = 6000;

  // severity "stop" gives "Do not pay". "caution" is shown and holds payment.
  // "info" is shown only.
  const SIGNS = Object.freeze({
    PAY_BEFORE_VIEWING: "stop",
    VIEWING_REFUSED: "stop",
    KEYS_BY_COURIER: "stop",
    IRREVERSIBLE_PAYMENT: "stop",
    SECRET_CODE_REQUEST: "stop",
    IBAN_INVALID: "stop",
    PAY_NOW: "caution",
    PRESSURE: "caution",
    OWNER_ABROAD: "caution",
    EVIDENCE_REFUSED: "caution",
    THIRD_PARTY_PAYEE: "caution",
    ID_BEFORE_VIEWING: "caution",
    SHARED_ROOM: "info",
  });
  const MODEL_SIGNS = Object.freeze(Object.keys(SIGNS).filter((code) => code !== "IBAN_INVALID"));

  const PAY = "(?:pay(?:ment|ing)?|paid|deposit|transfer(?:red)?|token(?: amount)?|booking fee|holding fee|fees?|advance|money)";
  const VIEW = "(?:view(?:ing|ings)?|visit|see|show|tour|inspect(?:ion)?)";
  const AR_PAY = "(?:دفع|تدفع|الدفع|ادفع|العربون|عربون|التحويل|تحويل|حول|الحجز|التامين|رسوم)";
  const AR_VIEW = "(?:المعاينه|معاينه|تشوف|المشاهده|مشاهده|زياره|اريك)";
  const DAY = "\\b(?:today|tomorrow|tonight|on (?:the )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|this (?:morning|week|afternoon)|weekend)";
  const rx = (source) => new RegExp(source, "u");

  // Patterns run on one lower-cased, normalised sentence.
  // "guard" patterns are cancelled by a protective negation just before them
  // ("never send money before you view").
  const RULES = Object.freeze([
    { code: "PAY_BEFORE_VIEWING", guard: true, patterns: [
      rx(`\\b${VIEW}\\b[^.]{0,40}\\b(?:only )?(?:possible |available |allowed )?(?:after|once|when|upon)\\b[^.]{0,25}\\b(?:deposit|payment|booking fee|holding fee|token|pay|paid|transfer)\\b`),
      rx(`\\b(?:deposit|payment|booking fee|holding fee|token|fee|pay|money)\\b[^.]{0,40}\\b(?:before|to unlock|then|first and)\\b[^.]{0,30}\\b${VIEW}\\b`),
      rx(`\\bpay\\b[^.]{0,30}\\bfirst\\b[^.]{0,40}\\b(?:${VIEW}|come)\\b`),
      rx("\\b(?:viewing|visit|inspection) (?:fee|charge)\\b"),
      rx("\\bviewing (?:is )?later\\b"),
      // "deposit first, after that I show you" / "address after the money arrives"
      rx(`\\b${PAY}\\b[^.]{0,30}\\b(?:first|upfront|in advance)\\b[^.]{0,60}\\b(?:after that|then|and|once)\\b[^.]{0,40}\\b(?:inside|address|location|appointment|${VIEW})\\b`),
      rx(`\\b${PAY}\\b[^.]{0,30}\\bthen\\b[^.]{0,40}\\b(?:location|address|appointment|${VIEW})\\b`),
      rx("\\b(?:address|location|viewing slot|appointment)\\b[^.]{0,40}\\b(?:after|once|when)\\b[^.]{0,25}\\b(?:received|paid|payment|deposit|transfer|money|reservation)\\b"),
      rx("\\b(?:gate pass|visitor pass|file opening|registration)\\b[^.]{0,40}\\bpay\\b"),
      rx("\\bpay\\b[^.]{0,30}\\b(?:gate pass|visitor pass|file opening)\\b"),
      rx("(?:العنوان|الموقع)[^.]{0,20}بعد[^.]{0,15}(?:المبلغ|الدفع|التحويل|العربون)"),
      rx("(?:ادفع|حول|ارسل)[^.]{0,40}(?:وبعدها|وبعدين|ثم)[^.]{0,20}(?:موعد|الموقع|العنوان|الزياره|تشوف)"),
      // Romanised Hindi/Urdu and Tagalog-English, common in Dubai chats.
      rx("\\b(?:pehle|pahle)\\b[^.]{0,30}\\b(?:bhejo|bhej|paise|deposit|advance|transfer)\\b"),
      rx("\\b(?:muna|bago)\\b[^.]{0,40}\\b(?:viewing|deposit|reservation|bayad)\\b"),
      rx(`${AR_VIEW}[^.]{0,15}(?:بعد)[^.]{0,15}${AR_PAY}`),
      rx(`${AR_PAY}[^.]{0,40}(?:وبعدين|وبعدها|ثم|قبل)[^.]{0,20}${AR_VIEW}`),
    ] },
    { code: "PAY_BEFORE_VIEWING", patterns: [
      rx(`\\bno (?:viewings?|visits?)\\b[^.]{0,25}\\b(?:before|until|without)\\b[^.]{0,25}\\b${PAY}\\b`),
      rx(`(?:لا توجد|لا يوجد|بدون|ممنوع) ${AR_VIEW}[^.]{0,15}(?:قبل|بدون|الا بعد)[^.]{0,15}${AR_PAY}`),
    ] },
    { code: "VIEWING_REFUSED", patterns: [
      rx("\\bno viewings?\\b(?! (?:before|fee|charge))"),
      rx(`\\b(?:can(?:not|'?t)|unable to|not possible to|impossible to)\\b[^.]{0,20}\\b(?:show|view|see|visit)\\b(?![^.]{0,30}${DAY})`),
      rx("\\b(?:tenant|owner|landlord)\\b[^.]{0,20}\\b(?:doesn'?t|does not|not) allow\\b[^.]{0,15}\\b(?:visitors?|viewings?|visits?)\\b"),
      rx("\\b(?:only (?:do |offer )?(?:virtual|video|online) (?:tours?|viewings?)|(?:virtual|video|online) (?:tours?|viewings?) only)\\b"),
      rx(`(?:لا استطيع|لا يمكن|لا اقدر|ما اقدر|ما تقدر|ما في)[^.]{0,20}(?:اريك|معاينه|المعاينه|تشوف|زياره)(?![^.]{0,20}(?:يوم|اليوم|غدا))`),
    ] },
    { code: "KEYS_BY_COURIER", guard: true, patterns: [
      rx("\\b(?:courier|post|mail|ship|dhl|fedex|aramex)\\b[^.]{0,15}\\b(?:you |the )[^.]{0,10}\\b(?:keys?|access card)\\b"),
      rx("\\b(?:keys?|release them|access card)\\b[^.]{0,40}\\b(?:when|once|after)\\b[^.]{0,30}\\b(?:transfer|payment|rent arrives|paid|money)\\b"),
      rx("(?:المفاتيح|المفتاح)[^.]{0,30}بعد (?:التحويل|الدفع|المبلغ)"),
      rx("\\bkeys?\\b[^.]{0,30}\\b(?:courier|couriered|posted|mailed|shipped|dhl|fedex|aramex)\\b"),
      rx("(?:المفاتيح|المفتاح)[^.]{0,20}(?:بالشحن|بالبريد|شحن|ارامكس|dhl)"),
    ] },
    { code: "IRREVERSIBLE_PAYMENT", guard: true, patterns: [
      rx("\\b(?:usdt|bitcoin|btc|crypto(?:currency)?|gift ?cards?|western union|moneygram|binance)\\b"),
      rx("(?:العملات الرقميه|عملات رقميه|بيتكوين|بطاقات? هدايا|ويسترن يونيون)"),
    ] },
    { code: "SECRET_CODE_REQUEST", guard: true, patterns: [
      rx("\\b(?:send|share|give|tell|forward)\\b[^.]{0,25}\\b(?:otp|verification code|confirmation number|security code|pin code|passcode)\\b"),
      rx("(?:ارسل|اعطني|شارك|ابعث)[^.]{0,20}(?:رمز التحقق|الرمز السري|رمز)"),
    ] },
    { code: "PAY_NOW", guard: true, patterns: [
      rx("\\b(?:send|transfer|pay|deposit)\\b[^.]{0,45}\\b(?:today|now|immediately|asap|first|to (?:reserve|hold|book|block|secure|confirm))\\b"),
      rx("\\b(?:reserve|hold|book|block|secure|confirm)\\b[^.]{0,30}\\b(?:with|by sending|by paying)\\b[^.]{0,15}(?:aed|dhs?|\\d)"),
      rx("\\b(?:just |please |kindly )?(?:send|transfer)\\b[^.]{0,30}\\b(?:deposit|token|aed|dhs?|dirhams?|\\d{3,})\\b"),
      rx("(?:حول|ارسل|ادفع)[^.]{0,30}(?:اليوم|الان|فورا|للحجز|درهم|العربون|now|today)"),
    ] },
    { code: "PRESSURE", guard: true, patterns: [
      rx("\\b(?:many|other|several) (?:people|clients|tenants|persons)\\b[^.]{0,30}\\b(?:asking|interested|waiting|calling|want)\\b"),
      rx("\\b(?:before (?:others|someone|it'?s gone)|another person|someone else|last (?:unit|chance)|hurry|don'?t (?:miss|waste)|today only)\\b"),
      rx("(?:الكثير يسال|اشخاص اخرون|شخص اخر|اخر فرصه|لا تضيع|بسرعه|العرض اليوم فقط)"),
    ] },
    { code: "OWNER_ABROAD", patterns: [
      rx("\\b(?:i am|i'?m|owner is|owner lives|landlord is|landlord lives)\\b[^.]{0,20}\\b(?:abroad|overseas|outside (?:the )?(?:country|uae|dubai)|in (?:london|uk|the uk|usa|canada|india|europe))\\b"),
      rx("(?:خارج الدوله|خارج البلاد|خارج الامارات|مسافر)"),
    ] },
    { code: "EVIDENCE_REFUSED", patterns: [
      rx("\\b(?:don'?t have|do not have|no need for|not needed|no)\\b[^.]{0,15}\\b(?:permit|qr|brn|licen[cs]e|contract|ejari|broker number)\\b"),
      rx("\\b(?:permit|qr|brn|licen[cs]e|ejari|contract)\\b[^.]{0,20}\\b(?:not (?:needed|required|necessary)|later|after)\\b"),
      rx("\\btrust me\\b"),
      rx("(?:لا يوجد|ما عندي|ليس لدي|لا يحتاج|بدون)[^.]{0,12}(?:تصريح|رخصه|عقد|ايجاري)"),
      rx("(?:ثق بي|ثق فيني)"),
    ] },
    { code: "THIRD_PARTY_PAYEE", guard: true, patterns: [
      rx("\\b(?:my|his|her) (?:personal|friend'?s|wife'?s|brother'?s|cousin'?s) (?:bank )?(?:account|iban)\\b"),
      rx("\\b(?:friend|brother|cousin|wife|assistant)'?s (?:bank )?(?:account|iban)\\b"),
      rx("(?:حسابي الشخصي|حساب صديقي|حساب اخي|حساب زوجتي)"),
    ] },
    { code: "ID_BEFORE_VIEWING", guard: true, patterns: [
      rx("\\b(?:send|share|whatsapp)\\b[^.]{0,30}\\b(?:passport|emirates id|visa copy)\\b"),
      rx("(?:ارسل|ابعث)[^.]{0,20}(?:الجواز|جواز|الهويه)"),
    ] },
    { code: "SHARED_ROOM", patterns: [
      rx("\\b(?:bed ?space|partition|shared (?:room|flat|apartment|accommodation)|room ?share|sharing room)\\b"),
      rx("(?:سرير للايجار|سكن مشترك|غرفه مشتركه|بارتشن)"),
    ] },
  ]);

  const NEGATION = /\b(?:no|not|never|don'?t|won'?t|without|cannot|needn'?t)\b|(?:^|\s)(?:لا|لن|بدون|ليس|ممنوع)(?=\s)/u;
  const CONDITIONAL_NEGATION = /\bif (?:you|u) (?:do not|don'?t)\b|\bdon'?t (?:worry|miss|waste)\b/gu;

  function toAsciiDigits(text) {
    return text.replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/gu, (d) => String(d.charCodeAt(0) - 0x6f0))
      .replace(/٬/gu, ",").replace(/٫/gu, ".");
  }

  function normalise(text) {
    return toAsciiDigits(String(text).normalize("NFKC"))
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u0640\u064b-\u0652]/gu, "")
      .replace(/[أإآ]/gu, "ا").replace(/ى/gu, "ي").replace(/ة/gu, "ه")
      .replace(/[’‘`]/gu, "'")
      .toLowerCase();
  }

  function sentences(text) {
    return String(text).split(/(?<=[.!?؟؛])\s+|\n+/u).map((part) => part.trim()).filter(Boolean);
  }

  // "Beware of anyone asking for a deposit before a viewing" is advice.
  const ADVICE = /\b(?:beware|be careful|fraudsters?|scammers?|anyone (?:who )?ask(?:s|ing)?)\b|احذر/u;

  function matchRule(rule, sentence) {
    if (ADVICE.test(sentence)) return false;
    for (const pattern of rule.patterns) {
      const found = pattern.exec(sentence);
      if (!found) continue;
      if (!rule.guard) return true;
      const clause = sentence.slice(0, found.index).split(/[,;:،؛]|\bbut\b|لكن/u).pop();
      const inside = found[0].replace(CONDITIONAL_NEGATION, " ");
      if (NEGATION.test(`${clause.replace(CONDITIONAL_NEGATION, " ")} `)) continue;
      // "deposit is not needed before viewing"
      if (/\b(?:not|never|no) (?:needed|required|payable|pay|payment)\b/u.test(inside)) continue;
      return true;
    }
    return false;
  }

  function ibanIsValid(value) {
    const iban = String(value).replace(/[\s-]/gu, "").toUpperCase();
    if (!/^AE\d{21}$/u.test(iban)) return false;
    let remainder = 0;
    for (const character of iban.slice(4) + iban.slice(0, 4)) {
      const digits = /\d/u.test(character) ? character : String(character.charCodeAt(0) - 55);
      for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder === 1;
  }

  // Numbers count as evidence only next to their label. Their length is not
  // judged: only the official service can say whether a number is real.
  function readFacts(text) {
    const plain = normalise(text);
    const pick = (pattern) => pattern.exec(plain)?.[1] || "";
    const facts = {
      permit: pick(/(?:permit|trakheesi|madmoun|التصريح|تصريح|مضمون)[^\d\n.]{0,25}(\d[\d-]{3,19})/u),
      broker: pick(/(?:\bbrn\b|broker|الوسيط|وسيط)[^\d\n.]{0,25}(\d{2,10})/u),
      iban: "",
      price: "",
    };
    const iban = /\bae(?:[\s-]?\d){21}(?!\d)/u.exec(plain);
    if (iban) facts.iban = iban[0].replace(/[\s-]/gu, "").toUpperCase();
    // The advance asked for is shown as a payment, so take the largest amount.
    const amounts = [...plain.replace(/\bae(?:[\s-]?\d){21}/gu, " ").matchAll(/(?:aed|dhs?|درهم)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:aed|dhs?\b|dirhams?|درهم)/gu)]
      .map((m) => Number((m[1] || m[2]).replaceAll(",", ""))).filter((n) => n > 0 && n < 1e8);
    if (amounts.length) facts.price = String(Math.max(...amounts));
    return Object.freeze(facts);
  }

  function readText(text) {
    const bounded = String(text || "").slice(0, MAX_TEXT);
    const signs = [];
    const add = (code, quote) => {
      if (!signs.some((sign) => sign.code === code)) signs.push(Object.freeze({ code, quote: quote.slice(0, 220), by: "rules" }));
    };
    for (const original of sentences(bounded)) {
      const sentence = normalise(original);
      for (const rule of RULES) if (matchRule(rule, sentence)) add(rule.code, original);
    }
    const facts = readFacts(bounded);
    if (facts.iban && !ibanIsValid(facts.iban)) add("IBAN_INVALID", facts.iban);
    return Object.freeze({ facts, signs: Object.freeze(signs) });
  }

  // A model sign counts only with a known code and words that are really there.
  function acceptModelSigns(source, proposed) {
    const haystack = normalise(source).replace(/\s+/gu, " ");
    return (Array.isArray(proposed) ? proposed : []).slice(0, 12).flatMap((item) => {
      const quote = String(item?.quote || "").trim();
      const needle = normalise(quote).replace(/\s+/gu, " ");
      if (!MODEL_SIGNS.includes(item?.code) || needle.length < 6 || needle.length > 220 || !haystack.includes(needle)) return [];
      // The model never sees a number that was hidden from it, so a hidden number is not a refusal.
      if (item.code === "EVIDENCE_REFUSED" && /\[[A-Z_]+\]/u.test(quote)) return [];
      return [Object.freeze({ code: item.code, quote, by: "model" })];
    });
  }

  const ANSWERS = Object.freeze({
    advertiser: ["unknown", "agent", "owner"],
    viewed: ["unknown", "yes", "no"],
    contract: ["unknown", "yes", "no"],
    payee: ["unknown", "yes", "no"],
  });
  const CHECKS = Object.freeze({
    permit: ["not_done", "match", "problem"],
    broker: ["not_done", "match", "problem"],
    deed: ["not_done", "match", "problem"],
  });

  function newState() {
    return {
      version: VERSION, ad: "", replies: [], modelSigns: [], aiRead: 0, dismissed: [],
      answers: { advertiser: "unknown", viewed: "unknown", contract: "unknown", payee: "unknown" },
      checks: { permit: "not_done", broker: "not_done", deed: "not_done" },
    };
  }

  function choice(table, group, key) {
    const value = group?.[key];
    return table[key].includes(value) ? value : table[key][0];
  }

  function evaluate(state) {
    const parts = [state.ad, ...(state.replies || [])].filter(Boolean).map(readText);
    const signs = [];
    for (const sign of [...parts.flatMap((part) => part.signs), ...(state.modelSigns || [])]) {
      if (!SIGNS[sign.code] || signs.some((known) => known.code === sign.code)) continue;
      signs.push({ ...sign, severity: SIGNS[sign.code], dismissed: (state.dismissed || []).includes(sign.code) });
    }
    const latest = (key) => [...parts].reverse().map((part) => part.facts[key]).find(Boolean) || "";
    const facts = {
      price: parts[0]?.facts.price || "", permit: latest("permit"), broker: latest("broker"), iban: latest("iban"),
    };
    const answer = Object.fromEntries(Object.keys(ANSWERS).map((key) => [key, choice(ANSWERS, state.answers, key)]));
    const check = Object.fromEntries(Object.keys(CHECKS).map((key) => [key, choice(CHECKS, state.checks, key)]));
    const active = signs.filter((sign) => !sign.dismissed);
    const has = (code) => active.some((sign) => sign.code === code);

    const reasons = [];
    const reason = (code, severity, quote = "", by = "rules") => reasons.push(Object.freeze({ code, severity, quote, by }));
    for (const sign of active) if (sign.severity === "stop") reason(sign.code, "stop", sign.quote, sign.by);
    const needed = answer.advertiser === "owner" ? ["deed"] : ["permit", "broker"];
    for (const key of needed) if (check[key] === "problem") reason(`${key.toUpperCase()}_PROBLEM`, "stop", "", "user");
    if (has("PAY_NOW") && answer.viewed !== "yes") reason("MONEY_BEFORE_VIEWING", "hold", active.find((s) => s.code === "PAY_NOW").quote);
    if (answer.payee === "no") reason("PAYEE_MISMATCH", "hold", "", "user");
    for (const sign of active) {
      if (sign.severity !== "caution") continue;
      if (sign.code === "PAY_NOW") continue;
      reason(sign.code, "hold", sign.quote, sign.by);
    }

    // What is still missing, in the order the user should get it.
    const items = [
      { key: "viewing", state: answer.viewed === "yes" ? "done" : "missing" },
      ...needed.map((key) => ({
        key,
        value: facts[key] || "",
        state: check[key] === "match" ? "done" : check[key] === "problem" ? "problem" : facts[key] ? "to_check" : "missing",
      })),
      { key: "contract", state: answer.contract === "yes" ? "done" : "missing" },
      { key: "payee", state: answer.payee === "yes" ? "done" : answer.payee === "no" ? "problem" : "missing" },
    ].map(Object.freeze);

    const stop = reasons.some((item) => item.severity === "stop");
    const complete = items.every((item) => item.state === "done");
    const verdict = !parts.length ? "empty"
      : stop ? "stop"
        // Cautions stay visible, but completed checks outweigh them.
        : complete ? "no_stop_sign"
          : "hold";
    const next = verdict === "empty" ? "paste_ad"
      : stop ? "do_not_pay"
        : items.some((item) => item.state === "to_check") ? "official_check"
          : items.some((item) => item.state === "missing") ? "ask_for_evidence"
            : verdict === "hold" ? "resolve_warning" : "pay_with_receipt";
    return Object.freeze({
      version: VERSION, verdict, next, facts: Object.freeze(facts),
      signs: Object.freeze(signs.map(Object.freeze)), reasons: Object.freeze(reasons), items: Object.freeze(items),
    });
  }

  const ASK = Object.freeze({
    en: {
      open: "Hello, I am interested in the property. Before I pay anything, please send me:",
      viewing: "A time when I can view it in person",
      permit: "The advertising permit number, or the Madmoun QR code",
      broker: "Your broker registration number (BRN) and your office name",
      deed: "The title deed, so I can check it with Dubai Land Department",
      contract: "The draft tenancy contract that will be registered in Ejari",
      payee: "The name on the account that receives the money. It should match the contract",
      close: "I will check these with Dubai Land Department first. Thank you.",
    },
    ar: {
      open: "مرحباً، أنا مهتم بالعقار. قبل أن أدفع أي مبلغ، أرجو إرسال:",
      viewing: "موعد لمعاينة العقار شخصياً",
      permit: "رقم تصريح الإعلان أو رمز QR الخاص بخدمة مضمون",
      broker: "رقم تسجيل الوسيط (BRN) واسم المكتب",
      deed: "سند الملكية لأتحقق منه لدى دائرة الأراضي والأملاك في دبي",
      contract: "مسودة عقد الإيجار الذي سيُسجّل في إيجاري",
      payee: "اسم صاحب الحساب الذي سيستلم المبلغ، ويجب أن يطابق العقد",
      close: "سأتحقق منها أولاً لدى دائرة الأراضي والأملاك في دبي. شكراً.",
    },
  });

  function buildMessage(result, language) {
    const copy = ASK[language === "ar" ? "ar" : "en"];
    const missing = result.items.filter((item) => item.state === "missing");
    if (!missing.length) return "";
    return [copy.open, ...missing.map((item, index) => `${index + 1}. ${copy[item.key]}`), copy.close].join("\n");
  }

  globalScope.AmanStepRental = Object.freeze({
    VERSION, MAX_TEXT, SIGNS, MODEL_SIGNS, ANSWERS, CHECKS,
    acceptModelSigns, buildMessage, evaluate, ibanIsValid, newState, readText,
  });
}(globalThis));
