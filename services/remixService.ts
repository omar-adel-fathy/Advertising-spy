// Powered by OnSpace.AI
// Turns a winning item into a brand-personalized script (mock generator).
import { Brand, MediaItem, RemixResult } from '@/types';

export function remixForBrand(item: MediaItem, brand: Brand): RemixResult {
  const name = brand.name?.trim() || 'براندك';
  const niche = brand.niche?.trim() || 'مجالك';
  const tone = brand.tone?.trim() || 'ودود ومباشر';

  const hook = `${item.hook} — خصيصًا لعملاء ${name} في ${niche}`;

  const script = [
    `الهوك: ${hook}`,
    `المشكلة: افتح بمشكلة حقيقية يواجهها جمهور ${niche} كل يوم.`,
    `الحل: قدّم ${name} كالحل الأوضح، بنبرة ${tone}.`,
    `الدليل: اعرض نتيجة أو قبل/بعد يثبت الوعد.`,
    `الدعوة: اختم بدعوة واضحة (اطلب الآن / تابع / احفظ) باسم ${name}.`,
  ];

  return {
    hook,
    script,
    cta: `جرّب ${name} الآن وشوف الفرق بنفسك`,
    tips: [
      'اجعل أول 3 ثواني بصرية وصوتية قوية.',
      `استخدم ألوان ${name} (${brand.primaryColor}) في العناصر البصرية.`,
      'أضف نصًا على الشاشة يعزّز الهوك.',
      'حافظ على مقطع أقل من 30 ثانية لأعلى احتفاظ.',
    ],
  };
}
