"use client";

/**
 * Last resort: this only runs when the root layout itself fails, so it cannot
 * rely on the app stylesheet. Everything is inline on purpose.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          background: "#F7F4ED",
          color: "#141418",
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', Tahoma, 'Noto Sans Arabic', sans-serif",
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
            تعذّر تحميل الاستوديو
          </p>
          <p style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.7, opacity: 0.7 }}>
            {error.message
              ? "حدث خطأ. حدّث الصفحة للمتابعة، وبياناتك محفوظة."
              : "حدث خطأ. حدّث الصفحة للمتابعة."}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 16,
              padding: "10px 18px",
              fontSize: 13,
              fontWeight: 700,
              border: "2px solid #141418",
              background: "#FFFFFF",
              cursor: "pointer",
            }}
          >
            أعد المحاولة
          </button>
        </div>
      </body>
    </html>
  );
}
