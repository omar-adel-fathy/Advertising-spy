// Powered by OnSpace.AI
// تحليل النصوص والسكربتات:
// - عند توفر GEMINI_API_KEY: تحليل حقيقي عبر Gemini (JSON منظّم) مع الحفاظ على قواعد الدقة.
// - عند غياب المفتاح: بديل هيورستك محلي مُعلن بوضوح (لا يُقدم نفسه كتحليل AI).
// - حكم AI دائمًا بمصدر ai_analysis وثقة منخفضة — إنه تقدير يحتاج تحقق بشري.

import { ScriptAnalysis, AnalysisStep, JudgmentSource } from '@/types';
import { extractJson, geminiGenerate } from './aiService';

const PROMPT = `أنت محلل محتوى تسويقي خبير. حلّل السكربت/النص التالي المخصص لفيديو قصير (تيك توك/ريلز/شورتس).
أعد الإجابة كـ JSON فقط بدون أي شرح إضافي، وبهذا الشكل بالضبط:
{
  "contentType": "نوع المحتوى بكلمة أو كلمتين بالعربية (تعليمي/بيعي/قصة/ترفيهي/مقارنة...)",
  "hookType": "نوع الهوك بالعربية (سؤال استفزازي/وعد بنتيجة/صدمة/تحذير/قصة...)",
  "hookText": "نص الهوك كما ورد في السكربت حرفيًا (الجملة الأولى إن كانت هوك)",
  "hookOpener": "كيف بدأ النص لجذب الانتباه في جملة واحدة",
  "score": رقم من 0 إلى 100 يمثل قوة النص التسويقية المتوقعة,
  "grade": "تقدير بالعربية (ممتاز/جيد/يحتاج تحسين) مع سبب قصير",
  "signals": ["3-4 إشارات محتملة تفسّر الأداء المتوقع — بصيغة تخمين (قد/ربما) وليست أسبابًا مؤكدة"],
  "structure": [{"step": "1", "label": "اسم المرحلة", "detail": "ماذا يحدث في هذه المرحلة من النص"}],
  "pros": ["3-4 نقاط قوة فعلية موجودة في النص"],
  "cons": ["2-4 نقاط ضعف فعلية في النص"],
  "objections": ["2-3 اعتراضات متوقعة من الجمهور لا يعالجها النص (سعر/وقت/ثقة...)"],
  "whatToLearn": ["3-4 دروس قابلة للتطبيق من هذا النص"],
  "howToCompete": ["3-4 خطوات عملية للتفوق على هذا المحتوى"],
  "recommendation": "توصية واحدة واضحة في جملة إلى جملتين"
}
قواعد إلزامية:
- كل ما تقدّمه هو تقدير تحليلي، لا تختلق أرقامًا أو إحصائيات غير موجودة في النص.
- إذا كان النص لا يحتوي هوكًا واضحًا، اجعل hookType = "غير واضح" و hookText فارغًا "".
- اكتب بالعربية الفصحى المبسطة نفسها المستخدمة في النص.
- لا تضف أي مفتاح غير المفاتيح المطلوبة أعلاه.

النص المطلوب تحليله:
"""`;

function step(n: number, label: string, detail: string): AnalysisStep {
  return { step: String(n), label, detail };
}

// --- البديل الهيورستك المحلي (مُعلن بوضوح كمصدر heuristic) ---
function heuristicAnalysis(text: string): ScriptAnalysis {
  const t = text.trim();
  const words = t.split(/\s+/).filter(Boolean);
  const sentences = t.split(/[.!؟?\n]+/).map((s) => s.trim()).filter(Boolean);
  const first = sentences[0] ?? '';
  const hasQuestion = /^[هل|ليه|لماذا|إزاي|ازاي|كيف|ماذا|ايه|إيه]/.test(first) || first.includes('؟');
  const hasNumber = /\d/.test(t);
  const hasCta = /(اشترك|تابع|احفظ|شارك|اطلب|جرّب|جرب|سجل|اضغط|حمّل|حمل)/.test(t);
  const hasStory = /(قصتي|تجربتي|بدأت|حاولت|كنت|مررت)/.test(t);

  let score = 50;
  if (hasQuestion) score += 10;
  if (hasNumber) score += 8;
  if (hasCta) score += 12;
  if (hasStory) score += 6;
  if (words.length < 40) score += 6;
  if (words.length > 350) score -= 8;
  score = Math.max(5, Math.min(95, score));

  const structure: AnalysisStep[] = [
    step(1, 'الافتتاحية', hasQuestion ? 'يفتح بسؤال يجذب الانتباه' : 'يفتح بجملة مباشرة بدون سؤال'),
    step(2, 'المتن', `يطرح الفكرة في ${sentences.length} جملة تقريبًا`),
    step(3, 'الخاتمة', hasCta ? 'ينتهي بدعوة لإجراء واضحة' : 'ينتهي بدون دعوة واضحة للإجراء'),
  ];

  return {
    score,
    grade: score >= 75 ? 'جيد - أساس قابل للتطوير' : score >= 55 ? 'متوسط - يحتاج تقوية' : 'ضعيف - يحتاج إعادة بناء',
    contentType: hasStory ? 'قصة / تجربة' : hasCta ? 'بيعي' : 'تعليمي / شرح',
    hookType: hasQuestion ? 'سؤال افتتاحي' : hasNumber ? 'رقم/إحصائية' : 'غير واضح',
    hookText: first.slice(0, 140),
    hookOpener: hasQuestion ? 'بدأ بسؤال مباشر' : 'بدأ بجملة تعريفية مباشرة',
    signals: [
      hasQuestion ? 'السؤال الافتتاحي قد يوقف التمرير' : 'غياب السؤال قد يقلل التوقف عند الفيديو',
      hasNumber ? 'وجود أرقام قد يرفع المصداقية' : 'غياب الأرقام قد يضعف الإقناع',
      hasCta ? 'وجود دعوة لإجراء قد يرفع التفاعل' : 'غياب الدعوة قد يخفض التحويل',
    ],
    structure,
    pros: [
      ...(hasQuestion ? ['افتتاحية بسؤال تشد الانتباه'] : []),
      ...(hasCta ? ['دعوة واضحة للإجراء'] : []),
      ...(hasStory ? ['أسلوب سردي يبني ارتباطًا'] : []),
      'لغة مباشرة سهلة الفهم',
    ].slice(0, 4),
    cons: [
      ...(hasCta ? [] : ['لا توجد دعوة واضحة للإجراء في النهاية']),
      ...(hasNumber ? [] : ['لا يستخدم أرقامًا أو إثباتًا ملموسًا']),
      ...(words.length > 350 ? ['النص طويل قد يفقد الانتباه'] : []),
      'يحتاج هوكًا أقوى في أول 3 ثواني',
    ].slice(0, 4),
    objections: [
      'الثقة: لا يقدم دليلًا كافيًا على الوعد',
      'النتيجة: لا يحدد متى تظهر النتيجة',
    ],
    whatToLearn: [
      'ابدأ بسؤال أو وعد واضح في أول جملة',
      ...(hasNumber ? [] : ['استخدم رقمًا محددًا لزيادة المصداقية']),
      ...(hasCta ? [] : ['أضف دعوة واحدة واضحة للإجراء']),
      'اجعل النص أقصر وأكثر تركيزًا على فكرة واحدة',
    ].slice(0, 4),
    howToCompete: [
      'أعد صياغة الهوك ليخاطب ألمًا محددًا للجمهور',
      'أضف إثباتًا (رقم، شهادة، قبل/بعد)',
      'عالج اعتراض السعر أو الوقت صراحة',
      'اختم بدعوة واحدة واضحة بدون تشتيت',
    ],
    recommendation:
      score >= 70
        ? 'النص جيد؛ قوّ الهوك ومعالجة الاعتراضات ليصبح جاهزًا للنشر.'
        : 'أعد بناء الافتتاحية وأضف إثباتًا ودعوة واضحة قبل النشر.',
    judgedBy: 'heuristic',
    sourceNote: 'تحليل محلي بقواعد بسيطة (بدون AI) — أدق بكثير من تحليل AI ولا يُغني عن المراجعة البشرية',
  };
}

interface GeminiShape {
  contentType?: unknown;
  hookType?: unknown;
  hookText?: unknown;
  hookOpener?: unknown;
  score?: unknown;
  grade?: unknown;
  signals?: unknown;
  structure?: unknown;
  pros?: unknown;
  cons?: unknown;
  objections?: unknown;
  whatToLearn?: unknown;
  howToCompete?: unknown;
  recommendation?: unknown;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}
function strArr(v: unknown, fallback: string[]): string[] {
  if (!Array.isArray(v)) return fallback;
  const out = v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim());
  return out.length ? out.slice(0, 6) : fallback;
}

/** يحلل نص/سكربت: Gemini إن توفر المفتاح، وإلا بديل محلي مُعلن. */
export async function analyzeScript(text: string): Promise<ScriptAnalysis> {
  const clean = text.trim();
  if (!clean) {
    return { ...heuristicAnalysis(''), sourceNote: 'لا يوجد نص لتحليله' };
  }

  const raw = await geminiGenerate(PROMPT + clean + '\n"""');
  if (!raw) return heuristicAnalysis(clean);

  const parsed = extractJson<GeminiShape>(raw);
  if (!parsed) return heuristicAnalysis(clean);

  const scoreNum = typeof parsed.score === 'number' ? parsed.score : NaN;
  const score = Number.isFinite(scoreNum) ? Math.max(1, Math.min(100, Math.round(scoreNum))) : heuristicAnalysis(clean).score;

  const structure: AnalysisStep[] = Array.isArray(parsed.structure)
    ? parsed.structure
        .filter((s): s is { step: unknown; label: unknown; detail: unknown } => !!s && typeof s === 'object')
        .map((s, i) => step(i + 1, str(s.label, `المرحلة ${i + 1}`), str(s.detail, '')))
        .filter((s) => s.detail)
        .slice(0, 8)
    : [];

  return {
    score,
    grade: str(parsed.grade, 'تحليل AI — تقدير بحاجة لتحقق'),
    contentType: str(parsed.contentType, 'غير محدد'),
    hookType: str(parsed.hookType, 'غير واضح'),
    hookText: str(parsed.hookText, ''),
    hookOpener: str(parsed.hookOpener, ''),
    signals: strArr(parsed.signals, ['لا توجد إشارات واضحة']),
    structure: structure.length
      ? structure
      : [step(1, 'الافتتاحية', 'فقرة البداية'), step(2, 'المتن', 'العرض الأساسي'), step(3, 'الخاتمة', 'النهاية والدعوة')],
    pros: strArr(parsed.pros, []),
    cons: strArr(parsed.cons, []),
    objections: strArr(parsed.objections, []),
    whatToLearn: strArr(parsed.whatToLearn, []),
    howToCompete: strArr(parsed.howToCompete, []),
    recommendation: str(parsed.recommendation, 'راجع التحليل وطبّق ما يناسب براندك.'),
    judgedBy: 'gemini_ai' as JudgmentSource,
    sourceNote: 'تحليل بالذكاء الاصطناعي (Gemini) — تقدير بحاجة لتحقق بشري، وليس بديلًا عن اختبار المحتوى فعليًا',
  };
}
