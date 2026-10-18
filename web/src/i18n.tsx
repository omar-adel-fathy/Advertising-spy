// Bilingual dictionary: every key carries its EN + AR value side by side (prevents drift).
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { CREDIT } from './credit';

export type Lang = 'ar' | 'en';

type Pair = { en: string; ar: string };

export const DICT: Record<string, Pair> = {
  // brand + navigation
  brand: { en: 'AdSpyer', ar: 'AdSpyer' },
  tagline: { en: 'See the ads that are winning — before they beat you.', ar: 'شوف الإعلانات اللي بتكسب — قبل ما تضربك.' },
  nav_landing: { en: 'Home', ar: 'الرئيسية' },
  nav_spy: { en: 'Spy', ar: 'المنافسين' },
  nav_ads: { en: 'Ads feed', ar: 'الإعلانات' },
  nav_script: { en: 'Script lab', ar: 'مختبر السكربت' },
  nav_saved: { en: 'Saved', ar: 'المحفوظات' },
  nav_brand: { en: 'My brand', ar: 'البراند' },
  nav_admin: { en: 'Admin', ar: 'الإدارة' },
  login: { en: 'Log in', ar: 'دخول' },
  logout: { en: 'Log out', ar: 'خروج' },
  get_started: { en: 'Start free', ar: 'ابدأ مجانًا' },
  // landing — Google-style hero
  hero_h1_a: { en: 'Spy on every competitor.', ar: 'اتجسس على كل منافس.' },
  hero_h1_b: { en: 'See their ad before it beats you.', ar: 'شوف إعلانه قبل ما يضربك.' },
  hero_cta: { en: 'Start spying free', ar: 'ابدأ التجسس مجانًا' },
  go_to_app: { en: 'Go to my app', ar: 'ادخل تطبيقي' },
  hero_badge: { en: 'AI-Powered Ad Intelligence', ar: 'ذكاء اصطناعي لتحليل إعلانات المنافسين' },
  search_placeholder: { en: 'Type a competitor, handle, niche or hashtag…', ar: 'اكتب منافسًا أو حسابًا أو نيتش أو هاشتاج…' },
  search_placeholder_comp: { en: 'Type your competitor — handle, niche or hashtag…', ar: 'اكتب منافسك — حساب أو نيتش أو هاشتاج…' },
  search_ai: { en: 'Search with AI', ar: 'بحث بالـ AI' },
  search_direct: { en: 'Direct search', ar: 'بحث مباشر' },
  search_go: { en: 'Search', ar: 'بحث' },
  search_track: { en: 'Track competitor', ar: 'تعقب المنافس' },
  track_heading: { en: 'Competitor tracking', ar: 'تعقب المنافسين' },
  track_sub: {
    en: 'Only know their name? We find every account that uses it — TikTok, Instagram and more — then you pick a target.',
    ar: 'تعرف اسمه بس؟ نجيبلك كل حساب بيستخدم الاسم ده — تيك توك وإنستجرام وزيادة — وبعدين تختار هدفك.',
  },
  track_go: { en: 'Find accounts', ar: 'لقّي الحسابات' },
  track_found: { en: 'Accounts found', ar: 'حسابات موجودة' },

  track_none_title: { en: 'No public accounts matched', ar: 'مفيش حسابات عامة ظهرت' },
  track_none_hint: {
    en: 'The source returned no usable accounts for this query — try the exact handle (@brand), another platform, or gather ads first (ads often reveal the account).',
    ar: 'المصدر رجّع مفيش حسابات صالحة للبحث ده — جرب الحساب بالظبط (@البراند) أو منصة تانية، أو اجمع إعلانات الأول (الإعلانات بتكشف الحساب).',
  },
  track_open: { en: 'Open', ar: 'افتح' },
  track_scoop: { en: 'Scoop this handle', ar: 'اجمع الحساب ده' },
  track_empty: { en: 'No public accounts matched yet. Try the exact handle.', ar: 'مفيش حسابات عامة لسه. جرب الحساب بالظبط.' },
  track_hint: { en: 'Tip: a @handle works best, but a plain name works too.', ar: 'ملحوظة: الحساب @ بـالأحسن، بس الاسم العادي بيشغال كمان.' },
  platforms: { en: 'Covers', ar: 'منصات مغطاة' },
  track_teaser_t: { en: 'Competitor tracking — even from just a name', ar: 'تعقب المنافسين — حتى من الاسم بس' },
  track_teaser_d: {
    en: 'You do not need to know their handles. Type the brand name, AdSpyer finds every public account using it, then scoops their best content on your command.',
    ar: 'مش لازم تعرف حساباتهم. اكتب اسم البراند، وAdSpyer يجيبلك كل الحسابات العامة اللي بتستخدمه، وبعدين تجمع أقوى محتواها بضغطة.',
  },
  feat_1_t: { en: 'Real competitor intelligence', ar: 'جاسوسية حقيقية على المنافسين' },
  feat_1_d: { en: 'Any account, hashtag or keyword — pulled straight from the platform APIs with public metrics, not invented numbers.', ar: 'أي حساب أو هاشتاج أو كلمة — يسحبها من الواجهات الرسمية بأرقام عامة حقيقية، مش أرقام متخزوعة.' },
  feat_2_t: { en: 'An explainable AI score', ar: 'تقييم AI واضح ومفهوم' },
  feat_2_d: { en: 'Hook strength, retention structure, offer clarity, emotional pull, credibility — each 0–25 scored with notes. Never a black box.', ar: 'قوة الهوك، بنية الاحتفاظ، وضوح العرض، الجذب العاطفي، المصداقية — كل واحدة بتقييم من 0 لـ25 مع شرح. بدون صندوق أسود.' },
  feat_3_t: { en: 'Hooks classified, objections mapped', ar: 'تصنيف الهوكات وضد الاعتراضات' },
  feat_3_d: { en: 'Every hook gets a technique name from a taxonomy, and every unhandled buyer objection comes with the exact counter-copy.', ar: 'كل هوك بيتصنف باسمين تقنيته من تشكيلة معروفة، وكل اعتراض بتاع المشتري معاه الجواب النصي اللي يكسره.' },
  feat_4_t: { en: 'Remix winners into originals', ar: 'حوّل الإعلانات الناجحة لنسخك' },
  feat_4_d: { en: 'Keep the proven structure, replace the words — a fresh script in your tone, niche and language (Arabic Lusha or English).', ar: 'خُد البنية اللي اثبت نجاحها وغيّر الكلام — سكربت جديد بلهجتك ومجالك وبالإنجليزي أو بالعربي الفصحى.' },
  how_t: { en: 'How it works', ar: 'إزاي بيشتغل' },
  features_title: { en: 'Why AdSpyer wins', ar: 'ليه AdSpyer بيكسب' },
  how_1: { en: 'Pick a competitor, hashtag or niche', ar: 'اختر منافس أو هاشتاج أو نيتش' },
  how_2: { en: 'AdSpyer pulls the winners + AI scores them', ar: 'AdSpyer يجيب الأقوى + يحللها بالـ AI' },
  how_3: { en: 'Learn the lessons, remix, outperform', ar: 'خد الدروس، ريمكس، واكسب الحرب' },
  footer_made: { en: `Developed by ${CREDIT.developer}`, ar: 'تم التطوير بواسطة عمر عادل' },
  footer_privacy: { en: 'Privacy', ar: 'الخصوصية' },
  footer_terms: { en: 'Terms', ar: 'الشروط' },
  footer_rights: { en: 'All rights reserved.', ar: 'كل الحقوق محفوظة.' },

  // ---------- landing v2: source strip ----------
  strip_lead: { en: 'Every number comes from an official public source', ar: 'كل رقم بييجي من مصدر عام رسمي' },
  strip_note: {
    en: 'Public endpoints only — no private data, no invented numbers.',
    ar: 'واجهات عامة بس — ولا بيانات خاصة ولا أرقام متخزوعة.',
  },
  strip_item_api: { en: 'Public APIs only', ar: 'واجهات عامة بس' },
  strip_item_lock: { en: 'No private data', ar: 'مفيش بيانات خاصة' },
  strip_item_nofake: { en: 'No invented numbers', ar: 'مفيش أرقام متخزوعة' },

  // ---------- landing v2: pillars (interactive explainer) ----------
  pillars_sub: {
    en: 'Four things AdSpyer does that a folder of saved screenshots never will.',
    ar: 'أربع حاجات AdSpyer بيعملها ومجلد صور محفوظة مش هيعملها أبدًا.',
  },
  pillars_hint: { en: 'Pick one to see it', ar: 'اختار واحدة عشان تشوفها' },
  sample_tag: { en: 'Sample report', ar: 'تقرير عينة' },
  // panel 1 — real intelligence
  intel_src: { en: 'Official public sources', ar: 'مصادر عامة رسمية' },
  intel_1: { en: 'You search an account, a hashtag or a keyword', ar: 'انت تدوّر على حساب أو هاشتاج أو كلمة' },
  intel_2: { en: 'We pull their strongest public posts', ar: 'ونجيبلك أقوى محتوى عام عندهم' },
  intel_3: { en: 'You get real views, likes, comments and shares', ar: 'وتشوف مشاهدات وإعجابات وكومنتات ومشاركات حقيقية' },
  intel_badge_1: { en: 'Public API', ar: 'واجهة عامة' },
  intel_badge_2: { en: 'Real numbers', ar: 'أرقام حقيقية' },
  intel_badge_3: { en: 'Zero invented', ar: 'صفر تخمين' },
  demo_media_1: { en: '“Stop doing this in the gym — it’s why your knees hate you”', ar: '«وقف تعمل كده في الجيم — عشان كذا ركبتك بتكرهك»' },
  demo_media_2: { en: '“We tracked 100 founders for 90 days. Same mistake, every time.”', ar: '«تابعنا 100 مؤسس لـ90 يوم. نفس الغلطة، كل مرة.»' },
  demo_media_3: { en: '“The 3-second test before you spend on any ad”', ar: '«اختبار الـ3 ثواني قبل ما تصرف فلوس على أي إعلان»' },

  // panel 2 — explainable score
  score_title: { en: 'Five axes. One verdict you can argue with.', ar: 'خمس محاور. وحكم تقدر تاخد عليه.' },
  score_hint: { en: 'Tap any axis to read why it scored that way.', ar: 'دوس على أي محور عشان تعرف ليه اتقيّم كده.' },
  score_total: { en: 'Total', ar: 'المجموع' },
  score_axis_1: { en: 'Hook strength', ar: 'قوة الهوك' },
  score_axis_2: { en: 'Retention structure', ar: 'بنية الاحتفاظ' },
  score_axis_3: { en: 'Offer clarity', ar: 'وضوح العرض' },
  score_axis_4: { en: 'Emotional pull', ar: 'الجذب العاطفي' },
  score_axis_5: { en: 'Credibility', ar: 'المصداقية' },
  score_note_1: {
    en: 'Does the first line earn the second? A weak hook caps the whole ad, no matter how good the offer is.',
    ar: 'أول جملة بتكسب تاني جملة ولا لأ؟ هوك ضعيف بيحدّ الإعلان كله مهما كان العرض قوي.',
  },
  score_note_2: {
    en: 'Retention is the pattern of payoffs: when the viewer gets a reason to stay to second 7, then to 15.',
    ar: 'الاحتفاظ هو نمط المكافآت: إيه اللي يخلي المشاهد يكمّل لثانية 7، وبعدين لـ15.',
  },
  score_note_3: {
    en: 'Can a stranger repeat your offer after one pass — price, what they get, and what happens next?',
    ar: 'واحد ما عرفش حاجه يقدر يقول عرضك بعد مرة واحدة: السعر، وإيه اللي هياخده، وإيه اللي هيحصل بعد كده.',
  },
  score_note_4: {
    en: 'Emotion is the engine of sharing: identity, status, fear of missing out, or a promise they can picture.',
    ar: 'العاطفة هي محرك المشاركة: هويتك، مكانتك، خوفك من الفوات، أو وعد تقدر تتخيله.',
  },
  score_note_5: {
    en: 'Proof beats promise: numbers, faces, before/after, and a reason to believe the seller.',
    ar: 'الدليل بيكسب الوعد: أرقام، وشوش، قبل/بعد، وسبب يخليك تصدق البائع.',
  },

  // panel 3 — hooks + objections
  tax_title: { en: 'Every hook gets a name from a known taxonomy', ar: 'كل هوك بيتسمّى باسم تقنيته من تشكيلة معروفة' },
  tax_note: {
    en: 'Name the technique and the trick stops working on you. Then reuse it on purpose.',
    ar: 'لما تعرف اسم التقنية، الخدعة بتفقد سحرها عليك. وبعدين تستخدمها عن قصد.',
  },
  hook_1: { en: 'Pattern interrupt', ar: 'قاطع الروتين' },
  hook_2: { en: 'Curiosity gap', ar: 'فجوة الفضول' },
  hook_3: { en: 'Problem–agitate–solve', ar: 'مشكلة – تهيج – حل' },
  hook_4: { en: 'Social proof', ar: 'دليل اجتماعي' },
  hook_5: { en: 'Direct offer', ar: 'عرض مباشر' },
  hook_6: { en: 'Anti-scam opener', ar: 'افتتاحية ضد النصب' },
  hook_7: { en: 'Before / after', ar: 'قبل / بعد' },
  hook_8: { en: 'Authority bias', ar: 'انحياز السلطة' },
  obj_title: { en: 'Every objection arrives with the line that kills it', ar: 'كل اعتراض بيجي معاه الجواب اللي يكسره' },
  obj_q1: { en: '“This is too expensive for me.”', ar: '«ده غالي عليّا أوي.»' },
  obj_a1: {
    en: '“One month of the paid ads you are already running buys this. Then it stops costing you anything.”',
    ar: '«شهر واحد من الإعلانات اللي بتصرفها أصلاً بيجيبلك ده. وبعدها بيبقى ببلاش.»',
  },
  obj_q2: { en: '“I don’t trust online sellers.”', ar: '«أنا مش بثق في اللي بيبيعوا أونلاين.»' },
  obj_a2: {
    en: '“Pay after you see the first result. If it does not work, walk away — that is the whole bet.”',
    ar: '«ادفع بعد ما تشوف أول نتيجة. لو مش هيشتغل، امشي — دي المخاطرة كلها.»',
  },
  obj_q3: { en: '“My audience is different.”', ar: '«جمهوري مختلف.»' },
  obj_a3: {
    en: '“Take the structure that worked and rewrite it for your niche, tone and language. Not their words — the bones.”',
    ar: '«خد البنية اللي نجحت وغيّرها لنيتشك ونبرتك ولغتك. مش كلامهم — العظام.»',
  },

  // panel 4 — remix
  remix_title: { en: 'Keep the proven bones. Replace every word.', ar: 'خُد العظام المجرَّبة. وغيّر كل كلمة.' },
  remix_note: {
    en: 'A remix is never a copy: same structure, new wording, your niche and your brand profile.',
    ar: 'الريمكس مش نقل أبدًا: نفس البنية، كلام جديد، مجالك وملف براندك.',
  },
  remix_placeholder: {
    en: 'Your version lands here — same bones, your words.',
    ar: 'نسختك هتظهر هنا — نفس العظام، كلامك انت.',
  },
  remix_label_before: { en: 'Theirs', ar: 'نسختهم' },
  remix_label_after: { en: 'Yours after remix', ar: 'نسختك بعد الريمكس' },
  remix_reset: { en: 'Show the original', ar: 'ورّيني الأصل' },
  remix_before: {
    en: '“Get the dream body in 30 days — spots are limited, DM me now.”',
    ar: '«جسم مثالي في 30 يوم — الأماكن محدودة، ابعتلي دلوقتي.»',
  },
  remix_after: {
    en: '“Same 30-day structure, your niche: owners of small gyms in Cairo fill 12-week transformation slots fast — 4 left for March.”',
    ar: '«نفس بنية الـ30 يوم، بس بمجالك: أصحاب الجيم الصغير في القاهرة بيحجزوا باقات 12 أسبوع بسرعة — فاضل 4 بس لشهر مارس.»',
  },

  // ---------- landing v2: competitor tracking demo ----------
  demo_title: { en: 'Track a competitor from the name alone', ar: 'تعقّب منافس من الاسم بس' },
  demo_sub: {
    en: 'You do not need their handle. Type the brand name — AdSpyer finds every public account using it, then collects the best content on your command.',
    ar: 'مش لازم تعرف حسابهم. اكتب اسم البراند — AdSpyer يجيب كل الحسابات العامة اللي بتستخدمه، وبعدين يجمع أقوى محتواها بضغطة.',
  },
  demo_input_ph: { en: 'Type a brand name…', ar: 'اكتب اسم براند…' },
  demo_try: { en: 'Try', ar: 'جرّب' },
  demo_searching: { en: 'Scanning public accounts…', ar: 'بنلف في الحسابات العامة…' },
  demo_found: { en: '{n} public accounts found for “{q}”', ar: 'لقينا {n} حساب عام لـ«{q}»' },
  demo_none: { en: 'No public match in this demo. Try another name.', ar: 'مفيش حساب عام في الديمو ده. جرّب اسم تاني.' },
  demo_scoop: { en: 'Scoop the best content', ar: 'اجمع أقوى محتوى' },
  demo_scooped: { en: 'Best content queued for your AI analysis', ar: 'أقوى محتوى في الطابور لتحليل الـ AI' },
  demo_note: {
    en: 'Interactive demo running on sample accounts — sign in to run it on a real brand.',
    ar: 'ديمو تفاعلي على حسابات تجريبية — سجّل دخول عشان تشغّله على براند حقيقي.',
  },

  // ---------- landing v2: how it works ----------
  how_1_d: { en: 'Type a competitor, a hashtag or a niche.', ar: 'اكتب منافس أو هاشتاج أو نيتش.' },
  how_2_d: { en: 'AdSpyer pulls the winners and scores each one with AI.', ar: 'AdSpyer يجيب الأقوى ويقيّم كل واحدة بالـ AI.' },
  how_3_d: { en: 'Read the lesson, remix the winner, ship your version.', ar: 'اقرأ الدرس، ريمكس الرابح، وابدأ نسختك.' },

  // ---------- landing v2: faq ----------
  faq_title: { en: 'Questions people actually ask', ar: 'أسئلة الناس بتسألها فعلاً' },
  faq_1_q: { en: 'Is the data real?', ar: 'البيانات حقيقية؟' },
  faq_1_a: {
    en: 'Yes — every metric comes from the platforms’ own public endpoints. If a number is not public, we show it as unavailable instead of guessing.',
    ar: 'أيوه — كل رقم بييجي من الواجهات العامة بتاعت المنصات نفسها. لو الرقم مش عام، بنكتبه «غير متاح» بدل ما نتخيله.',
  },
  faq_2_q: { en: 'Do I need to know their handle?', ar: 'لازم أعرف حسابهم؟' },
  faq_2_a: {
    en: 'No. Type the brand name and we look for every public account using it, then you pick the target and scoop it.',
    ar: 'لأ. اكتب اسم البراند وهنلف على كل حساب عام بيستخدمه، وبعدين انت تختار الهدف ونجمعه.',
  },
  faq_3_q: { en: 'Is the AI score a black box?', ar: 'تقييم الـ AI صندوق أسود؟' },
  faq_3_a: {
    en: 'No. Five axes, each scored 0–25 with a written reason. Read it, disagree with it, decide for yourself.',
    ar: 'لأ. خمس محاور، كل واحد من 0 لـ25 مع سبب مكتوب. اقراه، واخالف فيه، وقرّر بنفسك.',
  },
  faq_4_q: { en: 'Is a remix just a copy?', ar: 'الريمكس مجرد نقل؟' },
  faq_4_a: {
    en: 'Never. We keep the structure that worked and rewrite the words in your niche, tone and language, using your brand profile.',
    ar: 'أبدًا. بنخلي البنية اللي نجحت ونغيّر الكلام في مجالك ونبرتك ولغتك، اعتمادًا على ملف براندك.',
  },
  faq_5_q: { en: 'Which languages work?', ar: 'في لغات غيرها؟' },
  faq_5_a: {
    en: 'Arabic and English — analysis, explanations and rewrites all follow the language you pick.',
    ar: 'عربي وإنجليزي — التحليل والشروحات والريمكس كلهم بتمشي باللغة اللي انت اخترتها.',
  },
  faq_6_q: { en: 'Are you affiliated with Meta, TikTok or Google?', ar: 'عندكم علاقة مع ميتا أو تيك توك أو جوجل؟' },
  faq_6_a: {
    en: 'No. AdSpyer is an independent tool reading public sources. It is not affiliated with, endorsed by or sponsored by any platform.',
    ar: 'لأ. AdSpyer أداة مستقلة بتقرأ مصادر عامة. مش تابعة ولا معتمدة ولا برعاية من أي منصة.',
  },

  // ---------- landing v2: final cta ----------
  cta_sub: {
    en: 'Start free, scoop one competitor, and read the full report before you decide anything.',
    ar: 'ابدأ مجانًا، اجمع منافس واحد، واقرا التقرير كله قبل ما تاخد أي قرار.',
  },
  cta_note: {
    en: 'Real data. Explainable AI. Copies that are yours.',
    ar: 'بيانات حقيقية. ذكاء اصطناعي واضح. ونسخ ليك انت.',
  },

  // auth
  login_title: { en: 'Welcome back', ar: 'أهلاً بعودتك' },
  signup_title: { en: 'Create your account', ar: 'اعمل حسابك' },
  continue_google: { en: 'Continue with Google', ar: 'الدخول بجوجل' },
  or_email: { en: 'or with email', ar: 'أو بالإيميل' },
  email: { en: 'Email', ar: 'الإيميل' },
  password: { en: 'Password', ar: 'الباسورد' },
  name: { en: 'Name', ar: 'الاسم' },
  consent_checkbox: {
    en: 'I confirm I am 13+ and I accept the {terms} and {privacy}.',
    ar: 'أؤكد أن عمري 13+ وأوافق على {terms} و{privacy}.',
  },
  create_account: { en: 'Create account', ar: 'أنشئ الحساب' },
  no_account: { en: 'No account yet?', ar: 'ما عندك حساب؟' },
  have_account: { en: 'Already a member?', ar: 'عندك حساب بالفعل؟' },
  err_bad_credentials: { en: 'Wrong email or password.', ar: 'إيميل أو باسورد غلط.' },
  err_email_taken: { en: 'This email is already registered.', ar: 'الإيميل ده مسجل قبله.' },
  err_weak_password: { en: 'Password must be 8+ characters.', ar: 'الباسورد لازم 8 حروف فأكثر.' },
  err_consent_required: { en: 'You must accept the terms to continue.', ar: 'لازم توافق على الشروط عشان تكمل.' },
  err_invalid_email: { en: 'Enter a valid email.', ar: 'أدخل إيميل صحيح.' },
  err_google: { en: 'Google sign-in failed. Try again.', ar: 'عتبت الدخول بجوجل. جرب تاني.' },
  err_generic: { en: 'Something failed. Try again.', ar: 'حصلت مشكلة. جرب تاني.' },

  // onboarding
  onboard_title: { en: 'Let us tune AdSpyer to you', ar: 'خلينا نظبط AdSpyer على شغلك' },
  onboard_lang_q: { en: 'What language should the AI analyze in?', ar: 'الـ AI يحلل بكام لغة؟' },
  onboard_niche_q: { en: 'What is your niche or market?', ar: 'إيه نيتش أو مجالك؟' },
  onboard_goal_q: { en: 'What will you use it for most?', ar: 'هتستخدمه للأيه أكتر؟' },
  onboard_goal_1: { en: 'Spy on competitors', ar: 'جاسوسية المنافسين' },
  onboard_goal_2: { en: 'Write better scripts', ar: 'أكتب سكربتات أقوى' },
  onboard_goal_3: { en: 'Study winning hooks', ar: 'أدرس الهوكات اللي بتكسب' },
  onboard_done: { en: 'Done — take me in', ar: 'خلصت — دخّلني' },
  onboard_step: { en: 'Step', ar: 'خطوة' },

  // app shell
  remaining_today: { en: 'AI analyses left today', ar: 'بواقي تحليلات الـ AI النهارده' },
  demo_banner: { en: 'Demo mode — data is local', ar: 'وضع تجريبي — البيانات محلية' },

  // spy
  spy_heading: { en: 'Spy on a competitor', ar: 'اجسوس على منافس' },
  spy_sub: { en: 'Channel, handle, hashtag or keyword. We pull their top public content with real numbers.', ar: 'قناة أو حساب أو هاشتاج أو كلمة. نجيبلك أقوى محتوى عام بأرقام حقيقية.' },
  platform: { en: 'Platform', ar: 'المنصة' },
  query: { en: 'Target', ar: 'الهدف' },
  analyzing: { en: 'Analyzing…', ar: 'جاري التحليل…' },
  analyze: { en: 'Analyze', ar: 'حلل' },
  remix: { en: 'Remix', ar: 'ريمكس' },
  save: { en: 'Save hook', ar: 'احفظ الهوك' },
  saved: { en: 'Saved', ar: 'متحفظ' },
  err_scoop_limit: { en: 'Daily scoop limit reached. Back tomorrow.', ar: 'خلص حد الجمع اليومي. بكرة نكمل.' },
  err_analysis_limit: { en: 'Daily AI limit reached. Back tomorrow.', ar: 'خلص حد الـ AI اليومي. بكرة نكمل.' },
  err_no_services: { en: 'Live scoping has not been configured yet. Come back soon.', ar: 'التشغيل المباشر لسه مظبطش. ريّح نفسك تاني بعد شوية.' },
  err_generic_load: { en: 'Could not load. Try again.', ar: 'معرفناش نجيب. جرب تاني.' },
  empty_spy: { en: 'Scoop a competitor to see their best content here.', ar: 'جيمع منافس عشان نشوف أقوى محتواه هنا.' },

  // analysis display
  score: { en: 'Score', ar: 'الدرجة' },
  grade: { en: 'Grade', ar: 'التقدير' },
  breakdown: { en: 'Score breakdown', ar: 'تفصيل الدرجة' },
  hookType: { en: 'Hook technique', ar: 'تقنية الهوك' },
  hookOpener: { en: 'How it opens', ar: 'إزاي بيفتح' },
  signals: { en: 'Performance signals', ar: 'إشارات الأداء' },
  structure: { en: 'Structure (seconds)', ar: 'البنية (ثواني)' },
  pros: { en: 'Pros', ar: 'التميزات' },
  cons: { en: 'Cons', ar: 'العيوب' },
  objections: { en: 'Objections + fixes', ar: 'الاعتراضات + الحل' },
  whatToLearn: { en: 'Learn from it', ar: 'خد منه' },
  howToCompete: { en: 'How to beat it', ar: 'إزاي تتغلب عليه' },
  recommendation: { en: 'Verdict', ar: 'الحكم' },
  rewriteHook: { en: 'Sharper hook (by AI)', ar: 'هوك أقوى (من الـ AI)' },
  facts_views: { en: 'Views', ar: 'مشاهدات' },
  facts_likes: { en: 'Likes', ar: 'إعجابات' },
  facts_comments: { en: 'Comments', ar: 'كومنتات' },
  facts_shares: { en: 'Shares', ar: 'مشاركات' },
  facts_saves: { en: 'Saves', ar: 'حفظ' },
  facts_er: { en: 'Engagement rate', ar: 'معدل التفاعل' },
  judgedBy_ai: { en: 'AI estimate — give it your own pass', ar: 'تقدير AI — راجعه بعينك' },
  judgedBy_heur: { en: 'Local heuristic — AI unavailable right now', ar: 'تحليل محلي — الـ AI مش متاح حاليًا' },
  print_report: { en: 'Print / PDF', ar: 'اطبع / PDF' },
  remix_copied: { en: 'Copied to your script lab', ar: 'اتسحب في مختبر السكربت' },

  // ads feed
  ads_heading: { en: 'Ads feed (curated)', ar: 'خلاصة الإعلانات (مختارة)' },
  ads_sub: { en: 'Harvested winners, approved by our curation. Nothing here we would not run ourselves.', ar: 'إعلانات ناجحة مجمّعة وموافق عليها بعد مراجعة. مفيش حاجة هنا ما كنش نشتغلها بأنفسنا.' },
  harvest: { en: 'Harvest fresh', ar: 'اجمع جديد' },
  niche: { en: 'Niche', ar: 'النيتش' },
  source: { en: 'Source', ar: 'المصدر' },
  all: { en: 'All', ar: 'الكل' },
  empty_ads: { en: 'The feed hasn’t had its first harvest yet. One is on its way.', ar: 'الخلاصة لسه ما جمدتش أول تجميع. جاي في الطريق.' },
  publishedAt: { en: 'Published', ar: 'تاريخ النشر' },

  // script lab
  script_heading: { en: 'Script lab', ar: 'مختبر السكربت' },
  script_sub: { en: 'Paste any hook, script or ad copy. Get an explainable score, objection map and a sharper hook.', ar: 'الصق أي هوك أو سكربت أو نص إعلان. هتلاقي درجة واضحة، خريطة اعتراضات، وهوك أقوى.' },
  script_placeholder: { en: 'Paste the script here…', ar: 'ألصق السكربت هنا…' },
  script_go: { en: 'Analyze script', ar: 'حلل السكربت' },
  remix_go: { en: 'Remix for my brand', ar: 'ريمكس لبراندي' },
  remix_beats: { en: 'Beats', ar: 'البيتات' },
  remix_tips: { en: 'Execution tips', ar: 'نصايح التنفيذ' },

  // saved
  saved_heading: { en: 'Saved hooks', ar: 'الهوكات المحفوظة' },
  empty_saved: { en: 'Nothing saved yet — hook winners from the Spy tab.', ar: 'مفيش حاجة محفوظة — احفظ الهوكات من تاب التجسس.' },
  remove: { en: 'Remove', ar: 'شيلها' },

  // brand
  brand_heading: { en: 'My brand profile', ar: 'ملف البراند' },
  brand_sub: { en: 'Used by the remix engine to keep every rewrite on-brand.', ar: 'المحرك بيعتمده في الريمكس عشان كل نسخة تطلع على هوية البراند.' },
  brand_name: { en: 'Name', ar: 'الاسم' },
  brand_desc: { en: 'What does the brand do?', ar: 'البراند بيعمل إيه؟' },
  brand_tone: { en: 'Tone of voice', ar: 'نبرة الصوت' },
  brand_save: { en: 'Save', ar: 'حفظ' },
  brand_saved_ok: { en: 'Brand saved.', ar: 'البراند اتحفظ.' },

  // admin
  admin_title: { en: 'AdSpyer Admin', ar: 'إدارة AdSpyer' },
  admin_user: { en: 'Admin user', ar: 'المستخدم' },
  admin_pass: { en: 'Admin password', ar: 'كلمة السر' },
  admin_login: { en: 'Sign in', ar: 'دخول' },
  admin_pending: { en: 'Pending', ar: 'بالانتظار' },
  admin_approved: { en: 'Approved', ar: 'موافق' },
  admin_featured: { en: 'Featured', ar: 'مميز' },
  admin_rejected: { en: 'Rejected', ar: 'مرفوض' },
  approve: { en: 'Approve', ar: 'موافقة' },
  feature: { en: 'Feature', ar: 'تمييز' },
  reject: { en: 'Reject', ar: 'رفض' },
  admin_stats: { en: 'Stats', ar: 'إحصائيات' },
  admin_pool: { en: 'API pools', ar: 'بوابات الـ API' },
  admin_users: { en: 'Users', ar: 'المستخدمين' },
  admin_backup: { en: 'Back to pending', ar: 'رجّع للانتظار' },
  admin_audit: { en: 'Activity log', ar: 'سجل النشاط' },
  admin_tab_users: { en: 'Users', ar: 'المستخدمون' },
  admin_tab_audit: { en: 'Activity', ar: 'النشاط' },
  admin_tab_listings: { en: 'Listings', ar: 'الإعلانات' },
  admin_joined: { en: 'Joined', ar: 'انضم' },
  admin_provider: { en: 'Sign-in', ar: 'الدخول' },
  admin_user_empty: { en: 'No users registered yet.', ar: 'مفيش مستخدمين مسجلين لسه.' },
  admin_audit_empty: { en: 'No activity recorded yet.', ar: 'مفيش نشاط مسجل لسه.' },
  admin_keys_add: { en: 'Add Apify API keys', ar: 'إضافة مفاتيح Apify' },
  admin_keys_add_hint: { en: 'Paste one or more keys (comma or newline separated). Stored privately server-side, shown masked only.', ar: 'الصق مفتاح أو أكثر (بفاصلة أو سطر جديد). متخزنة بسرية على السيرفر وبتظهر مخفية فقط.' },
  admin_keys_add_go: { en: 'Add to pool', ar: 'إضافة للمجموعة' },
  admin_keys_remove: { en: 'Remove', ar: 'إزالة' },
  admin_keys_reset: { en: 'Reset tripped keys', ar: 'إعادة تشغيل المفاتيح المتوقفة' },
  admin_keys_empty: { en: 'No keys stored yet — the pool falls back to the deployment env secret.', ar: 'مفيش مفاتيح متخزنة — المجموعة بتستخدم السر من النشر.' },
  admin_keys_env_fallback: { en: 'Env fallback active', ar: 'احتياطي البيئة شغال' },
  admin_keys_used: { en: 'Used today', ar: 'استُخدم اليوم' },
  admin_keys_spend: { en: 'Spend', ar: 'الإنفاق' },
  admin_keys_runs: { en: 'Total runs', ar: 'إجمالي التشغيلات' },
  admin_keys_tripped: { en: 'Tripped', ar: 'متوقف' },
  admin_keys_ok: { en: 'Ready', ar: 'جاهز' },

  // app shell + redesigned sections
  app_research: { en: 'Research', ar: 'البحث' },
  app_workspace: { en: 'Workspace', ar: 'مساحة العمل' },
  spy_eyebrow: { en: 'Competitor research', ar: 'أبحاث المنافسين' },
  spy_title: { en: 'Find the ads your competitors are running.', ar: 'شوف إعلانات منافسيك اللي شغالة.' },
  spy_lede: {
    en: 'Search brands, social accounts, hashtags and keywords to discover public creatives and advertising inspiration.',
    ar: 'ابحث عن براندات أو حسابات أو هاشتاجات أو كلمات لتكتشف الإعلانات العامة والإلهام الإعلاني.',
  },
  spy_input_label: { en: 'Competitor or keyword', ar: 'المنافس أو الكلمة' },
  spy_placeholder: { en: 'Try nike.com, @brandname, #skincare or running shoes', ar: 'جرب nike.com أو @براند أو #skincare أو running shoes' },
  spy_search_ads: { en: 'Search ads', ar: 'ابحث في الإعلانات' },
  try_examples: { en: 'Try', ar: 'جرب' },
  recent_title: { en: 'Recent searches', ar: 'آخر عمليات البحث' },
  recent_clear: { en: 'Clear', ar: 'مسح' },
  results_for: { en: 'Results for', ar: 'نتائج' },
  results_count: { en: '{n} creatives', ar: '{n} إعلان' },
  sort_label: { en: 'Sort', ar: 'الترتيب' },
  sort_recent: { en: 'Newest first', ar: 'الأحدث أولًا' },
  sort_views: { en: 'Most views', ar: 'الأكثر مشاهدة' },
  sort_likes: { en: 'Most likes', ar: 'الأكثر إعجابًا' },
  type_all: { en: 'All types', ar: 'كل الأنواع' },
  type_video: { en: 'Video', ar: 'فيديو' },
  type_image: { en: 'Image', ar: 'صورة' },
  state_error_title: { en: 'Search failed', ar: 'فشل البحث' },
  state_error_hint: {
    en: 'The search could not be completed. Your query is kept — try again or come back later.',
    ar: 'مقدرناش نكمل البحث. كلمة البحث محفوظة — جرب تاني أو ارجع بعد شوية.',
  },
  retry: { en: 'Try again', ar: 'جرب تاني' },
  state_empty_title: { en: 'No public creatives found', ar: 'مفيش إعلانات عامة' },
  state_empty_hint: {
    en: 'Nothing public matched this query on the selected platform. Try a different platform, a handle instead of a name, or a broader keyword.',
    ar: 'مفيش نتائج عامة للكلمة دي على المنصة المختارة. جرب منصة تانية أو حساب @ بدل الاسم أو كلمة أوسع.',
  },
  save_ad: { en: 'Save', ar: 'حفظ' },
  open_source: { en: 'Open', ar: 'فتح' },
  views_short: { en: 'views', ar: 'مشاهدة' },
  script_min_hint: { en: 'At least 20 characters for a meaningful analysis.', ar: 'على الأقل 20 حرف عشان تحليل مفيد.' },
  platform_all: { en: 'All platforms', ar: 'كل المنصات' },
  saved_sub: { en: '{n} saved', ar: '{n} محفوظ' },
  remove_confirm_title: { en: 'Remove this saved hook?', ar: 'تشيل الهوك ده؟' },
  remove_confirm_hint: { en: 'It will be deleted from your library. This cannot be undone.', ar: 'هيتشال من مكتبتك. مش هينفع ترجعه.' },
  cancel: { en: 'Cancel', ar: 'إلغاء' },
  filters_label: { en: 'Filters', ar: 'الفلاتر' },
  intro_1: {
    en: 'Search any brand, handle, hashtag or keyword across TikTok, Instagram, YouTube and Meta.',
    ar: 'ابحث عن أي براند أو حساب أو هاشتاج أو كلمة عبر تيك توك وإنستجرام ويوتيوب وميتا.',
  },
  intro_2: {
    en: 'Let the AI score every hook and map buyer objections — with the full reasoning shown.',
    ar: 'سيّم الـ AI تقييم كل هوك وخرايط اعتراضات المشترين — والسبب مكتوب بالكامل.',
  },
  intro_3: {
    en: 'Save the strongest hooks to your library, then remix them into scripts of your own.',
    ar: 'احفظ أقوى الهوكات في مكتبتك، وبعدين ريمكسها لسكربتات من إنتاجك.',
  },

  spy_pick_platform: { en: 'Choose a platform first', ar: 'اختار المنصة الأول' },
  spy_intent_ads: { en: 'Ads', ar: 'إعلانات' },
  spy_intent_track: { en: 'Accounts', ar: 'حسابات' },
  spy_go: { en: 'Search', ar: 'بحث' },
  spy_intent: { en: 'Search mode', ar: 'نوع البحث' },
  analysis_title: { en: 'Ad analysis', ar: 'تحليل الإعلان' },
  hook_label: { en: 'Hook', ar: 'الهوك' },
  copy: { en: 'Copy', ar: 'انسخ' },
  ai_down_title: { en: "The AI couldn't be reached — no analysis was made", ar: 'الـ AI مردّش — مفيش تحليل اتعمل' },
  ai_down_hint: {
    en: "Rather than show you made-up scores, we're showing nothing. Retry in a few seconds.",
    ar: 'بدل ما نوريك أرقام متألفة، مش هنعرض حاجة. جرّب تاني كمان ثواني.',
  },
  remix_again: { en: 'Remix again', ar: 'ريمكس تاني' },
  remix_for_brand_hint: {
    en: "Keeps this ad's proven structure and rewrites it for your brand profile — your profile stays untouched.",
    ar: 'بياخد هيكل الإعلان ده المجرّب ويكتبه من جديد لبراندك — ملف البراند بتاعك مش بيتغيّر.',
  },
  apply_to_brand: { en: 'Apply to my brand', ar: 'طبّقه على براندي' },
  apply_to_brand_ok: { en: 'Applied to your brand profile.', ar: 'انطبّق على ملف البراند بتاعك.' },
  apply_to_brand_hint: {
    en: 'Saves the voice, tagline and palette into My Brand — the Agent and Script Lab then build on it.',
    ar: 'بيحفظ الصوت والتاجلاين والألوان في براندي — عشان الـ Agent ومختبر السكربتات يبنوا عليها.',
  },
  err_pool_failed: {
    en: 'Your key pool is set, but the source request failed — check that the keys are valid and have credit (Admin → Apify keys shows the last errors).',
    ar: 'المفاتيح متظبطة بس الطلب للمصدر فشل — اتأكد إن المفاتيح صالحة وعندها رصيد (الأدمن → مفاتيح Apify بيعرض آخر الأخطاء).',
  },
  err_source_failed: {
    en: 'The platform source refused or timed out on this search — the query is fine, the provider is not. Try again shortly, or search the same brand on another platform.',
    ar: 'منصة المصدر رفضت أو اتأخرت على البحث ده — البحث سليم، المشكلة من المزود. جرب تاني بعد شوية أو دوّر على البراند ده على منصة تانية.',
  },
  err_agent_limit: {
    en: 'Daily agent runs are used up — the counter resets tomorrow.',
    ar: 'عدد ركضات الـ Agent اليومية خلصت — العد بيرجع بكرة.',
  },
  err_brandkit_limit: {
    en: 'Daily brand-kit generations are used up — back tomorrow.',
    ar: 'عدد توليدات الـ Brand Kit اليومية خلصت — نكرة بكرة.',
  },
  ads_in_review: { en: 'In review', ar: 'جاهزة تصرف' },

  // Agent page (ChatGPT/Claude-style home)
  nav_agent: { en: 'Agent', ar: 'الوكيل' },
  app_assistant: { en: 'No data invented — everything comes from your workspace.', ar: 'مفيش داتا مختلقة — كل حاجة جاية من مساحتك.' },
  agent_greeting: { en: 'Hey {name} — what are we spying on today?', ar: 'أهلاً {name} — هنتجسس على إيه النهاردة؟' },
  agent_hero_fallback: { en: 'What should I find for you?', ar: 'أهلّك — أجيبلك إيه؟' },
  agent_composer_ph: { en: 'Find my competitors and write my ad…', ar: 'دوّر على منافسي واكتب إعلاني…' },
  agent_mode_chat: { en: 'Chat', ar: 'دردشة' },
  agent_mode_report: { en: 'Ad plan', ar: 'خطة إعلان' },
  agent_attach: { en: 'Attach files', ar: 'أرفق ملفات' },
  agent_attach_note: { en: 'Up to 5 files — images, PDF, Word, Excel or text', ar: 'لحد 5 ملفات — صور أو PDF أو Word أو Excel أو نص' },
  agent_voice: { en: 'Voice input', ar: 'إدخال صوتي' },
  agent_listening: { en: 'Listening…', ar: 'بسمع…' },
  agent_send: { en: 'Send', ar: 'إرسال' },
  agent_use_brand: { en: 'Use my brand', ar: 'استخدم براندي' },
  agent_suggest_1: { en: 'Find my competitors', ar: 'دوّر على منافسي' },
  agent_suggest_2: { en: 'Show me what is working in my niche', ar: 'ورّيني إيه الشغال في مجالي' },
  agent_suggest_3: { en: 'Write my ad for today', ar: 'اكتبلي إعلان النهاردة' },
  agent_suggest_4: { en: 'Score my saved hooks', ar: 'قيّم الهوكات اللي حفظتها' },
  analysis_transcript: { en: 'What is said (audio transcript)', ar: 'اللي بيتقال (تفريغ الصوت)' },
  analysis_visual: { en: 'What the creative shows', ar: 'اللي الإعلان بيعرضه (من الصورة)' },
  agent_thinking: { en: 'Scanning your workspace and live ad sources…', ar: 'بفحص مساحتك ومصادر الإعلانات المباشرة…' },
  agent_live_note: {
    en: 'pulled {n} creatives live from Meta Ad Library for “{q}” — filed in review and cited below',
    ar: 'جبت {n} إعلان لايف من مكتبة إعلانات ميتا عن «{q}» — اتسجلت بالانتظار ومُقتبسة تحت',
  },
  agent_live_err: {
    en: 'live ad sources unavailable right now ({code}) — nothing invented to fill the gap',
    ar: 'مصادر الإعلانات المباشرة مش متاحة دلوقتي ({code}) — مفيش حاجة مختلقة لتغطية الفراغ',
  },
  agent_ads_paid: { en: 'Paid ads (Meta Ad Library)', ar: 'إعلانات مدفوعة (مكتبة إعلانات ميتا)' },
  agent_ads_organic: { en: 'Organic posts', ar: 'محتوى عضوي (بوستات)' },
  agent_ads_more: { en: 'Show {n} more', ar: 'اعرض {n} كمان' },
  agent_ad_play: { en: 'Play', ar: 'تشغيل' },
  agent_ad_open: { en: 'Open original', ar: 'افتح الأصلي' },
  agent_ad_running: { en: 'running {d}d', ar: 'شغال {d} يوم' },
  agent_ad_inspect: { en: 'Transcript & why it wins', ar: 'التفريغ وليه شغال' },
  agent_ad_details: { en: 'Breakdown', ar: 'التحليل' },
  agent_ad_reading: { en: 'Reading…', ar: 'بقرا…' },
  agent_ad_frames: { en: 'Show frames', ar: 'اعرض الفريمات' },
  agent_ad_frames_hide: { en: 'Hide frames', ar: 'اخفي الفريمات' },
  agent_ad_why: { en: 'Why it wins:', ar: 'ليه شغال:' },
  agent_ad_beats: { en: 'Beat sheet to remake it:', ar: 'خطوات إعادة تنفيذه:' },
  agent_ad_prompt: { en: 'Prompt for an AI video generator:', ar: 'برومبت لمولّد فيديو بالـ AI:' },
  agent_ad_nowhy: { en: 'Tap “Transcript & why it wins” to get the full breakdown.', ar: 'اضغط «التفريغ وليه شغال» عشان تاخد التحليل الكامل.' },
  agent_ad_frame: { en: 'On screen:', ar: 'على الشاشة:' },
  agent_ad_speech: { en: 'Said:', ar: 'اللي بيتقال:' },
  agent_ad_limit: { en: 'Daily frame-reading limit reached.', ar: 'خلصت حد قراءة الفريمات النهارده.' },
  agent_ad_unreadable: { en: 'Could not read this one (the platform blocked the media).', ar: 'ما قدرتش أقراه (المنصة حاجبة الميديا).' },
  agent_history: { en: 'History', ar: 'السجل' },
  agent_history_title: { en: 'Your chats with the agent', ar: 'محادثاتك مع الـ Agent' },
  agent_history_empty: { en: 'No saved chats yet — they appear here after your first answer.', ar: 'مفيش محادثات محفوظة لسه — هتظهر هنا بعد أول رد.' },
  agent_new_chat: { en: 'New chat', ar: 'محادثة جديدة' },
  agent_chat_delete: { en: 'Delete this chat', ar: 'امسح المحادثة' },
  agent_memory_title: { en: 'What I remember about you', ar: 'اللي فاكره عنك' },
  agent_memory_empty: { en: 'Nothing yet — tell me about your business and I will remember it.', ar: 'لسه مفيش — احكيلي عن شغلك وهفتكره.' },
  agent_memory_clear: { en: 'Forget everything', ar: 'انسى كل حاجة' },
  agent_done: { en: 'Done', ar: 'تمام' },
  agent_btn_report: { en: 'Full plan', ar: 'الخطة الكاملة' },
  agent_btn_copy: { en: 'Copy', ar: 'نسخ' },
  agent_btn_md: { en: 'Markdown', ar: 'Markdown' },
  agent_btn_word: { en: 'Word', ar: 'Word' },
  agent_btn_print: { en: 'Print / PDF', ar: 'طباعة / PDF' },
  agent_downloads_label: { en: 'Download the plan as', ar: 'نزّل الخطة بصيغة' },
  agent_tools_title: { en: 'Everything below was measured from the creatives in your workspace', ar: 'كل اللي تحت مقاس من الإعلانات الحقيقية في مساحتك' },
  agent_tool_hooks: { en: 'Winning hooks', ar: 'أقوى الهوكات' },
  agent_tool_competitors: { en: 'Competitors', ar: 'المنافسين' },
  agent_tool_patterns: { en: 'Market patterns', ar: 'أنماط السوق' },
  agent_tool_objections: { en: 'Objections + fixes', ar: 'الاعتراضات + الحلول' },
  agent_tool_plan: { en: '7-day plan', ar: 'خطة 7 أيام' },
  agent_competitors_none: { en: 'No competitors on file yet — gather creatives first and they will appear here.', ar: 'مافيش منافسين محفوظين بعد — اجمع إعلانات الأول وهيبانوا هنا.' },
  agent_data_note: { en: 'Scanned {n} creatives · {h} saved hooks · niche: {niche}', ar: 'تصفحنا {n} إعلان · {h} هوك محفوظ · المجال: {niche}' },
  agent_local_note: {
    en: 'Built by the on-device strategist engine from your real stored data (no AI keys configured).',
    ar: 'مبني بمحرك الاستراتيجية المحلي من داتا حقيقية محفوظة (مافيش مفاتيح AI متظبطة).',
  },
  agent_local_note_busy: {
    en: 'The AI engine could not be reached this time — this pass came from the local strategist engine over your real stored data. Try again shortly.',
    ar: 'محرك الـ AI مش متاح اللحظة دي — التقرير ده من محرك الاستراتيجية المحلي على داتاك الحقيقية. جرب تاني بعد شوية.',
  },
  agent_files_reading: { en: 'Reading…', ar: 'بقرأ…' },
  agent_files_images: {
    en: '{n} page(s) — scanned PDF, the AI will read the pages as images',
    ar: '{n} صفحة — PDF صور، الـ AI هقرا الصفحات كصور',
  },
  agent_data_note_nomatch: {
    en: 'Scanned {n} creatives — nothing stored matches niche “{niche}”, so I read the whole pool · {h} saved hooks',
    ar: 'تصفحنا {n} إعلان — مفيش مخزّن بنفس نيتش «{niche}» فقريت كل المخزون · {h} هوك محفوظ',
  },
  agent_ai_note: { en: 'Written with AI, but every number and hook comes from your real data.', ar: 'مكتوب بالـ AI — بس كل رقم وهوك جاي من داتا حقيقية.' },
  agent_error_title: { en: 'The agent could not finish', ar: 'الـ Agent مقدرش يكمل' },
  agent_files_badtype: { en: '{name}: not readable — try PDF, Word, Excel or text', ar: '{name}: ملف غير مقروء — جرب PDF أو Word أو Excel أو نص' },
  agent_files_empty: {
    en: '{name}: nothing readable inside — legacy .doc/.xls files must be re-saved as .docx/.xlsx first',
    ar: '{name}: مفيش حاجة مقروءة جواه — ملفات Word/Excel القديمة لازم تتحفظ تاني بصيغة .docx/.xlsx',
  },
  agent_files_max: { en: 'Maximum 5 files', ar: 'أقصى 5 ملفات' },
  agent_files_photo: { en: 'Image — the agent will look at it', ar: 'صورة — الـ Agent هيشوفها' },
  agent_img_default: { en: 'Look at my pictures and create ad ideas from them.', ar: 'بص على صوري واعملي أفكار إعلانات منها.' },

  // My Brand — uploads + kit
  brand_docs_label: { en: 'Brand documents', ar: 'مستندات البراند' },
  brand_docs_pick: { en: 'Add up to 3 files', ar: 'أضف لحد 3 ملفات' },
  brand_docs_hint: { en: 'PDF, Word, Excel or text — I read them and extract your brand (PDF/Word/Excel best-effort, text files are read fully).', ar: 'PDF أو Word أو Excel أو نص — بقراهم وبستخرج البراند (PDF/Word/Excel بست تقريبية، والنص بيتقرأ كامل).' },
  brand_docs_capped: { en: '3 files max — remove one first', ar: '3 ملفات كحد أقصى — شيل واحد الأول' },
  brand_docs_read: { en: 'Reading…', ar: 'بقرأ…' },
  brand_docs_chars: { en: '{n} chars extracted', ar: 'استخرجنا {n} حرف' },
  brand_docs_unsupported: { en: '{name}: this format cannot be read in the browser — use PDF, Word, Excel or plain text', ar: '{name}: الصيغة دي متقدرش تقرا في المتصفح — استخدم PDF أو Word أو Excel أو نص عادي' },
  brand_generate: { en: 'Build my brand kit', ar: 'ابني كِت البراند بتاعي' },
  brand_generating: { en: 'Building your brand kit…', ar: 'ببني كِت البراند…' },
  brand_kit_title: { en: 'Brand kit', ar: 'كِت البراند' },
  brand_kit_tagline: { en: 'Tagline', ar: 'التاجلاين' },
  brand_kit_voice: { en: 'Voice', ar: 'الصوت' },
  brand_kit_character: { en: 'Character', ar: 'الشخصية' },
  brand_kit_audience: { en: 'Audience', ar: 'الجمهور' },
  brand_kit_keywords: { en: 'Keywords', ar: 'الكلمات المفتاحية' },
  brand_kit_colors: { en: 'Colors', ar: 'الألوان' },
  brand_kit_by_ai: { en: 'Generated with AI', ar: 'مولّد بالـ AI' },
  brand_kit_by_heuristic: { en: 'Generated on-device from your files and profile', ar: 'مولّد محلياً من ملفاتك وبروفايلك' },

  // shared UI
  loading: { en: 'Loading…', ar: 'جاري التحميل…' },
  save_ok: { en: 'Saved.', ar: 'تم الحفظ.' },
  removed: { en: 'Removed from Saved.', ar: 'اتشال من المحفوظات.' },
  viewer_play_source: { en: 'Play this video on the platform', ar: 'شغّل الفيديو على المنصة' },
  card_play: { en: 'Play video', ar: 'شغّل الفيديو' },
  card_view: { en: 'View full ad', ar: 'شوف الإعلان كامل' },
  coming_soon: { en: 'Coming right up.', ar: 'على الطريق.' },
  lang_toggle: { en: 'عربي', ar: 'EN' },
  // spy: advertiser-first flow, viewer, organic
  close: { en: 'Close', ar: 'إغلاق' },
  download: { en: 'Download', ar: 'تحميل' },
  kind_paid: { en: 'Paid ad', ar: 'إعلان ممول' },
  kind_organic: { en: 'Organic post', ar: 'بوست أورجانيك' },
  running_days: { en: 'Active {n} days', ar: 'شغال من {n} يوم' },
  started_on: { en: 'Started', ar: 'بدأ في' },
  n_creatives: { en: '{n} creatives', ar: '{n} تصميم' },
  country: { en: 'Country', ar: 'الدولة' },
  country_all: { en: 'All countries', ar: 'كل الدول' },
  adv_pick_title: { en: 'Which advertiser do you mean?', ar: 'تقصد أنهي معلن؟' },
  adv_pick_hint: { en: 'Same as the Meta Ad Library: pick the page, and we pull that page’s ads only.', ar: 'زي مكتبة إعلانات ميتا بالظبط: اختار الصفحة ونجيبلك إعلاناتها هي بس.' },
  adv_keyword_instead: { en: 'Search ads mentioning “{q}” instead', ar: 'دوّر على الإعلانات اللي فيها «{q}» بدل كده' },
  adv_none: { en: 'No advertiser page matched — showing ads that mention the keyword.', ar: 'مفيش صفحة معلن مطابقة — بنعرض الإعلانات اللي فيها الكلمة.' },
  adv_likes: { en: '{n} likes', ar: '{n} لايك' },
  adv_ig: { en: 'IG @{h} · {n}', ar: 'انستجرام @{h} · {n}' },
  adv_change: { en: 'Change advertiser', ar: 'غيّر المعلن' },
  tab_paid: { en: 'Paid ads', ar: 'الإعلانات الممولة' },
  tab_organic: { en: 'Organic (Instagram)', ar: 'المحتوى الأورجانيك (انستجرام)' },
  organic_no_ig: { en: 'This page has no linked Instagram account to pull organic posts from.', ar: 'الصفحة دي مش مربوط بيها حساب انستجرام نجيب منه البوستات.' },
  analysis_timeout: { en: 'The analysis took too long — try again in a minute.', ar: 'التحليل خد وقت طويل — جرّب تاني كمان دقيقة.' },
  saved_text_only: { en: 'Saved before media was stored — text only.', ar: 'اتحفظ قبل ما نخزن الميديا — نص بس.' },
  view_ad: { en: 'View', ar: 'عرض' },
};

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: keyof typeof DICT, vars?: Record<string, string>) => string;
  rtl: boolean;
}

const Ctx = createContext<LangCtx | null>(null);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('adspyer_lang') as Lang) || 'ar');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('adspyer_lang', lang);
  }, [lang]);

  const value = useMemo<LangCtx>(
    () => ({
      lang,
      setLang: setLangState,
      rtl: lang === 'ar',
      t: (key, vars) => {
        const pair = DICT[key as string];
        let out = pair ? pair[lang] : String(key);
        if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, v);
        return out;
      },
    }),
    [lang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLang(): LangCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLang must be used within LangProvider');
  return c;
}
