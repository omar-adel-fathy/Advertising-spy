// Legal pages — privacy policy and terms of service (bilingual by UI language)
import React from 'react';
import { useLang } from '../i18n';
import { TopBar, Footer } from '../ui';

export default function Legal({ kind }: { kind: 'privacy' | 'terms' }) {
  const { lang } = useLang();
  const ar = lang === 'ar';
  return (
    <div>
      <TopBar />
      <article className="container" style={{ maxWidth: 780, padding: '30px 0 70px' }}>
        <h1 style={{ fontSize: 28, fontFamily: 'inherit' }}>{ar ? (kind === 'privacy' ? 'سياسة الخصوصية' : 'شروط الاستخدام') : (kind === 'privacy' ? 'Privacy Policy' : 'Terms of Service')}</h1>
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>
          {ar ? 'آخر تحديث: أكتوبر 2026 · AdSpyer — تطوير عمر عادل' : 'Last updated: October 2026 · AdSpyer — developed by Omar Adel'}
        </p>
        {kind === 'privacy' ? <Privacy ar={ar} /> : <Terms ar={ar} />}
      </article>
      <Footer />
    </div>
  );
}

function Privacy({ ar }: { ar: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 16, lineHeight: 1.95, color: 'var(--text-dim)', fontSize: 14.5 }}>
      {(
        ar
          ? [
              'نجمع عند التسجيل: البريد الإلكتروني (عبر جوجل أو التسجيل بالإيميل)، الاسم، وصورة الحساب إذا سجّلت بجوجل. لا شيء أكثر — لا نطلب أي صلاحيات النشر أو بيانات خاصة.',
              'لا نبيع بياناتك ولا نشاركها مع أي طرف ثالث لأغراض تسويقية. الجهات الفنّية المستخدمة هي مزود الاستضافة (Cloudflare) لتشغيل الخدمة، ومزودو البيانات (Apify) لجمع المحتوى العام، ومزود الذكاء الاصطناعي (NVIDIA NIM) لتحليل النصوص.',
              'النصوص التي تحللها تُرسل لخدمة الذكاء الاصطناعي لتوليد التحليل، وتُخزن النتائج المجهولة الهوية في ذاكرة تخزين مؤقت لمدة تصل إلى 7 أيام لتحسين الأداء وأقلل الاستهلاك.',
              'تحفظ حسابك: الـ id والإيميل والاسم وبيانات البراند والهوكات المحفوظة — يمكنك طلب حذف حسابك بالكامل بمراسلتنا من صفحة التواصل.',
              'نستخدم كوكي جلسة واحد أساسي للحفاظ على تسجيل دخولك (HttpOnly، آمن). لا إعلانات ولا تتبع خارجي ولا أكواد تحليل إضافية.',
              'الأرقام الظاهرة في AdSpyer مصدرها المنصات العامة وتنسب لمصادرها الأصلية (TikTok / Instagram / YouTube / Meta). أدوات الاتصال عبر الـ API تخضع لشروط كل منصة.',
            ]
          : [
              'On sign-up we collect: your email (via Google or email registration), name, and — if you use Google — your account picture. Nothing more. We never request publishing scopes or private data.',
              'We do not sell your data or share it with third parties for marketing. The technical providers powering the service are: hosting (Cloudflare), public-content harvesting (Apify), and text analysis (NVIDIA NIM).',
              'Scripts you analyze are sent to the AI service to generate the analysis; anonymized results are cached for up to 7 days to improve performance and minimize usage.',
              'Your account stores: id, email, name, brand profile, and saved hooks. You can request full deletion of your account at any time via the contact link in the footer.',
              'We use a single essential session cookie (HttpOnly, Secure) to keep you logged in. No ads, no external tracking, no analytics pixels.',
              'Metrics shown in AdSpyer come from public platform data and are attributed to their original source (TikTok / Instagram / YouTube / Meta). API access follows each platform\'s terms.',
            ]
      ).map((p, i) => <p key={i} style={{ margin: 0 }}>{p}</p>)}
    </div>
  );
}

function Terms({ ar }: { ar: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 16, lineHeight: 1.95, color: 'var(--text-dim)', fontSize: 14.5 }}>
      {(
        ar
          ? [
              'باستخدامك AdSpyer فأنت توافق على هذه الشروط. الخدمة موجهة لأبحاث التسويق والأفكار الإبداعية فقط.',
              'الاستخدام العادل: التسجيل المجاني يشمل حدودًا يومية لتحليلات الـ AI وعمليات الجمع لأسباب فنية ولتغطية مجانية متاحة للجميع. إذا تجاوزت الحد اليومي، سيعمل تطبيقك عاديًا في اليوم التالي.',
              'نتائج التحليل تقديرية بالذكاء الاصطناعي وليست ضمان نتائج. تحمّل المسؤولية قبل اتخاذ قرارات إعلانية بناءً عليها.',
              'محذّر: لا تستخدم AdSpyer لانتهاك حقوق الطبع أو لنسخ محتوى محمي كما هو. استخدم النتائج للتعلم وإعادة الصياغة الأصلية فقط.',
              'للدخول بجوجل تصرّح لك فقط بأخذ الإيميل والاسم — لا صلاحيات أخرى — والاستخدام يخضع لشروط جوجل.',
              'نحتفظ بحق تعطيل الحسابات التي تخرق شروط المنصات أو تحاول تجاوز الحدود بأساليب آلية أو كاشفة للهوية.',
              'AdSpyer من تطوير عمر عادل. يمكن تعديل هذه الشروط — عند التعديل سيرفع تاريخ آخر تحديث في أعلى الصفحة.',
            ]
          : [
              'By using AdSpyer you accept these terms. The service is for marketing research and creative work only.',
              'Fair use: the free tier includes daily limits for AI analyses and harvests — this keeps the service free for everyone by controlling provider costs. Once your daily cap is hit, access resets the next day.',
              'Analysis results are AI estimates, not guarantees of advertising performance. You are responsible for any decisions you make based on them.',
              'Do not use AdSpyer to infringe copyright or to copy protected content verbatim. Use outputs to learn and to create original adaptations.',
              'Google sign-in only grants us your email and name — no other scopes — and is subject to Google\'s own terms.',
              'We reserve the right to suspend accounts that violate platform terms or attempt to bypass limits through automation or identity evasion.',
              'AdSpyer is developed by Omar Adel. These terms may change — the updated date at the top of this page always reflects the latest version.',
            ]
      ).map((p, i) => <p key={i} style={{ margin: 0 }}>{p}</p>)}
    </div>
  );
}
