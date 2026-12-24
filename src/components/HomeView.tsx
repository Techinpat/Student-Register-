import React, { useEffect, useState } from "react";
import { 
  BookOpen, Calendar, Mail, MapPin, Phone, ShieldAlert, Award, FileText, 
  CheckCircle2, Users, Flame, Landmark, Search, Share2, Database, Printer, 
  HelpCircle, ExternalLink, Lock, AlertCircle, ArrowRight, QrCode, Copy, Check, X, ShieldCheck
} from "lucide-react";
import { Department } from "../types";
import { fetchRegistrationByIdFromFirestore, saveRegistrationToFirestore } from "../lib/firebase";

interface HomeViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  departments: Department[];
}

export default function HomeView({ onNavigate, departments }: HomeViewProps) {
  const [applicantCount, setApplicantCount] = useState<number | null>(null);

  // States for application lookup
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<any | null>(() => {
    try {
      const saved = localStorage.getItem("trct_applicant_session");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [searchError, setSearchError] = useState<string | null>(null);

  // States for Quick Self-Restore Modal (if applicant submitted previously but record was overwritten)
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreForm, setRestoreForm] = useState({
    idCard: "",
    title: "นาย",
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    level: "ปวช.",
    department: "ช่างกลโรงงาน",
    round: "รอบทั่วไป โรงเรียนเครือข่าย",
    prevSchool: "โรงเรียนมัธยมตากสินระยอง",
    gpa: "3.00",
  });

  const handleOpenRestoreModal = () => {
    const cleanQ = searchQuery.trim().replace(/[-\s]/g, "");
    setRestoreForm((prev) => ({
      ...prev,
      idCard: /^\d{13}$/.test(cleanQ) ? cleanQ : prev.idCard,
    }));
    setRestoreError(null);
    setShowRestoreModal(true);
  };

  const handleQuickRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = restoreForm.idCard.replace(/[-\s]/g, "");
    if (cleanId.length !== 13 || isNaN(Number(cleanId))) {
      setRestoreError("กรุณากรอกเลขประจำตัวประชาชนให้ครบ 13 หลัก");
      return;
    }
    if (!restoreForm.firstName.trim() || !restoreForm.lastName.trim()) {
      setRestoreError("กรุณากรอกชื่อและนามสกุลจริงของผู้สมัคร");
      return;
    }
    if (!restoreForm.phone.trim() || restoreForm.phone.trim().length < 9) {
      setRestoreError("กรุณากรอกเบอร์โทรศัพท์สำหรับติดต่อกลับ");
      return;
    }

    setRestoring(true);
    setRestoreError(null);
    try {
      const res = await fetch("/api/registrations/quick-restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...restoreForm,
          idCard: cleanId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "ไม่สามารถกู้คืนข้อมูลใบสมัครได้");
      }

      if (data.registration) {
        try {
          await saveRegistrationToFirestore(data.registration);
        } catch (err) {
          console.error(err);
        }
        setSearchResult(data.registration);
        setSearchError(null);
        setSearchQuery(data.registration.idCard || data.registration.appId);
        try {
          localStorage.setItem("trct_applicant_session", JSON.stringify(data.registration));
          window.dispatchEvent(new Event("trct_applicant_session_changed"));
        } catch {}
      }
      setShowRestoreModal(false);
    } catch (err: any) {
      setRestoreError(err.message || "เกิดข้อผิดพลาดในการกู้คืนข้อมูล");
    } finally {
      setRestoring(false);
    }
  };

  // Sync applicant session if changed elsewhere
  useEffect(() => {
    const handleApplicantSync = () => {
      try {
        const saved = localStorage.getItem("trct_applicant_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          setSearchResult(parsed);
          if (!searchQuery && (parsed.appId || parsed.idCard)) {
            setSearchQuery(parsed.appId || parsed.idCard);
          }
        }
      } catch (e) {
        console.error(e);
      }
    };
    window.addEventListener("trct_applicant_session_changed", handleApplicantSync);
    window.addEventListener("storage", handleApplicantSync);
    return () => {
      window.removeEventListener("trct_applicant_session_changed", handleApplicantSync);
      window.removeEventListener("storage", handleApplicantSync);
    };
  }, [searchQuery]);

  const handleClearApplicantSession = () => {
    try {
      localStorage.removeItem("trct_applicant_session");
      window.dispatchEvent(new Event("trct_applicant_session_changed"));
    } catch (e) {
      console.error(e);
    }
    setSearchResult(null);
    setSearchQuery("");
    setSearchError(null);
  };

  // States for Share / QR Code Modal
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedModalLink, setCopiedModalLink] = useState(false);
  const [admissionConfig, setAdmissionConfig] = useState<any>(null);

  useEffect(() => {
    fetch("/api/dashboard?year=2570")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error();
      })
      .then((data) => setApplicantCount(data.total))
      .catch(() => setApplicantCount(5)); // fallback to mock count

    fetch("/api/settings/admission")
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (data && data.admissionConfig) {
          setAdmissionConfig(data.admissionConfig);
        }
      })
      .catch(() => {});
  }, []);

  // Helper to ensure public share link (converts dev link to public shared pre-link)
  const getPublicShareUrl = () => {
    if (typeof window === "undefined") return "https://admission.trct.ac.th";
    const currentOrigin = window.location.origin;
    if (currentOrigin.includes("ais-dev-")) {
      return currentOrigin.replace("ais-dev-", "ais-pre-");
    }
    return currentOrigin;
  };

  const publicUrl = getPublicShareUrl();
  const pvchDepts = departments.filter((d) => d.level === "ปวช." && d.active);
  const pvsDepts = departments.filter((d) => d.level === "ปวส." && d.active);

  const handleDeptClick = (d: Department) => {
    onNavigate("register", {
      year: "2570",
      level: d.level,
      dept: d.name,
      deptCode: d.code,
    });
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    setSearchError(null);
    setSearchResult(null);

    const queryTerm = searchQuery.trim();

    try {
      const res = await fetch("/api/registrations/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idCard: queryTerm,
          appId: queryTerm,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setSearchResult(data);
        try {
          localStorage.setItem("trct_applicant_session", JSON.stringify(data));
          window.dispatchEvent(new Event("trct_applicant_session_changed"));
        } catch (e) {
          console.error(e);
        }
        return;
      }

      // If server lookup returns 404 or fails, try Google Cloud Firestore direct lookup
      const firestoreReg = await fetchRegistrationByIdFromFirestore(queryTerm);
      if (firestoreReg) {
        setSearchResult(firestoreReg);
        try {
          localStorage.setItem("trct_applicant_session", JSON.stringify(firestoreReg));
          window.dispatchEvent(new Event("trct_applicant_session_changed"));
        } catch (e) {
          console.error(e);
        }
        return;
      }

      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "ไม่พบข้อมูลใบสมัครตามที่ระบุ");
    } catch (err: any) {
      // Final attempt: check Firestore
      try {
        const firestoreReg = await fetchRegistrationByIdFromFirestore(queryTerm);
        if (firestoreReg) {
          setSearchResult(firestoreReg);
          try {
            localStorage.setItem("trct_applicant_session", JSON.stringify(firestoreReg));
            window.dispatchEvent(new Event("trct_applicant_session_changed"));
          } catch (e) {
            console.error(e);
          }
          return;
        }
      } catch {
        // ignore
      }
      setSearchError(err.message || "ไม่พบข้อมูลการสมัครเรียนตามที่ระบุ กรุณาตรวจสอบเลขประจำตัวประชาชนหรือเลขที่ใบสมัครอีกครั้ง");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div id="home_view" className="space-y-0">
      {/* 🚀 FIRST-SCREEN DUAL PORTAL ENTRY GATEWAY */}
      <div className="bg-slate-950 py-8 px-4 sm:px-8 border-b-2 border-amber-500/40 relative overflow-hidden shadow-2xl">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="text-center space-y-1.5">
            <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-black uppercase tracking-widest px-3.5 py-1 rounded-full inline-block">
              ศูนย์รวมบริการรับสมัครออนไลน์ วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white">
              กรุณาเลือกบริการที่ท่านต้องการเข้าใช้งาน
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 font-medium">
              คลิกเพื่อเข้าสู่ระบบรับสมัครนักเรียน หรือระบบรับสมัครงานครูและบุคลากร ได้ทันที
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
            {/* Card 1: Student Admission */}
            <div className="bg-gradient-to-br from-red-950/80 via-slate-900 to-slate-900 border-2 border-red-500/40 hover:border-red-500 rounded-3xl p-6 shadow-xl transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center font-bold text-2xl shadow-lg shadow-red-600/30">
                    🎓
                  </div>
                  <span className="text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-full flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span> เปิดรับสมัครรอบทั่วไป
                  </span>
                </div>
                <div>
                  <h4 className="text-xl font-black text-white">
                    1. ระบบรับสมัครนักเรียน-นักศึกษา (ปวช. / ปวส.)
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    สำหรับนักเรียน ม.3, ม.6, ปวช. และบุคคลทั่วไปที่ต้องการเข้าศึกษาต่อระดับประกาศนียบัตรวิชาชีพ (ปวช.) และประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.) ทุกแผนกวิชา ประจำปีการศึกษา 2570
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <button
                  onClick={() => onNavigate("register", { year: "2570", round: "รอบทั่วไป" })}
                  className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white font-black text-sm rounded-xl shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  📝 คลิกที่นี่ เพื่อกรอกใบสมัครนักเรียนออนไลน์
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowQrModal(true)}
                    className="w-1/2 py-2 bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1 border border-white/10 transition cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" /> แชร์ลิงก์/QR Code
                  </button>
                  <button
                    onClick={() => onNavigate("print", { appId: "blank" })}
                    className="w-1/2 py-2 bg-white/10 hover:bg-white/20 text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1 border border-white/10 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสมัครเปล่า
                  </button>
                </div>
              </div>
            </div>

            {/* Card 2: Teacher & Staff Recruitment (Temporarily Closed) */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/40 border-2 border-amber-500/30 rounded-3xl p-6 shadow-xl transition-all duration-200 flex flex-col justify-between space-y-4 relative overflow-hidden">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-bold text-2xl shadow-sm">
                    💼
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2.5 py-1 rounded-full flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                      🔒 ปิดรับสมัครชั่วคราว
                    </span>
                  </div>
                </div>
                <div>
                  <h4 className="text-xl font-black text-white flex items-center gap-2">
                    <span>2. ระบบรับสมัครครูและบุคลากร (HR)</span>
                  </h4>
                  <div className="bg-amber-950/40 border border-amber-500/20 rounded-xl p-3 mt-2 text-xs text-amber-200 leading-relaxed space-y-1">
                    <p className="font-extrabold text-amber-300 flex items-center gap-1">
                      <span>📢 ประกาศ: ปิดรับสมัครชั่วคราว จนกว่าจะแจ้งเปิดรับสมัครรอบใหม่</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      ระบบรับสมัครครูผู้สอนและเจ้าหน้าที่ (จ้างเหมาบริการ ตามระเบียบพัสดุฯ) อยู่ระหว่างปิดรับสมัครชั่วคราว ทั้งนี้ผู้สมัครเดิมสามารถตรวจผล/พิมพ์ใบสมัครได้ตามปกติ
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <button
                  onClick={() => onNavigate("teacher")}
                  className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs sm:text-sm rounded-xl border border-amber-500/30 flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <span>📋 ดูรายละเอียดประกาศ & สถานะปิดรับสมัคร</span>
                </button>
                <button
                  onClick={() => onNavigate("teacher", { tab: "check" })}
                  className="w-full py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 border border-white/10 transition cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-amber-300" /> 🔍 ตรวจสอบผลการสมัครงานเดิม / พิมพ์ใบสมัคร
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hero Banner */}
      <div className="relative overflow-hidden bg-radial from-blue-900 via-blue-950 to-slate-950 text-white py-20 px-6 sm:px-12 text-center shadow-xl border-b border-yellow-500/20">
        <style>{`
          @keyframes textBlink {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.45; transform: scale(1.03); }
          }
          .animate-custom-blink {
            animation: textBlink 1.4s infinite ease-in-out;
          }
        `}</style>
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#00000010_1px,transparent_1px),linear-gradient(to_bottom,#00000010_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-20"></div>
        <div className="relative max-w-4xl mx-auto space-y-6">
          {/* Active Round Status Announcement Banner */}
          <div className="inline-flex flex-col sm:flex-row items-center gap-2 sm:gap-3 bg-slate-900/90 border border-emerald-500/50 rounded-2xl px-5 py-2.5 shadow-xl backdrop-blur-md">
            <span className="flex items-center gap-2 text-xs sm:text-sm font-black text-emerald-400">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              🟢 กำลังเปิดรับสมัคร: รอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70)
            </span>
            <span className="hidden sm:inline text-slate-500 font-bold">|</span>
            <span className="text-[11px] sm:text-xs font-bold text-slate-400 flex items-center gap-1.5">
              <span className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded-md border border-slate-700">🔒 รอบโควตา: ปิดรับสมัครชั่วคราว</span>
            </span>
          </div>

          <div className="inline-flex items-center justify-center w-full py-1 animate-custom-blink">
            <h1 className="font-black text-amber-400 tracking-wider flex items-center justify-center gap-3 drop-shadow-[0_4px_12px_rgba(245,158,11,0.5)] select-none text-2xl sm:text-3xl md:text-4xl" style={{ fontSize: "32pt", lineHeight: "1.2" }}>
              <Award className="w-10 h-10 text-amber-400 shrink-0" />
              <span>เปิดรับสมัครเรียน ปีการศึกษา 2570</span>
            </h1>
          </div>
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-100 bg-clip-text text-transparent">
            เกิดระยอง เรียนระยอง ทำงานระยอง
          </h2>
          <p className="text-lg sm:text-xl text-slate-300 font-medium max-w-3xl mx-auto leading-relaxed">
            สร้างอนาคตวิชาชีพที่มั่นคง มุ่งมั่นสู่ความเป็นเลิศด้านเทคโนโลยีและนวัตกรรม
            <br />
            ที่วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง
          </p>
          <div className="flex flex-wrap justify-center gap-4 pt-4">
            <button
              id="btn_hero_register"
              onClick={() => onNavigate("register", { year: "2570", round: "รอบทั่วไป" })}
              className="px-8 py-4 bg-red-600 hover:bg-red-700 text-white font-bold text-lg rounded-xl shadow-lg shadow-red-600/30 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer flex items-center justify-center gap-2"
            >
              📝 สมัครเรียนออนไลน์รอบทั่วไป
            </button>
            <button
              id="btn_hero_qr_share"
              onClick={() => setShowQrModal(true)}
              className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-lg rounded-xl shadow-lg shadow-blue-600/25 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer flex items-center justify-center gap-2"
            >
              <QrCode className="w-5 h-5 text-amber-300" /> 📱 QR Code & แชร์ลิงก์สมัคร
            </button>
            <button
              id="btn_hero_print_blank"
              onClick={() => onNavigate("print", { appId: "blank" })}
              className="px-8 py-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-lg rounded-xl shadow-lg shadow-amber-500/20 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer flex items-center justify-center gap-2"
            >
              <Printer className="w-5 h-5" /> 🖨️ พิมพ์แบบฟอร์มใบสมัครเปล่า
            </button>
            <button
              id="btn_hero_teacher"
              onClick={() => onNavigate("teacher")}
              className={`px-8 py-4 ${admissionConfig?.teacherRecruitment?.isOpen ? "bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 border border-amber-300" : "bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-400/40"} font-black text-lg rounded-xl shadow-lg transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer flex items-center justify-center gap-2`}
            >
              💼 รับสมัครครู/บุคลากร {admissionConfig?.teacherRecruitment?.isOpen ? "" : "(🔒 ปิดรับสมัครชั่วคราว)"}
            </button>
            <button
              id="btn_hero_admin"
              onClick={() => onNavigate("admin")}
              className="px-8 py-4 bg-slate-800/80 hover:bg-slate-800 text-white font-bold text-lg rounded-xl border border-slate-700 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
            >
              🔐 ระบบแอดมิน
            </button>
          </div>
        </div>
      </div>

      {/* Stats Board */}
      <div className="max-w-7xl mx-auto px-4 -mt-10 relative z-10">
        <div className="bg-white rounded-2xl shadow-xl border border-slate-100 grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-slate-100 overflow-hidden">
          <div className="p-6 text-center">
            <div className="text-3xl sm:text-4xl font-extrabold text-blue-900 tracking-tight" id="stat_applicants">
              {applicantCount !== null ? applicantCount.toLocaleString() : "..."}
            </div>
            <div className="text-xs sm:text-sm text-slate-500 font-medium mt-1">ผู้สมัครสะสมทั้งหมด</div>
          </div>
          <div className="p-6 text-center">
            <div className="text-3xl sm:text-4xl font-extrabold text-red-600 tracking-tight">{pvchDepts.length}</div>
            <div className="text-xs sm:text-sm text-slate-500 font-medium mt-1">สาขาวิชา ปวช.</div>
          </div>
          <div className="p-6 text-center">
            <div className="text-3xl sm:text-4xl font-extrabold text-blue-600 tracking-tight">{pvsDepts.length}</div>
            <div className="text-xs sm:text-sm text-slate-500 font-medium mt-1">สาขาวิชา ปวส.</div>
          </div>
          <div className="p-6 text-center bg-emerald-50/40">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tracking-tight">รอบทั่วไป</div>
            <div className="text-xs sm:text-sm text-emerald-700 font-bold mt-1">🟢 2 พ.ย. 69 – 28 ก.พ. 70</div>
            <div className="text-[10px] text-slate-400 font-medium mt-0.5">รอบโควตา: ปิดรับสมัครชั่วคราว</div>
          </div>
        </div>
      </div>

      {/* --- NEW USER-FRIENDLY HELP & LOOKUP SECTION --- */}
      <div className="max-w-2xl mx-auto px-4 pt-12">
        
        {/* Real-time Application Status Checker */}
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-100 shadow-lg flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-red-100 text-red-600 rounded-xl">
                <Search className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-lg font-extrabold text-slate-900">ตรวจสอบสถานะ / พิมพ์ใบสมัคร</h4>
                <p className="text-xs text-slate-500">กรอกเลขบัตรประชาชน หรือเลขใบสมัครเพื่อดูผล</p>
              </div>
            </div>

            <form onSubmit={handleLookup} className="space-y-3">
              <div className="relative">
                <input
                  type="text"
                  placeholder="ระบุเลขบัตรประชาชน 13 หลัก, เลขใบสมัคร หรือชื่อ-นามสกุล"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 focus:bg-white focus:border-red-600 focus:outline-none rounded-xl text-sm font-semibold transition"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !searchQuery.trim()}
                className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-bold rounded-xl text-sm transition shadow-md shadow-red-600/10 cursor-pointer flex items-center justify-center gap-1.5"
              >
                {searching ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                ) : (
                  <>🔍 ค้นหาข้อมูลใบสมัคร</>
                )}
              </button>
            </form>

            {/* Error Message + Instant Self-Restore Trigger */}
            {searchError && (
              <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-xs font-semibold space-y-3 animate-fade-in">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{searchError}</span>
                </div>
                <div className="bg-white border border-amber-200 p-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-slate-700 text-[11px] leading-relaxed">
                    <span className="font-extrabold text-amber-700 block">💡 เคยส่งใบสมัครไปแล้วแต่ค้นหาไม่พบใช่หรือไม่?</span>
                    คลิกปุ่มด้านขวาเพื่อแจ้งกู้คืนใบสมัครด่วนและรับเลขประจำตัวผู้สมัครทันที (ไม่ต้องกรอกใหม่ทั้ง 6 ขั้นตอน)
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenRestoreModal}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-xs transition shrink-0 cursor-pointer"
                  >
                    ⚡ กู้คืนใบสมัครด่วน
                  </button>
                </div>
              </div>
            )}

            {/* Search Result Card */}
            {searchResult && (
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-4 animate-fade-in">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-xs text-slate-400 font-bold">เลขที่ใบสมัคร</p>
                    <p className="text-sm font-black text-slate-900">{searchResult.appId}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400 font-bold">ปีการศึกษา</p>
                    <p className="text-sm font-bold text-slate-700">{searchResult.academicYear}</p>
                  </div>
                </div>

                <div className="border-t border-slate-200/60 pt-3">
                  <p className="text-xs text-slate-400 font-bold">ผู้สมัคร</p>
                  <p className="text-sm font-bold text-slate-800">
                    {searchResult.title}{searchResult.firstName} {searchResult.lastName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ระดับ {searchResult.level} · สาขา{searchResult.department}
                  </p>
                </div>

                <div className="border-t border-slate-200/60 pt-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400 font-bold">สถานะใบสมัคร</p>
                    <span className={`inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-full mt-1 ${
                      searchResult.status === "มอบตัวแล้ว" ? "bg-green-100 text-green-700" :
                      searchResult.status === "ผ่านการตรวจสอบ" ? "bg-blue-100 text-blue-700" :
                      searchResult.status === "ผู้มีสิทธิ์สอบสัมภาษณ์" ? "bg-amber-100 text-amber-700" :
                      searchResult.status === "ไม่ผ่านการพิจารณา" ? "bg-red-100 text-red-700" :
                      "bg-yellow-100 text-yellow-700"
                    }`}>
                      ● {searchResult.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearApplicantSession}
                      className="px-2.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg transition cursor-pointer"
                      title="ค้นหาผู้สมัครรายอื่น"
                    >
                      ค้นหารายอื่น
                    </button>
                    <button
                      onClick={() => onNavigate("print", { appId: searchResult.appId })}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-extrabold rounded-lg shadow transition flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสมัคร
                    </button>
                  </div>
                </div>

                {searchResult.notes && (
                  <div className="bg-red-50 text-red-700 p-2.5 rounded-lg text-xs border border-red-100/50">
                    <span className="font-bold block mb-0.5">⚠️ หมายเหตุจากวิทยาลัย:</span>
                    {searchResult.notes}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="text-center text-[11px] text-slate-400 mt-4 border-t border-slate-100 pt-3 font-medium">
            มีข้อสงสัยสอบถามงานแนะแนว โทร. 038-026-722
          </div>
        </div>

      </div>
      {/* --- END NEW HELP & LOOKUP SECTION --- */}

      {/* Departments Grid */}
      <div id="departments" className="max-w-7xl mx-auto px-4 py-16 space-y-12">
        <div className="text-center space-y-3">
          <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight">สาขาวิชาที่เปิดรับสมัคร</h3>
          <p className="text-slate-500 max-w-4xl mx-auto md:whitespace-nowrap text-sm sm:text-base font-semibold">
            เลือกหลักสูตรที่ตรงกับความฝันและโอกาสในการทำงาน เพื่อเริ่มต้นเส้นทางสายอาชีพของคุณ
          </p>
        </div>

        {/* PVCH Level */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-red-100">
            <div className="w-3 h-6 bg-red-600 rounded-full"></div>
            <h4 className="text-xl font-bold text-slate-900">ระดับประกาศนียบัตรวิชาชีพ (ปวช.)</h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4" id="pvch_grid">
            {pvchDepts.map((d) => (
              <div
                key={d.code}
                onClick={() => handleDeptClick(d)}
                className="group relative overflow-hidden bg-gradient-to-br from-red-500 to-red-700 hover:from-red-600 hover:to-red-800 p-6 rounded-2xl text-white shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer border-none"
              >
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                  <BookOpen className="w-20 h-20 -mr-6 -mt-6" />
                </div>
                <span className="inline-block bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-3">
                  {d.level} (โควตา/ทั่วไป)
                </span>
                <h5 className="text-lg font-bold leading-snug">{d.name}</h5>
                <p className="text-xs text-red-100 mt-2 font-mono uppercase tracking-wide">Code: {d.code}</p>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/90 group-hover:text-white transition-colors">
                  <span>สมัครสาขานี้</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PVS Level */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-blue-100">
            <div className="w-3 h-6 bg-blue-700 rounded-full"></div>
            <h4 className="text-xl font-bold text-slate-900">ระดับประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.)</h4>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4" id="pvs_grid">
            {pvsDepts.map((d) => (
              <div
                key={d.code}
                onClick={() => handleDeptClick(d)}
                className="group relative overflow-hidden bg-gradient-to-br from-blue-700 to-blue-900 hover:from-blue-800 hover:to-blue-950 p-6 rounded-2xl text-white shadow-md hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer border-none"
              >
                <div className="absolute top-0 right-0 p-3 opacity-10 group-hover:opacity-20 transition-opacity">
                  <BookOpen className="w-20 h-20 -mr-6 -mt-6" />
                </div>
                <span className="inline-block bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-3">
                  {d.level} (โควตา/ทั่วไป)
                </span>
                <h5 className="text-lg font-bold leading-snug">{d.name}</h5>
                <p className="text-xs text-blue-100 mt-2 font-mono uppercase tracking-wide">Code: {d.code}</p>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-white/90 group-hover:text-white transition-colors">
                  <span>สมัครสาขานี้</span>
                  <span className="group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Schedule / Timeline Section */}
      <div id="timeline" className="bg-slate-50 border-y border-slate-100 py-16">
        <div className="max-w-7xl mx-auto px-4 space-y-12">
          <div className="text-center space-y-3">
            <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight">กำหนดการรับสมัครเรียน ปีการศึกษา 2570</h3>
            <p className="text-slate-500 max-w-xl mx-auto">
              ตรวจสอบช่วงเวลาดำเนินงาน เพื่อให้ไม่พลาดทุกสิทธิ์และรอบสำคัญในการรับสมัคร
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-6 overflow-hidden">
            {[
              {
                date: "มิถุนายน 2569",
                title: "แนะแนวสะพานเชื่อมโยง",
                desc: "ลงพื้นที่แนะแนวและประชาสัมพันธ์โรงเรียนกลุ่มเป้าหมาย",
                color: "border-blue-500",
                badge: "แนะแนว",
                bg: "bg-blue-500",
              },
              {
                date: "3 ส.ค. – 2 ต.ค. 69",
                title: "รอบโควตา (ปิดรับสมัครแล้ว)",
                desc: "ปิดรับสมัครรอบโควตาชั่วคราว (สิ้นสุดรับสมัครเมื่อ 2 ต.ค. 69) ประกาศรายชื่อ 6 ต.ค. 69",
                color: "border-slate-400 opacity-90",
                badge: "🔒 ปิดชั่วคราว",
                bg: "bg-slate-500",
              },
              {
                date: "11 ตุลาคม 2569",
                title: "รายงานตัวรอบโควตา",
                desc: "รายงานตัวและมอบตัวนักศึกษาใหม่รอบโควตา เวลา 08:00 – 12:00 น.",
                color: "border-amber-500",
                badge: "มอบตัวโควตา",
                bg: "bg-amber-500",
              },
              {
                date: "2 พ.ย. 69 – 28 ก.พ. 70",
                title: "รับสมัครรอบทั่วไป",
                desc: "🟢 กำลังเปิดรับสมัครรอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70) ไม่กำหนดเกรดขั้นต่ำ รับสมัครทุกสาขาออนไลน์ 24 ชม. ประกาศรายชื่อ 5 มี.ค. 70",
                color: "border-emerald-500 ring-2 ring-emerald-400/50 shadow-md",
                badge: "🟢 เปิดรับสมัคร",
                bg: "bg-emerald-600",
              },
              {
                date: "7 มีนาคม 2570",
                title: "สอบสัมภาษณ์ & มอบตัว",
                desc: "จัดสอบสัมภาษณ์และทำเอกสารรายงานตัวมอบตัวรอบทั่วไปพร้อมกัน",
                color: "border-green-600",
                badge: "สัมภาษณ์",
                bg: "bg-green-600",
              },
              {
                date: "1 – 30 เมษายน 2570",
                title: "รอบที่ 2 (มูลนิธิ อบจ.)",
                desc: "เปิดรับสมัครพิเศษรอบเพิ่มเติม ทุนมูลนิธิเพื่อการศึกษา อบจ.ระยอง",
                color: "border-purple-600",
                badge: "รอบเสริม",
                bg: "bg-purple-600",
              },
            ].map((item, idx) => (
              <div
                key={idx}
                className={`bg-white rounded-2xl border-t-4 ${item.color} p-6 shadow-sm flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-400 font-bold">STAGE 0{idx + 1}</span>
                    <span className={`text-[10px] text-white font-extrabold px-2 py-0.5 rounded-full ${item.bg}`}>
                      {item.badge}
                    </span>
                  </div>
                  <div className="text-sm font-black text-blue-900">{item.date}</div>
                  <h5 className="font-bold text-slate-800 leading-snug">{item.title}</h5>
                  <p className="text-xs text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="bg-gradient-to-r from-red-600 to-red-800 text-white text-center py-16 px-6 sm:px-12">
        <div className="max-w-2xl mx-auto space-y-4">
          <h4 className="text-2xl sm:text-3xl font-extrabold tracking-tight">พร้อมที่จะก้าวสู่อนาคตวิชาชีพที่มั่นคงหรือยัง?</h4>
          <p className="text-red-100 max-w-lg mx-auto text-sm sm:text-base">
            ใช้เวลากรอกข้อมูลเพียง 5 นาที เพื่อสมัครเรียนหลักสูตรที่ได้รับมาตรฐาน พร้อมการสนับสนุนด้านวิชาการและเทคโนโลยีชั้นยอด
          </p>
          <div className="pt-4">
            <button
              onClick={() => onNavigate("register", { year: "2570", round: "ทั่วไป" })}
              className="px-8 py-3 bg-white hover:bg-slate-50 text-red-700 font-extrabold text-base rounded-xl shadow-lg transition-all hover:scale-[1.02] cursor-pointer"
            >
              📝 สมัครเรียนออนไลน์ได้ทันทีที่นี่
            </button>
          </div>
        </div>
      </div>

      {/* Contact Section */}
      <div id="contact" className="max-w-7xl mx-auto px-4 py-16">
        <div className="text-center space-y-3 mb-12">
          <h3 className="text-3xl font-extrabold text-slate-900 tracking-tight">ช่องทางการติดต่อวิทยาลัย</h3>
          <p className="text-slate-500 max-w-xl mx-auto">
            มีข้อสงสัยเกี่ยวกับเกณฑ์การรับสมัครหรือต้องการคำอธิบายเพิ่มเติม ติดต่อสอบถามทีมงานแนะแนวได้เลย
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                <Landmark className="w-6 h-6" />
              </div>
              <div>
                <h5 className="font-bold text-slate-800">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h5>
                <p className="text-xs text-slate-400">ติดต่อในวันและเวลาทำการ (จันทร์ - ศุกร์ 08:30 - 16:30 น.)</p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <span>222/4 หมู่ที่ 2 ถนนเชิงเนิน – ชากบก ตำบลเชิงเนิน อำเภอเมืองระยอง จังหวัดระยอง 21000</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-slate-400 shrink-0" />
                <a href="tel:038026722" className="text-red-600 hover:underline font-bold">
                  038-026-722
                </a>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <div className="flex flex-col">
                  <a href="mailto:admin@trct.ac.th" className="text-red-600 hover:underline">
                    admin@trct.ac.th
                  </a>
                  <a href="mailto:info@trct.ac.th" className="text-red-600 hover:underline">
                    info@trct.ac.th
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h5 className="font-bold text-slate-800">ช่องทางอิเล็กทรอนิกส์อื่นๆ</h5>
                <p className="text-xs text-slate-400">บริการติดต่อ สอบถามข่าวสาร หรือบริการนอกเวลาทำการ</p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">✈️</span>
                <div>
                  <div className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span>Telegram Bot รับสมัคร & AI ผู้ช่วย</span>
                    <span className="text-[10px] bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded font-extrabold">ฟรี ไม่มีโควต้า</span>
                  </div>
                  <a href="https://t.me/TRCT_Admission_Bot" target="_blank" rel="noreferrer" className="text-sky-600 font-bold hover:underline text-xs sm:text-sm flex items-center gap-1">
                    @TRCT_Admission_Bot <span className="text-[10px] bg-sky-50 text-sky-700 px-1.5 py-0.5 rounded font-semibold border border-sky-200">เปิดแชท & เมนูลัด</span>
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">🟢</span>
                <div>
                  <div className="font-bold text-slate-700">LINE Official Account (LINE OA)</div>
                  <a href="https://line.me/R/ti/p/@269upyoc" target="_blank" rel="noreferrer" className="text-emerald-600 font-bold hover:underline text-xs sm:text-sm flex items-center gap-1">
                    @269upyoc <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-extrabold">คลิกเพิ่มเพื่อน</span>
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">📘</span>
                <div>
                  <div className="font-bold text-slate-700">Facebook Page</div>
                  <a href="https://www.facebook.com/361443227708329" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-xs sm:text-sm">
                    วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">💬</span>
                <div>
                  <div className="font-bold text-slate-700">Facebook Messenger</div>
                  <a href="https://m.me/361443227708329" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline text-xs sm:text-sm">
                    m.me/361443227708329
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="text-xl shrink-0">🌐</span>
                <div>
                  <div className="font-bold text-slate-700">Website วิทยาลัย</div>
                  <a href="https://www.trct.ac.th" target="_blank" rel="noreferrer" className="text-red-600 hover:underline text-xs sm:text-sm">
                    https://www.trct.ac.th
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* --- PUBLIC SHARE & QR CODE MODAL --- */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-100 flex flex-col space-y-0">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-900 via-slate-900 to-indigo-950 text-white p-6 relative flex items-center justify-between">
              <div className="space-y-1">
                <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                  แชร์ลิงก์ & สแกน
                </span>
                <h4 className="text-lg sm:text-xl font-black flex items-center gap-2">
                  <QrCode className="w-6 h-6 text-amber-400" />
                  สแกน QR Code หรือแชร์ลิงก์สมัครเรียน
                </h4>
              </div>
              <button
                onClick={() => setShowQrModal(false)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 sm:p-8 text-center space-y-6">
              <div className="space-y-2">
                <p className="text-sm font-extrabold text-blue-950">
                  วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ปีการศึกษา 2570
                </p>
                <p className="text-xs text-slate-500 font-medium">
                  สแกนด้วยกล้องมือถือ หรือแอป Line เพื่อเข้าสู่ระบบสมัครเรียนออนไลน์ได้ทันที
                </p>
              </div>

              {/* QR Image Box */}
              <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-6 inline-block shadow-inner">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
                    publicUrl
                  )}`}
                  alt="QR Code รับสมัครเรียน"
                  className="w-56 h-56 mx-auto rounded-xl shadow-md border border-white"
                />
                <p className="text-xs font-black text-red-600 mt-3 flex items-center justify-center gap-1">
                  ✨ เปิดรับสมัคร ปวช. และ ปวส. ตลอด 24 ชั่วโมง
                </p>
              </div>

              {/* URL Input and Copy */}
              <div className="space-y-2 text-left">
                <label className="text-xs font-extrabold text-slate-700">ที่อยู่อินเทอร์เน็ตหน้าสมัครเรียน (URL สำหรับแชร์ให้คนทั่วไป)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={publicUrl}
                    className="w-full text-xs font-mono font-bold bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 focus:outline-none select-all"
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(publicUrl);
                      setCopiedModalLink(true);
                      setTimeout(() => setCopiedModalLink(false), 2500);
                    }}
                    className={`px-5 py-3 font-extrabold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                      copiedModalLink
                        ? "bg-emerald-600 text-white"
                        : "bg-red-600 hover:bg-red-700 text-white"
                    }`}
                  >
                    {copiedModalLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedModalLink ? "คัดลอกแล้ว!" : "คัดลอกลิงก์"}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setShowQrModal(false)}
                  className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  ปิดหน้าต่างนี้
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Self-Restore Modal */}
      {showRestoreModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-amber-600 p-5 text-slate-950 flex justify-between items-center">
              <div>
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  ⚡ แจ้งกู้คืนข้อมูลใบสมัครด่วน (สำหรับผู้เคยส่งใบสมัครแล้ว)
                </h3>
                <p className="text-xs font-semibold text-slate-900/80 mt-0.5">
                  กรอกข้อมูลหลักเพื่อกู้คืนใบสมัครเข้าสู่ระบบ Cloud และพิมพ์ใบสมัครได้ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRestoreModal(false)}
                className="p-1.5 rounded-full bg-black/10 hover:bg-black/20 text-slate-950 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickRestoreSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {restoreError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl">
                  ⚠️ {restoreError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">เลขประจำตัวประชาชน (13 หลัก) *</label>
                <input
                  type="text"
                  maxLength={13}
                  value={restoreForm.idCard}
                  onChange={(e) => setRestoreForm({ ...restoreForm, idCard: e.target.value.replace(/\D/g, "") })}
                  placeholder="กรอกเลขบัตรประชาชน 13 หลัก"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono font-bold focus:outline-none focus:border-amber-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">คำนำหน้า *</label>
                  <select
                    value={restoreForm.title}
                    onChange={(e) => setRestoreForm({ ...restoreForm, title: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  >
                    <option value="นาย">นาย</option>
                    <option value="นางสาว">นางสาว</option>
                    <option value="เด็กชาย">เด็กชาย</option>
                    <option value="เด็กหญิง">เด็กหญิง</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ชื่อจริง *</label>
                  <input
                    type="text"
                    value={restoreForm.firstName}
                    onChange={(e) => setRestoreForm({ ...restoreForm, firstName: e.target.value })}
                    placeholder="เช่น สุภัทรพงศ์"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">นามสกุล *</label>
                  <input
                    type="text"
                    value={restoreForm.lastName}
                    onChange={(e) => setRestoreForm({ ...restoreForm, lastName: e.target.value })}
                    placeholder="เช่น แสงทรัพย์"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">เบอร์โทรศัพท์ติดต่อ *</label>
                  <input
                    type="text"
                    value={restoreForm.phone}
                    onChange={(e) => setRestoreForm({ ...restoreForm, phone: e.target.value })}
                    placeholder="เช่น 0637131772"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">อีเมล (สำหรับรับสำเนาใบสมัคร)</label>
                  <input
                    type="email"
                    value={restoreForm.email}
                    onChange={(e) => setRestoreForm({ ...restoreForm, email: e.target.value })}
                    placeholder="student@gmail.com (ถ้ามี)"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ระดับชั้นที่สมัคร *</label>
                  <select
                    value={restoreForm.level}
                    onChange={(e) => {
                      const nextLevel = e.target.value;
                      const firstDept = departments.find((d) => d.level === nextLevel && d.active)?.name || "";
                      setRestoreForm({ ...restoreForm, level: nextLevel, department: firstDept });
                    }}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  >
                    <option value="ปวช.">ปวช.</option>
                    <option value="ปวส.">ปวส.</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">สาขาวิชาที่สมัคร *</label>
                  <select
                    value={restoreForm.department}
                    onChange={(e) => setRestoreForm({ ...restoreForm, department: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  >
                    {departments
                      .filter((d) => d.level === restoreForm.level && d.active)
                      .map((d) => (
                        <option key={d.code} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">โรงเรียน/สถานศึกษาเดิม</label>
                  <input
                    type="text"
                    value={restoreForm.prevSchool}
                    onChange={(e) => setRestoreForm({ ...restoreForm, prevSchool: e.target.value })}
                    placeholder="ระบุชื่อโรงเรียนเดิม"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">เกรดเฉลี่ย (GPAX)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="4"
                    value={restoreForm.gpa}
                    onChange={(e) => setRestoreForm({ ...restoreForm, gpa: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRestoreModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={restoring}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-400 text-white font-extrabold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
                >
                  {restoring ? "กำลังกู้คืนและบันทึก..." : "💾 ยืนยันกู้คืนใบสมัครและดูผลทันที"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
