import React, { useState, useEffect, ReactNode } from "react";

interface Props {
  children?: ReactNode;
}

export default function ErrorBoundary({ children }: Props) {
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const errorHandler = (event: ErrorEvent) => {
      setHasError(true);
      setErrorMessage(event.message || "เกิดข้อผิดพลาดในการโหลดระบบ");
    };
    window.addEventListener("error", errorHandler);
    return () => window.removeEventListener("error", errorHandler);
  }, []);

  if (hasError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white p-6 font-sans">
        <div className="max-w-md w-full bg-slate-950 border border-red-500/30 p-8 rounded-3xl shadow-2xl text-center space-y-4">
          <div className="w-16 h-16 bg-red-500/20 text-red-400 rounded-2xl flex items-center justify-center text-3xl mx-auto border border-red-500/30">
            ⚠️
          </div>
          <h2 className="text-xl font-black text-white">เกิดข้อผิดพลาดในการแสดงผล</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {errorMessage || "ระบบพบข้อผิดพลาดที่ไม่คาดคิดในการโหลดข้อมูล"}
          </p>
          <div className="pt-2 flex gap-3 justify-center">
            <button
              onClick={() => {
                try {
                  localStorage.removeItem("trct_admin_session");
                } catch (e) {}
                window.location.href = window.location.pathname;
              }}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
            >
              🔄 รีเซ็ตระบบและรีเฟรชหน้าเว็บ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
