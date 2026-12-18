import { Ban, ReceiptText } from 'lucide-react'

export function BillingUnavailablePage() {
  return (
    <main dir="rtl" lang="ar-EG" className="min-h-screen bg-slate-50 px-4 py-10 font-sans text-ink">
      <section className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 rounded-card border border-line bg-white p-8 text-center shadow-raised">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700" aria-hidden="true">
          <ReceiptText className="h-7 w-7" />
        </span>
        <div>
          <h1 className="text-xl font-bold leading-8 text-ink">الفوترة غير متاحة في هذه البيئة</h1>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            لم تتم إضافة مزوّد دفع أو بوابة تحصيل بعد. لذلك لا يمكن إنشاء فاتورة أو تسجيل دفعة أو تحصيل اشتراك من هذه الشاشة.
          </p>
        </div>
        <div className="flex w-full items-start gap-3 rounded-control border border-amber-200 bg-amber-50 p-4 text-right">
          <Ban className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="text-sm leading-7 text-amber-950">
            بيانات الاشتراك ومعلومات الفواتير الأساسية ما زالت متاحة لمسؤول المنصة. تفعيل التحصيل يحتاج قراراً مستقلاً واختيار مزوّد دفع قبل ربط أي عملية مالية.
          </p>
        </div>
      </section>
    </main>
  )
}
