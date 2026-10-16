// Powered by OnSpace.AI
// تصدير التحليل كنص قابل للنسخ (نقاط القوة/الضعف + خطة المنافسة)
// محرك الدقة: لا يُضاف أي رقم غير موجود في التحليل — و"غير متاح" تُنقل كما هي.
import * as Clipboard from 'expo-clipboard';
import { AnalysisResult, MediaItem, ScriptAnalysis, UNAVAILABLE } from '@/types';

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + 'K';
  return String(n);
}

export function buildAnalysisText(item: MediaItem, a: AnalysisResult): string {
  const facts = a.facts;
  const v = (f: { value: number | string }) => (f.value === UNAVAILABLE ? UNAVAILABLE : fmt(f.value as number));

  return [
    '🎯 تحليل AdSpyer',
    `العنوان: ${item.title}`,
    `الحساب: ${item.author} · المنصة: ${item.source}`,
    `السكور: ${a.score}/100 (${a.grade})`,
    '',
    '📊 المؤشرات (بمصدر ودرجة ثقة):',
    `- مشاهدات: ${v(facts.views)} — ${facts.views.sourceLabel}`,
    `- إعجابات: ${v(facts.likes)} — ${facts.likes.sourceLabel}`,
    `- تعليقات: ${v(facts.comments)} — ${facts.comments.sourceLabel}`,
    `- مشاركات: ${v(facts.shares)} — ${facts.shares.sourceLabel}`,
    `- حفظ: ${v(facts.saves)} — ${facts.saves.sourceLabel}`,
    `- معدل التفاعل: ${v(facts.engagementRate)}% — ${facts.engagementRate.sourceLabel}`,
    '',
    '🪝 الهوك:',
    `النوع: ${a.hookType}`,
    `النص: “${a.hookText}”`,
    `كيف بدأ: ${a.hookOpener}`,
    '',
    '✅ نقاط القوة:',
    ...a.pros.map((p) => `- ${p}`),
    '',
    '⚠️ نقاط الضعف:',
    ...a.cons.map((c) => `- ${c}`),
    '',
    '🚧 اعتراضات لا يعالجها:',
    ...a.objections.map((o) => `- ${o}`),
    '',
    '💡 ما يمكن تعلمه:',
    ...a.whatToLearn.map((w) => `- ${w}`),
    '',
    '🏆 خطة المنافسة (كيف تنافسه وتكسب):',
    ...a.howToCompete.map((h, i) => `${i + 1}. ${h}`),
    '',
    '— ملاحظة شفافية: النتائج تحليل استرشادي مبني على المؤشرات المعروضة، وليست أسباب نجاح مؤكدة.',
    'AdSpyer — Turn Market Insights Into Impact',
  ].join('\n');
}

export async function exportAnalysisText(item: MediaItem, analysis: AnalysisResult): Promise<void> {
  await Clipboard.setStringAsync(buildAnalysisText(item, analysis));
}

/** نص تحليل السكربت — يُصرّح بمصدر التحكم (AI أم محلي) */
export function buildScriptAnalysisText(text: string, a: ScriptAnalysis): string {
  const source = a.judgedBy === 'gemini_ai' ? 'تحليل AI (Gemini) — تقدير بحاجة لتحقق' : 'تحليل محلي مبسّط (بدون AI)';
  return [
    '📝 تحليل سكربت — AdSpyer',
    `مصدر التحليل: ${source}`,
    `السكور: ${a.score}/100 (${a.grade})`,
    `نوع المحتوى: ${a.contentType} · نوع الهوك: ${a.hookType}`,
    a.hookText ? `الهوك: “${a.hookText}”` : '',
    a.hookOpener ? `كيف بدأ: ${a.hookOpener}` : '',
    '',
    '🏗️ البنية:',
    ...a.structure.map((s) => `${s.step}. ${s.label}: ${s.detail}`),
    '',
    ...(a.signals.length ? ['📡 إشارات محتملة (ليست أسبابًا مؤكدة):', ...a.signals.map((s) => `- ${s}`), ''] : []),
    ...(a.pros.length ? ['✅ نقاط القوة:', ...a.pros.map((p) => `- ${p}`), ''] : []),
    ...(a.cons.length ? ['⚠️ نقاط الضعف:', ...a.cons.map((c) => `- ${c}`), ''] : []),
    ...(a.objections.length ? ['🚧 اعتراضات لا يعالجها:', ...a.objections.map((o) => `- ${o}`), ''] : []),
    ...(a.whatToLearn.length ? ['💡 ما يمكن تعلمه:', ...a.whatToLearn.map((w) => `- ${w}`), ''] : []),
    ...(a.howToCompete.length ? ['🏆 كيف تتقدم على هذا المحتوى:', ...a.howToCompete.map((h, i) => `${i + 1}. ${h}`), ''] : []),
    `التوصية: ${a.recommendation}`,
    '',
    '— النص الأصلي:',
    text.trim(),
    '',
    `— ${a.sourceNote}`,
    'AdSpyer — Turn Market Insights Into Impact',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

export async function copyScriptAnalysisText(text: string, a: ScriptAnalysis): Promise<void> {
  await Clipboard.setStringAsync(buildScriptAnalysisText(text, a));
}
