"use strict";

// The rental check page. Rules run on the phone. Text or a photo leaves the
// phone only through the two consent buttons, and only when a model server is
// configured. Nothing is sent to an advertiser: the user copies the message.
(() => {
  const R = globalThis.AmanStepRental;
  const STORE = "amanstep-rent-v1";
  const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
  const $ = (selector) => document.querySelector(selector);

  const LINKS = Object.freeze({
    police: "https://gulfnews.com/uae/searching-for-a-home-dubai-police-alert-residents-to-new-rental-scam-online-1.500461271",
    permit: "https://dubailand.gov.ae/en/eservices/validate-real-estate-licenses-and-permits/",
    broker: "https://dubailand.gov.ae/en/eservices/licensed-real-estate-brokers/licensed-real-estate-brokers-list/",
    deed: "https://dubailand.gov.ae/en/eservices/verify-title-deed-overview/",
    index: "https://dubailand.gov.ae/en/eservices/rental-index-overview/rental-index/",
  });

  const EXAMPLE = Object.freeze({
    ad: "1BR in JVC, fully furnished, AED 35,000 a year. Many people are asking. Send AED 1,000 today to hold it.",
    reply: "Our BRN is 00000. Viewing is only after the deposit. Trust me, I have other clients.",
  });

  const T = {
    en: {
      title: "Check before you pay the deposit",
      lead: "Paste the rental ad or the chat. You get a decision, the reasons, and what to ask for next.",
      exampleNote: "Example only. This ad, the reply and the broker number are invented.",
      adLabel: "Ad or chat", check: "Check it", photo: "Use a screenshot", example: "Try an example",
      photoConsent: "This picture will be sent to the AmanStep server so the AI can read its text. It is not stored. Location data is removed first.",
      photoSend: "Send and read", cancel: "Cancel", reading: "Reading. This can take a minute.",
      photoDone: "Read by AI. Correct any mistake, then tap Check it.", photoFailed: "The picture could not be read. Paste the text instead.",
      verdictLabel: "AmanStep says",
      verdict: { stop: "Do not pay", hold: "Do not pay yet", no_stop_sign: "No stop sign found" },
      next: {
        do_not_pay: "There is at least one stop sign. Keep the chat and do not send money or codes.",
        ask_for_evidence: "Some proof is missing. Send the message below and paste the reply.",
        official_check: "You have a number. Check it with Dubai Land Department below.",
        resolve_warning: "One warning is still open. Clear it up before you pay.",
        pay_with_receipt: "You completed the checks. This is not a guarantee. Pay only the person or company named in the contract, and get a receipt.",
      },
      changed: "Before: {before}. Now: {now}.",
      reasonsTitle: "Why", noReasons: "No warning sign in the words you gave. That alone does not show the ad is real.",
      stopTag: "Stop sign", holdTag: "Warning", infoTag: "Good to know", source: "Dubai Police warning (Gulf News, March 2026)",
      byModel: "Found by AI in your text. Please check it.", byUser: "From your answer.",
      wrong: "This is not correct", undo: "Put it back", dismissed: "You marked this as not correct:",
      aiBody: "Fixed rules can miss everyday wording. The AmanStep AI can read it too. It can only add warnings. This exact text will be sent and not stored:",
      aiBodyDevice: "The AI is ready on this device. It can only add warnings. It will read this text here, and nothing is sent:",
      deviceBody: "Fixed rules can miss everyday wording. A small AI model can run inside this browser. It downloads about 1 GB once, and your text stays on this device.",
      deviceLoad: "Download the AI (about 1 GB)", deviceLoading: "Preparing the AI: {n}%. Keep this page open.",
      deviceFailed: "This browser could not start the AI. Try Chrome on a computer. The fixed rules still work.",
      aiSend: "Let the AI read it", aiAdded: "The AI added {n} warning(s).", aiNone: "The AI found nothing new. That does not mean the ad is real.", aiFailed: "The AI is not available now. The fixed rules still work.",
      readerRules: "Checked on this phone with fixed rules. They can miss unusual wording, so missing proof always holds the payment.",
      questionsTitle: "Only you know this",
      questions: { advertiser: "Who is advertising?", viewed: "Have you seen the home in person?", contract: "Have you seen the contract, with the landlord's name?", payee: "Is the account in the name on the contract?" },
      answers: { unknown: "Not sure", yes: "Yes", no: "No", agent: "Agent", owner: "Owner" },
      askTitle: "Ask for the missing proof", askBody: "Copy this into your chat. AmanStep does not send it for you.",
      copy: "Copy message", copied: "Copied. Paste it in your chat.", copyFailed: "Could not copy. Select the text above.",
      replyLabel: "Paste their reply", replyCheck: "Check the reply", exampleReply: "Use the example reply",
      officialTitle: "Check with Dubai Land Department", officialBody: "Only the official service can show whether a number is real. Open it yourself, then record what you saw.",
      official: {
        permit: { name: "Ad permit", open: "Open permit check (sign-in needed)", ask: "Does it match this property and agent?" },
        broker: { name: "Broker number", open: "Open the licensed broker list", ask: "Is this broker listed with the same name?" },
        deed: { name: "Title deed", open: "Open title deed check", ask: "Does it match the owner and property?" },
        price: "Compare the rent on the official rental index",
      },
      noNumber: "not given yet", check_state: { not_done: "Not checked", match: "Matches", problem: "No match" },
      trailTitle: "What happened so far",
      trail: { ad: "Ad checked", reply: "Reply checked", answer: "You answered: {detail}", official: "Official check: {detail}", ai: "AI read the text", dismiss: "You corrected a warning" },
      paid: "I already paid", saved: "This check is saved only on this phone, for 7 days.", deleteCheck: "Delete this check",
      limits: "Independent prototype. Not Dubai Police, Dubai Land Department or a bank. AmanStep never says that an ad is safe.",
      signs: {
        PAY_BEFORE_VIEWING: ["They want money before you can view it", "Dubai Police warn about paying before you view the home or sign the official contract."],
        VIEWING_REFUSED: ["They refuse an in-person viewing", "A home you cannot enter may not be theirs to rent."],
        KEYS_BY_COURIER: ["Keys come after payment, without meeting", "You would pay before anyone shows they can hand over the home."],
        IRREVERSIBLE_PAYMENT: ["They ask for a payment that is hard to get back", "Crypto, gift cards and cash transfers are hard to reverse."],
        SECRET_CODE_REQUEST: ["They ask for a security code", "Never share it. A rental does not need your code."],
        IBAN_INVALID: ["The IBAN is not valid", "It fails the standard checksum, so it is mistyped or invented."],
        PERMIT_PROBLEM: ["The ad permit did not match", "You recorded this after the official check."],
        BROKER_PROBLEM: ["The broker was not found or the name is different", "You recorded this after the official check."],
        DEED_PROBLEM: ["The title deed did not match", "You recorded this after the official check."],
        MONEY_BEFORE_VIEWING: ["They ask for money and you have not seen the home", "See it in person first. Dubai Police warn about this order of events."],
        PAYEE_MISMATCH: ["The account is in another name", "Ask why, in writing. Pay only the name on the contract."],
        PRESSURE: ["They are rushing you", "Pressure makes people skip checks."],
        OWNER_ABROAD: ["The owner is away", "This can be true. Someone licensed must still show you the home."],
        EVIDENCE_REFUSED: ["They avoid giving proof", "A permit, broker number and contract are normal things to ask for."],
        THIRD_PARTY_PAYEE: ["The money goes to a personal account", "Pay only the name on the contract."],
        ID_BEFORE_VIEWING: ["They want your ID before a viewing", "Share a copy only when you sign, and only with the named office."],
        SHARED_ROOM: ["This looks like a shared room", "Dubai's 2026 law lets only owners and licensed operators rent out shared housing. Ask who holds the right to rent it."],
      },
    },
    ar: {
      title: "تحقّق قبل أن تدفع العربون",
      lead: "الصق إعلان الإيجار أو المحادثة. ستحصل على قرار وأسبابه وما الذي تطلبه بعد ذلك.",
      exampleNote: "مثال فقط. الإعلان والرد ورقم الوسيط غير حقيقية.",
      adLabel: "الإعلان أو المحادثة", check: "تحقّق", photo: "استخدم لقطة شاشة", example: "جرّب مثالاً",
      photoConsent: "ستُرسل هذه الصورة إلى خادم أمان ستيب ليقرأ الذكاء الاصطناعي نصها. لا تُحفظ الصورة، وتُزال بيانات الموقع أولاً.",
      photoSend: "أرسل واقرأ", cancel: "إلغاء", reading: "جارٍ القراءة. قد يستغرق ذلك دقيقة.",
      photoDone: "قرأه الذكاء الاصطناعي. صحّح أي خطأ ثم اضغط تحقّق.", photoFailed: "تعذّرت قراءة الصورة. الصق النص بدلاً منها.",
      verdictLabel: "أمان ستيب يقول",
      verdict: { stop: "لا تدفع", hold: "لا تدفع الآن", no_stop_sign: "لم نجد علامة توقف" },
      next: {
        do_not_pay: "توجد علامة توقف واحدة على الأقل. احتفظ بالمحادثة ولا ترسل مالاً أو رموزاً.",
        ask_for_evidence: "بعض الإثباتات ناقصة. أرسل الرسالة أدناه ثم الصق الرد.",
        official_check: "لديك رقم. تحقّق منه لدى دائرة الأراضي والأملاك أدناه.",
        resolve_warning: "ما زال هناك تحذير واحد. وضّحه قبل الدفع.",
        pay_with_receipt: "أكملت الخطوات. هذا ليس ضماناً. ادفع فقط للاسم المذكور في العقد واحصل على إيصال.",
      },
      changed: "قبل: {before}. الآن: {now}.",
      reasonsTitle: "السبب", noReasons: "لا توجد علامة تحذير في النص. هذا وحده لا يثبت أن الإعلان حقيقي.",
      stopTag: "علامة توقف", holdTag: "تحذير", infoTag: "معلومة مفيدة", source: "تحذير شرطة دبي (غلف نيوز، مارس 2026)",
      byModel: "وجدها الذكاء الاصطناعي في نصك. يرجى التأكد.", byUser: "من إجابتك.",
      wrong: "هذا غير صحيح", undo: "أعده", dismissed: "قلت إن هذا غير صحيح:",
      aiBody: "قد تفوت القواعد الثابتة بعض العبارات اليومية. يمكن للذكاء الاصطناعي أن يقرأ النص أيضاً، ويمكنه فقط إضافة تحذيرات. سيُرسل هذا النص نفسه ولن يُحفظ:",
      aiBodyDevice: "الذكاء الاصطناعي جاهز على هذا الجهاز، ويمكنه فقط إضافة تحذيرات. سيقرأ هذا النص هنا ولن يُرسل شيء:",
      deviceBody: "قد تفوت القواعد الثابتة بعض العبارات اليومية. يمكن لنموذج ذكاء اصطناعي صغير أن يعمل داخل هذا المتصفح. يُنزّل نحو 1 غيغابايت مرة واحدة، ويبقى نصك على هذا الجهاز.",
      deviceLoad: "نزّل الذكاء الاصطناعي (نحو 1 غيغابايت)", deviceLoading: "جارٍ تجهيز الذكاء الاصطناعي: {n}%. أبقِ هذه الصفحة مفتوحة.",
      deviceFailed: "تعذّر تشغيل الذكاء الاصطناعي في هذا المتصفح. جرّب متصفح Chrome على حاسوب. القواعد الثابتة تعمل.",
      aiSend: "دع الذكاء الاصطناعي يقرأه", aiAdded: "أضاف الذكاء الاصطناعي {n} تحذير/تحذيرات.", aiNone: "لم يجد الذكاء الاصطناعي شيئاً جديداً. هذا لا يعني أن الإعلان حقيقي.", aiFailed: "الذكاء الاصطناعي غير متاح الآن. القواعد الثابتة تعمل.",
      readerRules: "تم الفحص على هذا الهاتف بقواعد ثابتة. قد تفوتها عبارات غير مألوفة، لذلك يوقف نقص الإثبات الدفع دائماً.",
      questionsTitle: "أنت فقط تعرف هذا",
      questions: { advertiser: "من صاحب الإعلان؟", viewed: "هل رأيت المسكن بنفسك؟", contract: "هل رأيت العقد وفيه اسم المالك؟", payee: "هل الحساب بالاسم المذكور في العقد؟" },
      answers: { unknown: "لست متأكداً", yes: "نعم", no: "لا", agent: "وسيط", owner: "المالك" },
      askTitle: "اطلب الإثبات الناقص", askBody: "انسخ هذه الرسالة إلى محادثتك. أمان ستيب لا يرسلها نيابة عنك.",
      copy: "انسخ الرسالة", copied: "تم النسخ. الصقها في محادثتك.", copyFailed: "تعذّر النسخ. حدّد النص أعلاه.",
      replyLabel: "الصق ردّهم", replyCheck: "تحقّق من الرد", exampleReply: "استخدم رد المثال",
      officialTitle: "تحقّق لدى دائرة الأراضي والأملاك في دبي", officialBody: "الخدمة الرسمية وحدها تبيّن هل الرقم حقيقي. افتحها بنفسك ثم سجّل ما رأيته.",
      official: {
        permit: { name: "تصريح الإعلان", open: "افتح خدمة التحقق من التصريح (تتطلب تسجيل الدخول)", ask: "هل يطابق هذا العقار والوسيط؟" },
        broker: { name: "رقم الوسيط", open: "افتح قائمة الوسطاء المرخصين", ask: "هل الوسيط مدرج بالاسم نفسه؟" },
        deed: { name: "سند الملكية", open: "افتح خدمة التحقق من سند الملكية", ask: "هل يطابق المالك والعقار؟" },
        price: "قارن الإيجار في مؤشر الإيجارات الرسمي",
      },
      noNumber: "لم يُعطَ بعد", check_state: { not_done: "لم أتحقق", match: "مطابق", problem: "غير مطابق" },
      trailTitle: "ما حدث حتى الآن",
      trail: { ad: "فحص الإعلان", reply: "فحص الرد", answer: "أجبت: {detail}", official: "التحقق الرسمي: {detail}", ai: "قرأ الذكاء الاصطناعي النص", dismiss: "صحّحت تحذيراً" },
      paid: "لقد دفعت بالفعل", saved: "يُحفظ هذا الفحص على هذا الهاتف فقط لمدة 7 أيام.", deleteCheck: "احذف هذا الفحص",
      limits: "نموذج أولي مستقل. ليس شرطة دبي ولا دائرة الأراضي والأملاك ولا بنكاً. أمان ستيب لا يقول أبداً إن الإعلان آمن.",
      signs: {
        PAY_BEFORE_VIEWING: ["يريدون المال قبل المعاينة", "تحذّر شرطة دبي من الدفع قبل معاينة المسكن أو توقيع العقد الرسمي."],
        VIEWING_REFUSED: ["يرفضون المعاينة الشخصية", "المسكن الذي لا يمكنك دخوله قد لا يكون لهم حق تأجيره."],
        KEYS_BY_COURIER: ["المفاتيح بعد الدفع ودون لقاء", "ستدفع قبل أن يثبت أحد أنه قادر على تسليم المسكن."],
        IRREVERSIBLE_PAYMENT: ["يطلبون دفعة يصعب استردادها", "يصعب استرداد العملات الرقمية وبطاقات الهدايا والحوالات النقدية."],
        SECRET_CODE_REQUEST: ["يطلبون رمزاً سرياً", "لا تشاركه أبداً. الإيجار لا يحتاج إلى رمزك."],
        IBAN_INVALID: ["رقم IBAN غير صحيح", "لا يجتاز فحص الأرقام المعياري، فهو مكتوب خطأً أو مختلق."],
        PERMIT_PROBLEM: ["تصريح الإعلان غير مطابق", "سجّلت هذا بعد التحقق الرسمي."],
        BROKER_PROBLEM: ["الوسيط غير موجود أو الاسم مختلف", "سجّلت هذا بعد التحقق الرسمي."],
        DEED_PROBLEM: ["سند الملكية غير مطابق", "سجّلت هذا بعد التحقق الرسمي."],
        MONEY_BEFORE_VIEWING: ["يطلبون المال وأنت لم ترَ المسكن", "عاينه بنفسك أولاً. تحذّر شرطة دبي من هذا الترتيب."],
        PAYEE_MISMATCH: ["الحساب باسم آخر", "اسأل عن السبب كتابةً. ادفع فقط للاسم المذكور في العقد."],
        PRESSURE: ["يستعجلونك", "الضغط يجعل الناس يتجاوزون التحقق."],
        OWNER_ABROAD: ["المالك مسافر", "قد يكون هذا صحيحاً. لكن يجب أن يريك المسكن شخص مرخّص."],
        EVIDENCE_REFUSED: ["يتهربون من تقديم الإثبات", "التصريح ورقم الوسيط والعقد طلبات عادية."],
        THIRD_PARTY_PAYEE: ["المال يذهب إلى حساب شخصي", "ادفع فقط للاسم المذكور في العقد."],
        ID_BEFORE_VIEWING: ["يريدون هويتك قبل المعاينة", "شارك نسخة عند التوقيع فقط ومع المكتب المذكور في العقد."],
        SHARED_ROOM: ["يبدو أنها غرفة مشتركة", "قانون دبي لعام 2026 يسمح للملاك والمشغلين المرخصين فقط بتأجير السكن المشترك. اسأل من يملك حق التأجير."],
      },
    },
  };
  const POLICE_SIGNS = new Set(["PAY_BEFORE_VIEWING", "MONEY_BEFORE_VIEWING"]);

  const relayBase = (() => {
    const value = document.querySelector('meta[name="amanstep-relay-url"]')?.content?.trim();
    if (!value) return "";
    try {
      const url = new URL(value);
      const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.protocol === "http:";
      return (url.protocol === "https:" || local) && !url.username && !url.password ? url.origin : "";
    } catch { return ""; }
  })();

  let language = "en";
  let state = R.newState();
  let trail = [];
  let isExample = false;
  let reader = { text: false, screenshots: false };
  // Used only when no model server answers, and only after a tap.
  const device = globalThis.AmanStepListingDevice.createReader();
  let deviceAllowed = false;
  let pendingImage = "";
  let check = 0;
  const t = () => T[language];

  function element(tag, text = "", className = "") {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      if (!saved || saved.state?.version !== R.VERSION || Date.now() - saved.at > KEEP_MS) {
        localStorage.removeItem(STORE);
        return;
      }
      state = { ...R.newState(), ...saved.state };
      trail = Array.isArray(saved.trail) ? saved.trail.slice(-30) : [];
      isExample = saved.isExample === true;
      language = saved.language === "ar" ? "ar" : "en";
    } catch { /* a damaged record is ignored */ }
  }

  function save() {
    if (!state.ad) return;
    try { localStorage.setItem(STORE, JSON.stringify({ at: Date.now(), state, trail, isExample, language })); } catch { /* private mode */ }
  }

  // The AI reads each message on its own, once: it misses more in a long chat.
  const unread = () => [state.ad, ...state.replies].slice(state.aiRead)
    .map((part) => globalThis.AmanStepRedact.redactForAgent(part).text);

  function record(kind, detail, before) {
    const now = R.evaluate(state).verdict;
    trail.push({ kind, detail, verdict: now, changed: Boolean(before) && before !== "empty" && before !== now ? before : "" });
    trail = trail.slice(-30);
    save();
    render();
  }

  function detailText(entry) {
    const copy = t();
    if (entry.kind === "answer" && entry.detail) return `${copy.questions[entry.detail[0]]} ${copy.answers[entry.detail[1]]}`;
    if (entry.kind === "official" && entry.detail) return `${copy.official[entry.detail[0]].name}, ${copy.check_state[entry.detail[1]]}`;
    return "";
  }

  function renderReasons(result) {
    const copy = t();
    const list = $("#reasons");
    list.replaceChildren();
    const info = result.signs.filter((sign) => sign.severity === "info" && !sign.dismissed);
    for (const reason of [...result.reasons, ...info]) {
      const [title, why] = copy.signs[reason.code];
      const item = element("li");
      const tag = reason.severity === "stop" ? copy.stopTag : reason.severity === "info" ? copy.infoTag : copy.holdTag;
      item.append(element("span", tag, reason.severity === "stop" ? "small stop-tag" : "small"), element("strong", title));
      if (reason.quote) { const quote = element("q", reason.quote); quote.dir = "auto"; item.append(quote); }
      item.append(element("p", why));
      if (reason.by === "model") item.append(element("p", copy.byModel, "small"));
      if (reason.by === "user") item.append(element("p", copy.byUser, "small"));
      if (POLICE_SIGNS.has(reason.code)) {
        const link = element("a", copy.source, "small");
        link.href = LINKS.police; link.target = "_blank"; link.rel = "noopener noreferrer";
        item.append(link);
      }
      const signCode = reason.code === "MONEY_BEFORE_VIEWING" ? "PAY_NOW" : reason.code;
      if (R.SIGNS[signCode] && reason.by !== "user") {
        const button = element("button", copy.wrong, "quiet small");
        button.type = "button";
        button.dataset.dismiss = signCode;
        item.append(button);
      }
      list.append(item);
    }
    for (const sign of result.signs.filter((entry) => entry.dismissed)) {
      const item = element("li");
      const label = sign.code === "PAY_NOW" ? "MONEY_BEFORE_VIEWING" : sign.code;
      const button = element("button", copy.undo, "quiet small");
      button.type = "button"; button.dataset.restore = sign.code;
      item.append(element("p", `${copy.dismissed} ${copy.signs[label][0]}`, "small"), button);
      list.append(item);
    }
    if (!list.children.length) list.append(element("li", copy.noReasons));
  }

  function choices(name, legend, options, labels, selected) {
    const set = element("fieldset");
    set.append(element("legend", legend));
    const row = element("div", "", "choices");
    for (const option of options) {
      const label = element("label");
      const input = document.createElement("input");
      input.type = "radio"; input.name = name; input.value = option; input.checked = option === selected;
      label.append(input, element("span", labels[option]));
      row.append(label);
    }
    set.append(row);
    return set;
  }

  function renderForms(result) {
    const copy = t();
    const focused = document.activeElement?.name;
    $("#questions").replaceChildren(...Object.keys(R.ANSWERS).map((key) => choices(
      `answer:${key}`, copy.questions[key], [...R.ANSWERS[key]].sort((a, b) => (a === "unknown") - (b === "unknown")), copy.answers, state.answers[key],
    )));
    const official = $("#official");
    official.replaceChildren();
    for (const key of state.answers.advertiser === "owner" ? ["deed"] : ["permit", "broker"]) {
      const item = element("div", "", "official-item");
      const head = element("p");
      head.append(`${copy.official[key].name}: `, element("code", result.facts[key] || copy.noNumber));
      const link = element("a", copy.official[key].open);
      link.href = LINKS[key]; link.target = "_blank"; link.rel = "noopener noreferrer";
      item.append(head, link, choices(`check:${key}`, copy.official[key].ask, R.CHECKS[key], copy.check_state, state.checks[key]));
      official.append(item);
    }
    const price = element("a", copy.official.price);
    price.href = LINKS.index; price.target = "_blank"; price.rel = "noopener noreferrer";
    const priceItem = element("div", "", "official-item");
    priceItem.append(price);
    official.append(priceItem);
    if (focused) document.querySelector(`input[name="${focused}"]:checked`)?.focus({ preventScroll: true });
  }

  function render() {
    const copy = t();
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.title = `AmanStep: ${copy.title}`;
    for (const node of document.querySelectorAll("[data-t]")) node.textContent = copy[node.dataset.t];
    $("#language").textContent = language === "ar" ? "English" : "العربية";
    $("#language").lang = language === "ar" ? "en" : "ar";
    $("#example-note").hidden = !isExample;
    $("#example-reply").hidden = !isExample || state.replies.length > 0;
    $("#photo-button").hidden = !reader.screenshots;
    $("#photo").hidden = !reader.screenshots;
    const result = R.evaluate(state);
    $("#result").hidden = result.verdict === "empty";
    if (result.verdict === "empty") return;
    $("#verdict").dataset.verdict = result.verdict;
    $("#verdict-title").textContent = copy.verdict[result.verdict];
    $("#verdict-next").textContent = copy.next[result.next];
    const last = trail.at(-1);
    $("#verdict-change").hidden = !last?.changed;
    if (last?.changed) $("#verdict-change").textContent = copy.changed.replace("{before}", copy.verdict[last.changed]).replace("{now}", copy.verdict[last.verdict]);
    renderReasons(result);
    const canRead = reader.text || device.ready();
    $("#device-box").hidden = !deviceAllowed || canRead;
    $("#ai-box").hidden = !canRead;
    $("#ai-body").textContent = reader.text ? copy.aiBody : copy.aiBodyDevice;
    const waiting = canRead ? unread() : [];
    $("#ai-preview").textContent = waiting.join("\n\n");
    for (const id of ["#ai-body", "#ai-preview", "#ai-send"]) $(id).hidden = !waiting.length;
    $("#reader-note").textContent = copy.readerRules;
    renderForms(result);
    const message = R.buildMessage(result, language);
    $("#ask-block").hidden = !message || result.verdict === "stop";
    $("#message").textContent = message;
    $("#trail").replaceChildren(...trail.map((entry) => element("li",
      `${copy.trail[entry.kind].replace("{detail}", detailText(entry))}. ${copy.verdict[entry.verdict]}.`)));
  }

  function toVerdict() {
    const verdict = $("#verdict");
    verdict.focus({ preventScroll: true });
    verdict.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  async function askReader(kind, content) {
    if (!reader.text && kind === "text") return { signs: await device.read(content) };
    const response = await fetch(`${relayBase}/api/agent/listing`, {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", cache: "no-store",
      body: JSON.stringify({ language, kind, content }),
    });
    if (!response.ok) throw new Error("listing_reader_failed");
    const data = await response.json();
    if (data.gives_verdict !== false || data.stored !== false || !Array.isArray(data.signs)) throw new Error("listing_response_invalid");
    return data;
  }

  $("#language").addEventListener("click", () => { language = language === "ar" ? "en" : "ar"; save(); render(); });
  $("#example").addEventListener("click", () => { $("#ad").value = EXAMPLE.ad; startCheck(true); });
  $("#ad-form").addEventListener("submit", (event) => { event.preventDefault(); startCheck($("#ad").value.trim() === EXAMPLE.ad); });

  function startCheck(example) {
    const text = $("#ad").value.trim();
    if (!text) return;
    check += 1;
    state = R.newState();
    state.ad = text;
    trail = [];
    isExample = example;
    $("#reply").value = "";
    $("#ad-status").textContent = "";
    $("#ai-status").textContent = "";
    $("#copy-status").textContent = "";
    record("ad", "", "");
    toVerdict();
  }

  $("#reply-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = $("#reply").value.trim();
    if (!text) return;
    const before = R.evaluate(state).verdict;
    // The ad stays first; when the oldest reply drops out, the count of read messages moves with it.
    if (state.replies.length === 10 && state.aiRead > 1) state.aiRead -= 1;
    state.replies = [...state.replies, text].slice(-10);
    $("#reply").value = "";
    $("#ai-status").textContent = "";
    record("reply", "", before);
    toVerdict();
  });
  $("#example-reply").addEventListener("click", () => { $("#reply").value = EXAMPLE.reply; $("#reply").focus(); });

  $("#result").addEventListener("change", (event) => {
    const [group, key] = String(event.target.name || "").split(":");
    const before = R.evaluate(state).verdict;
    if (group === "answer" && R.ANSWERS[key]?.includes(event.target.value)) {
      state.answers[key] = event.target.value;
      record("answer", [key, event.target.value], before);
    } else if (group === "check" && R.CHECKS[key]?.includes(event.target.value)) {
      state.checks[key] = event.target.value;
      record("official", [key, event.target.value], before);
    }
  });

  $("#reasons").addEventListener("click", (event) => {
    const { dismiss, restore } = event.target.dataset || {};
    if (!dismiss && !restore) return;
    const before = R.evaluate(state).verdict;
    state.dismissed = dismiss ? [...new Set([...state.dismissed, dismiss])] : state.dismissed.filter((code) => code !== restore);
    record("dismiss", "", before);
    $("#verdict").focus({ preventScroll: true });
  });

  $("#copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#message").textContent);
      $("#copy-status").textContent = t().copied;
    } catch { $("#copy-status").textContent = t().copyFailed; }
  });

  $("#delete").addEventListener("click", () => {
    check += 1;
    localStorage.removeItem(STORE);
    state = R.newState(); trail = []; isExample = false;
    $("#ad").value = ""; $("#reply").value = "";
    render();
    $("#ad").focus();
  });

  $("#ai-send").addEventListener("click", async () => {
    const mine = check;
    const replies = state.replies.length;
    const before = R.evaluate(state);
    const parts = unread();
    let count = 0;
    $("#ai-send").disabled = true;
    $("#ai-status").textContent = t().reading;
    try {
      for (const text of parts) {
        const data = await askReader("text", text);
        if (mine !== check || replies !== state.replies.length) return;
        const known = new Set(R.evaluate(state).signs.map((sign) => sign.code));
        const added = R.acceptModelSigns(text, data.signs).filter((sign) => !known.has(sign.code));
        state.modelSigns = [...state.modelSigns, ...added];
        state.aiRead += 1;
        count += added.length;
      }
      record("ai", "", before.verdict);
      $("#ai-status").textContent = count ? t().aiAdded.replace("{n}", String(count)) : t().aiNone;
      if (count) toVerdict();
    } catch {
      if (count) record("ai", "", before.verdict);
      $("#ai-status").textContent = t().aiFailed;
    } finally { $("#ai-send").disabled = false; }
  });

  $("#device-load").addEventListener("click", async () => {
    $("#device-load").disabled = true;
    const progress = (value) => { $("#device-status").textContent = t().deviceLoading.replace("{n}", String(Math.round(value * 100))); };
    progress(0);
    try {
      await device.load({ userConfirmed: true, onProgress: progress });
      $("#device-status").textContent = "";
      render();
      $("#ai-send").focus();
    } catch { $("#device-status").textContent = t().deviceFailed; }
    finally { $("#device-load").disabled = false; }
  });

  $("#photo").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      pendingImage = (await globalThis.AmanStepEvidenceAgent.prepareImage(file)).dataUrl;
      $("#photo-preview").src = pendingImage;
      $("#photo-consent").hidden = false;
      $("#ad-status").textContent = "";
    } catch { $("#ad-status").textContent = t().photoFailed; }
  });
  const clearPhoto = () => { pendingImage = ""; $("#photo-preview").removeAttribute("src"); $("#photo-consent").hidden = true; };
  $("#photo-cancel").addEventListener("click", clearPhoto);
  $("#photo-send").addEventListener("click", async () => {
    const image = pendingImage;
    clearPhoto();
    $("#ad-status").textContent = t().reading;
    try {
      const data = await askReader("screenshot", image);
      if (typeof data.transcript !== "string" || !data.transcript) throw new Error("no_transcript");
      $("#ad").value = data.transcript.slice(0, 4000);
      $("#ad-status").textContent = t().photoDone;
      $("#ad").focus();
    } catch { $("#ad-status").textContent = t().photoFailed; }
  });

  load();
  if (state.ad) $("#ad").value = state.ad;
  render();
  const allowDevice = () => { deviceAllowed = Boolean(navigator.gpu) && !reader.text; render(); };
  if (!relayBase) allowDevice();
  else {
    fetch(`${relayBase}/health`, { cache: "no-store", credentials: "omit" })
      .then((response) => response.json())
      .then((health) => {
        reader = { text: health?.listing_reader?.enabled === true, screenshots: health?.listing_reader?.reads_screenshots === true };
        allowDevice();
      })
      .catch(allowDevice);
  }
})();
