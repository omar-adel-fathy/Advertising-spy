// Powered by OnSpace.AI
// تصدير تحليل المنافس كـ PDF بشعار AdSpyer ورسوم بيانية بسيطة.
// expo-print يبني PDF من HTML — نرسم الرسوم كأشرطة CSS خفيفة (بدون مكتبات إضافية).
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { AnalysisResult, MediaItem, UNAVAILABLE } from '@/types';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace('.0', '') + 'K';
  return String(n);
}

const NAVY = '#101C36';
const TEAL = '#19C3B1';
const GOLD = '#E6B54A';

function bar(label: string, value: number, color: string): string {
  return `
  <div class="barRow">
    <div class="barLabel">${esc(label)}</div>
    <div class="barTrack"><div class="barFill" style="width:${Math.max(2, value)}%;background:${color}"></div></div>
    <div class="barVal">${value}</div>
  </div>`;
}

function factsTable(a: AnalysisResult): string {
  const rows: [string, number | string, string][] = [
    ['مشاهدات', a.facts.views.value, a.facts.views.sourceLabel],
    ['إعجابات', a.facts.likes.value, a.facts.likes.sourceLabel],
    ['تعليقات', a.facts.comments.value, a.facts.comments.sourceLabel],
    ['مشاركات', a.facts.shares.value, a.facts.shares.sourceLabel],
    ['حفظ', a.facts.saves.value, a.facts.saves.sourceLabel],
    ['معدل التفاعل', a.facts.engagementRate.value, a.facts.engagementRate.sourceLabel],
  ];
  return rows
    .map(([k, v, src]) => {
      const unavailable = v === UNAVAILABLE;
      const shown = unavailable ? UNAVAILABLE : typeof v === 'number' ? `${fmt(v)}` : esc(String(v));
      return `<tr>
        <td class="k">${esc(k)}</td>
        <td class="v ${unavailable ? 'na' : ''}">${shown}${typeof v === 'number' && k === 'معدل التفاعل' ? '%' : ''}</td>
        <td class="src">${esc(src)}</td>
      </tr>`;
    })
    .join('');
}

function list(items: string[], color = NAVY): string {
  return items.map((t) => `<li style="color:${color}">${esc(t)}</li>`).join('');
}

export async function exportAnalysisPdf(item: MediaItem, a: AnalysisResult): Promise<void> {
  const date = new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { font-family: 'Noto Naskh Arabic', 'Amiri', sans-serif; color: ${NAVY}; margin: 0; padding: 28px; }
  .brand { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid ${TEAL}; padding-bottom: 14px; }
  .logo { display: flex; align-items: center; gap: 10px; }
  .logoMark { width: 40px; height: 40px; border-radius: 12px; background: ${TEAL}; color: #fff; font-weight: bold; font-size: 22px; display: flex; align-items: center; justify-content: center; }
  .logoName { font-size: 24px; font-weight: bold; color: ${NAVY}; }
  .slogan { color: ${GOLD}; font-size: 12px; margin-top: 2px; }
  .meta { text-align: left; font-size: 12px; color: #6B7A99; }
  h1 { font-size: 20px; margin: 18px 0 4px; }
  h2 { font-size: 15px; margin: 20px 0 8px; color: ${NAVY}; border-right: 4px solid ${TEAL}; padding-right: 8px; }
  .sub { color: #6B7A99; font-size: 13px; margin: 0 0 12px; }
  .scoreBox { display: flex; align-items: center; gap: 16px; background: #F4F6FB; border: 1px solid #D8E0EC; border-radius: 14px; padding: 14px; margin-top: 14px; }
  .scoreNum { font-size: 34px; font-weight: bold; color: ${TEAL}; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  td { padding: 7px 8px; border-bottom: 1px solid #E3E9F2; }
  td.k { font-weight: bold; width: 90px; }
  td.v { font-weight: bold; width: 80px; }
  td.v.na { color: #98A4BC; font-weight: normal; }
  td.src { color: #6B7A99; font-size: 11px; }
  ul { margin: 6px 0; padding-right: 20px; }
  li { font-size: 12.5px; margin-bottom: 5px; line-height: 1.7; }
  .barRow { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .barLabel { width: 80px; font-size: 12px; font-weight: bold; }
  .barTrack { flex: 1; height: 10px; background: #EEF2F9; border-radius: 5px; overflow: hidden; }
  .barFill { height: 100%; border-radius: 5px; }
  .barVal { width: 30px; font-size: 12px; font-weight: bold; text-align: left; }
  .compete { background: ${NAVY}; color: #E6ECF7; border-radius: 14px; padding: 16px; }
  .compete h2 { color: #fff; border-color: ${GOLD}; margin-top: 0; }
  .compete li { color: #E6ECF7; }
  .note { font-size: 11px; color: #98A4BC; margin-top: 18px; border-top: 1px solid #E3E9F2; padding-top: 10px; }
</style>
</head>
<body>
  <div class="brand">
    <div class="logo">
      <div class="logoMark">A</div>
      <div>
        <div class="logoName">AdSpyer</div>
        <div class="slogan">Turn Market Insights Into Impact</div>
      </div>
    </div>
    <div class="meta">تقرير تحليل محتوى<br/>${esc(date)}</div>
  </div>

  <h1>${esc(item.title)}</h1>
  <p class="sub">${esc(item.author)} · منصة: ${esc(item.source)} · مجال: ${esc(item.niche)}</p>

  <div class="scoreBox">
    <div class="scoreNum">${a.score}</div>
    <div>
      <div style="font-weight:bold">${esc(a.grade)}</div>
      <div class="sub" style="margin:4px 0 0">${esc(a.recommendation)}</div>
    </div>
  </div>

  <h2>السكور بالتفصيل</h2>
  ${a.breakdown.map((b) => bar(b.label, b.value, b.value >= 80 ? TEAL : b.value >= 60 ? GOLD : '#E5484D')).join('')}

  <h2>المؤشرات — بمصدر ودرجة ثقة (محرك الدقة)</h2>
  <table>
    ${factsTable(a)}
  </table>

  <h2>الهوك</h2>
  <ul>
    <li><b>النوع:</b> ${esc(a.hookType)}</li>
    <li><b>النص:</b> “${esc(a.hookText)}”</li>
    <li><b>كيف بدأ ليشد المشاهد:</b> ${esc(a.hookOpener)}</li>
  </ul>

  <h2>نقاط القوة</h2>
  <ul>${list(a.pros)}</ul>

  <h2>نقاط الضعف</h2>
  <ul>${list(a.cons)}</ul>

  <h2>اعتراضات لا يعالجها</h2>
  <ul>${list(a.objections)}</ul>

  <h2>ما يمكن تعلمه</h2>
  <ul>${list(a.whatToLearn)}</ul>

  <div class="compete">
    <h2>خطة المنافسة — كيف تنافسه وتكسب</h2>
    <ul>${list(a.howToCompete, '#E6ECF7')}</ul>
  </div>

  <div class="note">
    ملاحظة شفافية: "غير متاح" تعني عدم توفّر البيانات وليست صفرًا. النتائج تحليل استرشادي مبني على المؤشرات المعروضة وليست أسباب نجاح مؤكدة.
    <br/>© AdSpyer — تم إنشاؤه بواسطة تطبيق AdSpyer
  </div>
</body>
</html>`;

  const { uri } = await Print.printToFileAsync({ html, base64: false });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'مشاركة تقرير AdSpyer',
      UTI: 'com.adobe.pdf',
    });
  }
}
