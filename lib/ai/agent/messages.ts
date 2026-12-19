/**
 * User-safe agent messages. Raw provider, database and stack details stay on
 * the server; the API and UI only ever show these localized messages.
 */

const AGENT_ERROR_MESSAGES: Record<string, string> = {
  unauthenticated: "يجب تسجيل الدخول أولاً لاستخدام الوكيل الإبداعي.",
  bad_request: "تعذّر قبول الطلب. تأكد من صحة البيانات ثم حاول مجدداً.",
  not_found: "تعذّر العثور على المحادثة أو العالم أو البطاقة المطلوبة.",
  quota: "وصلت إلى الحد اليومي لرسائل الذكاء الاصطناعي.",
  no_provider: "خدمة الوكيل غير متاحة حالياً. حاول لاحقاً.",
  rate_limit: "الطلبات سريعة جداً الآن. انتظر لحظة ثم أعد المحاولة.",
  provider: "تعذّر الحصول على رد من المزوّد الآن. حاول مرة أخرى.",
  timeout: "استغرق الوكيل وقتاً أطول من المعتاد. حاول مرة أخرى.",
  server: "حدث خطأ في الخادم. حاول مرة أخرى بعد لحظات.",
  network: "تعذّر الاتصال بالوكيل. تحقق من الشبكة ثم حاول مجدداً.",
  http_error: "تعذّر تنفيذ الطلب. حاول مرة أخرى.",
  empty_stream: "لم يكتب الوكيل رداً ظاهراً بعد انتهاء التفكير. أعد المحاولة.",
  bad_response: "وصل رد غير مكتمل من الوكيل. حاول مرة أخرى.",
};

const FALLBACK_ERROR_MESSAGE = "حدث خطأ أثناء الاتصال بالوكيل. حاول مرة أخرى.";

export function agentErrorMessage(code: string): string {
  return AGENT_ERROR_MESSAGES[code] ?? FALLBACK_ERROR_MESSAGE;
}

export const AGENT_CARD_APPLY_ERROR_MESSAGE =
  "تعذّر تنفيذ هذه البطاقة. حاول مرة أخرى.";
