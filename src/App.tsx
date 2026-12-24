import { useState, useEffect } from "react";
import { Landmark, ShieldCheck, HelpCircle, Phone, Award, Mail, ChevronRight, BookOpen, Clock } from "lucide-react";
import HomeView from "./components/HomeView";
import RegisterView from "./components/RegisterView";
import AdminView from "./components/AdminView";
import PrintView from "./components/PrintView";
import HelpView from "./components/HelpView";
import TeacherRecruitView from "./components/TeacherRecruitView";
import TelegramBotManager from "./components/TelegramBotManager";
import AIChatBot from "./components/AIChatBot";
import { Department, CustomField } from "./types";
import { PAO_LOGO_URL, COLLEGE_LOGO_URL, GDRIVE_DIRECT_URL, paoLogoSvgDataUri, collegeLogoSvgDataUri } from "./assets/logos";

export default function App() {
  // Routing State based on GAS parameters (?page=home, ?page=register, etc)
  const [page, setPage] = useState("home");
  const [params, setParams] = useState<Record<string, string>>({});

  // Global Config states fetched from Express Backend API
  const [departments, setDepartments] = useState<Department[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [loading, setLoading] = useState(true);

  // Persistent Admin Session state across navigation
  const [adminSession, setAdminSession] = useState<{ name: string; role: string; email: string } | null>(() => {
    try {
      const saved = localStorage.getItem("trct_admin_session");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  // Persistent Applicant Session state across navigation
  const [applicantSession, setApplicantSession] = useState<{
    appId?: string;
    idCard?: string;
    title?: string;
    firstName?: string;
    lastName?: string;
    status?: string;
    level?: string;
    department?: string;
  } | null>(() => {
    try {
      const saved = localStorage.getItem("trct_applicant_session");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    const handleAuthSync = () => {
      try {
        const saved = localStorage.getItem("trct_admin_session");
        setAdminSession(saved ? JSON.parse(saved) : null);
      } catch (e) {
        setAdminSession(null);
      }
    };
    const handleApplicantSync = () => {
      try {
        const saved = localStorage.getItem("trct_applicant_session");
        setApplicantSession(saved ? JSON.parse(saved) : null);
      } catch (e) {
        setApplicantSession(null);
      }
    };
    window.addEventListener("trct_admin_auth_changed", handleAuthSync);
    window.addEventListener("trct_applicant_session_changed", handleApplicantSync);
    window.addEventListener("storage", handleAuthSync);
    window.addEventListener("storage", handleApplicantSync);

    // Automatic Self-Healing: If the applicant has a saved session in their browser from an earlier submission,
    // verify and auto-restore it into the server & Cloud Firestore if it was affected by earlier ID overwrites.
    try {
      const rawSession = localStorage.getItem("trct_applicant_session");
      if (rawSession) {
        const parsedSession = JSON.parse(rawSession);
        if (parsedSession && parsedSession.idCard && parsedSession.firstName) {
          fetch("/api/registrations/auto-recover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ registration: parsedSession }),
          })
            .then((r) => r.json())
            .then((data) => {
              if (data?.registration) {
                localStorage.setItem("trct_applicant_session", JSON.stringify(data.registration));
                setApplicantSession(data.registration);
              }
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore
    }

    return () => {
      window.removeEventListener("trct_admin_auth_changed", handleAuthSync);
      window.removeEventListener("trct_applicant_session_changed", handleApplicantSync);
      window.removeEventListener("storage", handleAuthSync);
      window.removeEventListener("storage", handleApplicantSync);
    };
  }, []);

  // Sync state with URL Search parameters (GAS-like URL Routing)
  useEffect(() => {
    const handleUrlRouting = () => {
      const searchParams = new URLSearchParams(window.location.search);
      let pageParam = searchParams.get("page") || "home";
      const modeParam = searchParams.get("mode");
      if (modeParam === "teacher" || modeParam === "hr" || pageParam === "hr" || pageParam === "teacher-register") {
        pageParam = "teacher";
      }
      
      const paramObj: Record<string, string> = {};
      searchParams.forEach((value, key) => {
        if (key !== "page") paramObj[key] = value;
      });

      setPage(pageParam);
      setParams(paramObj);
    };

    handleUrlRouting();
    window.addEventListener("popstate", handleUrlRouting);
    return () => window.removeEventListener("popstate", handleUrlRouting);
  }, []);

  // Fetch configs from Backend
  const fetchConfig = () => {
    fetch("/api/config")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setDepartments(data.departments);
        setCustomFields(data.customFields);
        setLoading(false);
      })
      .catch(() => {
        // Safe Client-side fallback if backend API is offline during startup
        setDepartments([
          { level: "ปวช.", code: "ML", name: "ช่างกลโรงงาน", active: true },
          { level: "ปวช.", code: "EE", name: "ช่างไฟฟ้า", active: true },
          { level: "ปวช.", code: "ME", name: "ช่างยนต์", active: true },
          { level: "ปวช.", code: "HT", name: "การท่องเที่ยว", active: true },
          { level: "ปวส.", code: "MT", name: "เทคนิคการผลิต", active: true },
          { level: "ปวส.", code: "EH", name: "ไฟฟ้า", active: true },
          { level: "ปวส.", code: "MC", name: "เมคคาทรอนิกส์และหุ่นยนต์", active: true },
          { level: "ปวส.", code: "EV", name: "เทคนิคยานยนต์ไฟฟ้า", active: true },
          { level: "ปวส.", code: "RT", name: "การจัดการธุรกิจค้าปลีก", active: true },
          { level: "ปวส.", code: "HM", name: "การโรงแรม", active: true },
        ]);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  // Navigation Helper that maintains query parameters in browser history
  const navigate = (targetPage: string, newParams: Record<string, string> = {}) => {
    const searchParams = new URLSearchParams();
    searchParams.set("page", targetPage);
    Object.entries(newParams).forEach(([key, value]) => {
      searchParams.set(key, value);
    });

    const newUrl = `${window.location.pathname}?${searchParams.toString()}`;
    window.history.pushState({}, "", newUrl);
    setPage(targetPage);
    setParams(newParams);
    
    // Smooth scroll to top of page on route change
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 space-y-4">
        <div className="w-10 h-10 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-slate-500 font-bold text-sm">กำลังโหลดระบบรับสมัครออนไลน์ ตากสินระยอง...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between font-sans text-slate-800">
      
      {/* 1. Global College Header Panel */}
      <header className="bg-slate-900 border-b border-yellow-500/10 text-white print:hidden">
        {/* Top utility row */}
        <div className="bg-slate-950/80 px-6 py-2 flex flex-wrap justify-between items-center text-xs text-slate-400 font-medium gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> เวลาทำการ: จันทร์ - ศุกร์ 08:30 - 16:30 น.</span>

            {/* Applicant Session Banner */}
            {applicantSession && (
              <div className="flex items-center gap-2 bg-blue-950/90 border border-blue-500/30 px-2.5 py-1 rounded-lg">
                <span className="text-blue-300 font-bold flex items-center gap-1">
                  🎓 ผู้สมัคร: <span className="text-white font-extrabold">{applicantSession.title || ""}{applicantSession.firstName || ""} {applicantSession.lastName || ""}</span>
                  {applicantSession.appId && <span className="text-blue-200 font-mono text-[11px]">({applicantSession.appId})</span>}
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-extrabold px-1.5 py-0.5 rounded border border-emerald-500/30">
                  {applicantSession.status || "บันทึกแล้ว"}
                </span>
                <button
                  onClick={() => {
                    if (applicantSession.appId) {
                      navigate("print", { appId: applicantSession.appId });
                    } else {
                      navigate("home");
                    }
                  }}
                  className="text-amber-300 hover:text-amber-200 text-xs font-bold underline transition cursor-pointer"
                  title="ดูและพิมพ์ใบสมัคร"
                >
                  📄 ดู/พิมพ์ใบสมัคร
                </button>
                <button
                  onClick={() => {
                    try {
                      localStorage.removeItem("trct_applicant_session");
                      setApplicantSession(null);
                      window.dispatchEvent(new Event("trct_applicant_session_changed"));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  className="text-slate-400 hover:text-red-300 text-[11px] font-semibold transition cursor-pointer ml-0.5"
                  title="ล้างข้อมูลผู้สมัคร / สลับผู้สมัคร"
                >
                  (สลับผู้สมัคร)
                </button>
              </div>
            )}
          </div>

          {adminSession ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => navigate("admin")}
                className="text-amber-400 hover:text-amber-300 font-bold tracking-wide flex items-center gap-1.5 transition cursor-pointer"
                title="คลิกเพื่อเปิดแผงควบคุมระบบแอดมิน"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-slate-300 hidden sm:inline">เข้าสู่ระบบแล้ว:</span>
                <span className="text-white font-extrabold">{adminSession.name}</span>
                <span className="text-[10px] bg-red-600 text-white font-extrabold px-1.5 py-0.5 rounded shadow-xs">
                  {adminSession.role}
                </span>
                <span className="text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded ml-1 font-bold">
                  ⚙️ แผงควบคุม
                </span>
              </button>
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem("trct_admin_session");
                    setAdminSession(null);
                    window.dispatchEvent(new Event("trct_admin_auth_changed"));
                    if (page === "admin") navigate("home");
                  } catch (e) {
                    console.error(e);
                  }
                }}
                className="text-red-400 hover:text-red-300 text-xs font-semibold hover:underline transition cursor-pointer ml-1"
                title="ออกจากระบบบุคลากร"
              >
                (ออกจากระบบ)
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate("richmenu")}
                className="text-emerald-400 hover:text-emerald-300 font-bold tracking-wide flex items-center gap-1 transition cursor-pointer"
              >
                <span>🎨</span> Rich Menu LINE OA
              </button>
              <button
                onClick={() => navigate("admin")}
                className="text-amber-400 hover:text-amber-300 font-bold tracking-wide flex items-center gap-1 transition cursor-pointer"
              >
                🔐 เข้าสู่ระบบแอดมินสำหรับเจ้าหน้าที่
              </button>
            </div>
          )}
        </div>

        {/* Main Brand row */}
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col md:flex-row items-center gap-4 sm:gap-6 justify-between">
          <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8 text-center sm:text-left sm:ml-6 md:ml-12 lg:ml-16">
            {/* College Logo */}
            <div className="flex gap-2.5 shrink-0">
              <img
                src={COLLEGE_LOGO_URL}
                alt="วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง"
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-amber-400 object-cover shadow-lg bg-white shrink-0 p-0.5"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget as HTMLImageElement;
                  if (target.src !== GDRIVE_DIRECT_URL) {
                    target.src = GDRIVE_DIRECT_URL;
                  } else {
                    target.src = collegeLogoSvgDataUri;
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight leading-none text-white">
                วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง
              </h1>
              <p className="text-xs sm:text-sm font-light text-slate-400 tracking-wide font-mono">
                TAKSIN RAYONG COLLEGE OF TECHNOLOGY
              </p>
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-red-600 text-white text-[10px] sm:text-xs font-extrabold rounded-md shadow-sm">
                สังกัดองค์การบริหารส่วนจังหวัดระยอง
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-6 text-xs text-slate-400 font-medium">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-slate-800 rounded-lg text-amber-400"><Phone className="w-4 h-4" /></div>
              <div>
                <p className="font-bold text-slate-300">โทรศัพท์วิทยาลัย</p>
                <a href="tel:038026722" className="hover:underline">038-026-722</a>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-slate-800 rounded-lg text-amber-400"><Mail className="w-4 h-4" /></div>
              <div>
                <p className="font-bold text-slate-300">อีเมลลงทะเบียน</p>
                <a href="mailto:info@trct.ac.th" className="hover:underline">info@trct.ac.th</a>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Navigation row */}
        <nav className="bg-red-700/90 backdrop-blur-sm px-6 py-1.5 border-t border-amber-500/20 shadow-inner flex flex-wrap justify-center sm:justify-start gap-1">
          <button
            onClick={() => navigate("home")}
            className={`px-4 py-2 text-sm font-bold rounded-lg transition-all cursor-pointer ${
              page === "home" ? "bg-white/10 text-white" : "text-slate-100 hover:bg-white/5"
            }`}
          >
            🏠 หน้าหลักวิทยาลัย
          </button>
          <button
            onClick={() => navigate("register", { year: "2570", round: "ทั่วไป" })}
            className={`px-4 py-2 text-sm font-bold rounded-lg transition-all cursor-pointer ${
              page === "register" ? "bg-white/10 text-white" : "text-slate-100 hover:bg-white/5"
            }`}
          >
            📝 สมัครเรียนออนไลน์
          </button>
          <button
            onClick={() => navigate("teacher")}
            className={`px-4 py-2 text-sm font-extrabold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              page === "teacher"
                ? "bg-amber-400 text-slate-950 shadow-md"
                : "text-amber-300 bg-black/20 hover:bg-black/30 border border-amber-400/40"
            }`}
          >
            <span>💼</span> รับสมัครครูและบุคลากร
          </button>
          <button
            onClick={() => navigate("help")}
            className={`px-4 py-2 text-sm font-bold rounded-lg transition-all cursor-pointer ${
              page === "help" ? "bg-white/10 text-white" : "text-amber-300 hover:bg-white/5"
            }`}
          >
            🙋‍♂️ คู่มือ & ช่วยเหลือ (Help)
          </button>
          <a
            href="#departments"
            onClick={() => page !== "home" && navigate("home")}
            className="px-4 py-2 text-sm text-slate-100 hover:bg-white/5 font-bold rounded-lg transition-all"
          >
            🎓 สาขาวิชาเปิดรับ
          </a>
          <a
            href="#timeline"
            onClick={() => page !== "home" && navigate("home")}
            className="px-4 py-2 text-sm text-slate-100 hover:bg-white/5 font-bold rounded-lg transition-all"
          >
            📅 กำหนดการรับสมัคร
          </a>
          <a
            href="#contact"
            onClick={() => page !== "home" && navigate("home")}
            className="px-4 py-2 text-sm text-slate-100 hover:bg-white/5 font-bold rounded-lg transition-all"
          >
            📞 ติดต่อวิทยาลัย
          </a>
        </nav>
      </header>

      {/* 2. Main Content Wrapper */}
      <main className="flex-grow">
        {page === "home" && (
          <HomeView onNavigate={navigate} departments={departments} />
        )}
        {page === "register" && (
          <RegisterView
            initialParams={params}
            departments={departments}
            customFields={customFields}
            onNavigate={navigate}
          />
        )}
        {page === "admin" && (
          <AdminView
            departments={departments}
            customFields={customFields}
            onNavigate={navigate}
            onRefreshConfig={fetchConfig}
          />
        )}
        {page === "print" && params.appId && (
          <PrintView appId={params.appId} onNavigate={navigate} />
        )}
        {page === "help" && (
          <HelpView onNavigate={navigate} />
        )}
        {page === "teacher" && (
          <TeacherRecruitView onNavigate={navigate} initialParams={params} />
        )}
        {(page === "telegram" || page === "richmenu") && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
            <TelegramBotManager onNavigate={navigate} />
          </div>
        )}
      </main>

      {/* 3. Global Footer Banner */}
      <footer className="bg-slate-950 text-slate-400 py-10 px-6 border-t border-slate-900 print:hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-3">
            <h5 className="font-extrabold text-white text-base">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h5>
            <p className="text-xs text-slate-500 leading-relaxed">
              มุ่งเน้นสร้างผู้เรียนสายวิชาชีพที่มีความเป็นเลิศทางด้านคุณธรรม นวัตกรรม และความเชี่ยวชาญร่วมพัฒนาจังหวัดระยองและพื้นที่เศรษฐกิจพิเศษภาคตะวันออก
            </p>
          </div>
          <div className="space-y-2">
            <h5 className="font-extrabold text-white text-sm">บริการด่วนข้อมูลรับสมัคร</h5>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => navigate("register", { level: "ปวช." })} className="hover:text-red-400 transition text-left cursor-pointer">🎓 สมัครระดับ ปวช.</button>
              <button onClick={() => navigate("register", { level: "ปวส." })} className="hover:text-red-400 transition text-left cursor-pointer">🎓 สมัครระดับ ปวส.</button>
              <button onClick={() => navigate("teacher")} className="hover:text-amber-400 text-amber-300 font-extrabold transition text-left cursor-pointer">💼 สมัครครู & บุคลากร</button>
              <button onClick={() => navigate("telegram")} className="hover:text-sky-400 text-sky-300 font-bold transition text-left cursor-pointer">🤖 Telegram Bot รับสมัคร</button>
              <button onClick={() => navigate("admin")} className="hover:text-red-400 transition text-left cursor-pointer">🔐 แผงควบคุมเจ้าหน้าที่</button>
              <button onClick={() => navigate("help")} className="hover:text-red-400 transition text-left cursor-pointer font-bold text-amber-400">🙋‍♂️ คู่มือการใช้งาน & ช่วยเหลือ</button>
            </div>
          </div>
          <div className="space-y-3 text-xs">
            <h5 className="font-extrabold text-white text-sm">องค์การบริหารส่วนจังหวัดระยอง</h5>
            <p className="text-slate-500 leading-relaxed">
              สนับสนุนหลักสูตรสะพานเชื่อมโยงทางการศึกษา พัฒนาคุณภาพชีวิต และเตรียมกำลังคนด้านอาชีวศึกษาเพื่อความต้องการของอุตสาหกรรมในอนาคต
            </p>
          </div>
        </div>

        <div className="border-t border-slate-900 mt-8 pt-6 text-center text-xs text-slate-600 font-medium">
          <p>© {new Date().getFullYear()} วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง. สังกัดองค์การบริหารส่วนจังหวัดระยอง. All rights reserved.</p>
        </div>
      </footer>

      {/* Floating AI Assistant Chat Bot */}
      <AIChatBot />
    </div>
  );
}
