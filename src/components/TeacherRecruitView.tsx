import React, { useState, useEffect } from "react";
import {
  Briefcase,
  GraduationCap,
  Award,
  FileText,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Search,
  Printer,
  ChevronRight,
  ArrowLeft,
  Building2,
  Clock,
  Sparkles,
  Download,
  Share2,
  Check,
  Copy,
  Lock,
  AlertTriangle
} from "lucide-react";
import { TeacherPosition, TeacherApplication, AdmissionConfig, getPersistentAppUrl } from "../types";

interface TeacherRecruitViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  initialParams?: Record<string, string>;
}

export default function TeacherRecruitView({ onNavigate, initialParams }: TeacherRecruitViewProps) {
  const [activeTab, setActiveTab] = useState<"positions" | "apply" | "check">(
    initialParams?.tab === "check" ? "check" : initialParams?.positionId ? "apply" : "positions"
  );
  const [positions, setPositions] = useState<TeacherPosition[]>([]);
  const [selectedPosition, setSelectedPosition] = useState<TeacherPosition | null>(null);
  const [loading, setLoading] = useState(true);
  const [admissionConfig, setAdmissionConfig] = useState<AdmissionConfig | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successApp, setSuccessApp] = useState<TeacherApplication | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Check status state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResult, setSearchResult] = useState<TeacherApplication | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Form State
  const [form, setForm] = useState<Partial<TeacherApplication>>({
    title: "นาย",
    firstName: "",
    lastName: "",
    gender: "ชาย",
    birthDate: "2540-01-01",
    age: 29,
    idCard: "",
    phone: "",
    email: "",
    lineId: "",
    address: "",
    province: "ระยอง",
    educationLevel: "ปริญญาตรี",
    major: "",
    university: "",
    gpa: 3.00,
    gradYear: "2565",
    hasTeacherLicense: false,
    teacherLicenseNo: "",
    experienceYears: 0,
    experienceDetail: "",
    specialSkills: "",
    resumeUrl: "",
    resumeName: "",
    transcriptUrl: "",
    transcriptName: "",
    idCardDocUrl: "",
    idCardDocName: "",
    portfolioUrl: "",
    portfolioName: "",
    teacherLicenseDocUrl: "",
    teacherLicenseDocName: "",
    channel: (initialParams?.channel?.includes("line") || initialParams?.utm_source?.includes("line"))
      ? "LINE OA - ครู/บุคลากร"
      : (initialParams?.channel === "facebook" || initialParams?.utm_source === "facebook")
      ? "Facebook Messenger - ครู"
      : (initialParams?.channel || "Web Direct"),
  });

  // Fetch Positions & Admission Config
  useEffect(() => {
    fetchPositions();
    fetchAdmissionConfig();
  }, []);

  const fetchAdmissionConfig = async () => {
    try {
      const res = await fetch("/api/settings/admission");
      const data = await res.json();
      if (data.success && data.admissionConfig) {
        setAdmissionConfig(data.admissionConfig);
      }
    } catch (e) {
      console.error("Failed to load admission config:", e);
    }
  };

  const isRecruitmentOpen = admissionConfig ? (admissionConfig.teacherRecruitment?.isOpen ?? false) : false;

  const fetchPositions = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/teacher/positions");
      const data = await res.json();
      if (data.success && Array.isArray(data.positions)) {
        setPositions(data.positions);
        if (initialParams?.positionId) {
          const match = data.positions.find((p: TeacherPosition) => p.id === initialParams.positionId);
          if (match) {
            setSelectedPosition(match);
            setActiveTab("apply");
          }
        }
      }
    } catch (e) {
      console.error("Failed to load teacher positions:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPositionToApply = (pos: TeacherPosition) => {
    setSelectedPosition(pos);
    setForm(prev => ({
      ...prev,
      positionId: pos.id,
      positionTitle: pos.title,
      category: pos.category
    }));
    setActiveTab("apply");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRecruitmentOpen) {
      setErrorMsg("ระบบรับสมัครครูและบุคลากรทางการศึกษาปิดรับสมัครชั่วคราว จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ");
      return;
    }
    if (!form.firstName || !form.lastName || !form.idCard || !form.phone || !selectedPosition) {
      setErrorMsg("กรุณากรอกข้อมูลส่วนตัว เบอร์โทรศัพท์ และเลขบัตรประชาชนให้ครบถ้วน");
      return;
    }
    if (form.idCard.length !== 13) {
      setErrorMsg("เลขประจำตัวประชาชนต้องมี 13 หลัก");
      return;
    }

    try {
      setSubmitting(true);
      setErrorMsg(null);
      const payload = {
        ...form,
        positionId: selectedPosition.id,
        positionTitle: selectedPosition.title,
        category: selectedPosition.category
      };

      const res = await fetch("/api/teacher/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success && data.application) {
        setSuccessApp(data.application);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setErrorMsg(data.error || "เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง");
      }
    } catch (err: any) {
      setErrorMsg("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้: " + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Check Status Handler
  const handleCheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    try {
      setSearchLoading(true);
      setSearchError(null);
      setSearchResult(null);

      const res = await fetch("/api/teacher/applications");
      const data = await res.json();
      if (data.success && Array.isArray(data.applications)) {
        const q = searchQuery.trim().toLowerCase();
        const found = data.applications.find((a: TeacherApplication) =>
          a.appId.toLowerCase() === q ||
          a.idCard === q ||
          a.phone === q ||
          `${a.firstName} ${a.lastName}`.toLowerCase().includes(q)
        );

        if (found) {
          setSearchResult(found);
        } else {
          setSearchError("ไม่พบข้อมูลใบสมัครที่ตรงกับเงื่อนไขที่ระบุ กรุณาตรวจสอบเลขประจำตัวประชาชนหรือรหัสใบสมัคร");
        }
      }
    } catch (err: any) {
      setSearchError("เกิดข้อผิดพลาดในการค้นหา: " + err.message);
    } finally {
      setSearchLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Top Navigation Breadcrumb / Portal Header */}
        <div className="bg-gradient-to-r from-red-950 via-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-red-500/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-red-600/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative z-10">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-red-600 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-md">
                  HR & RECRUITMENT PORTAL
                </span>
                <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full">
                  ปีการศึกษา 2570
                </span>
                {isRecruitmentOpen ? (
                  <span className="bg-emerald-400 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                    🟢 เปิดรับสมัคร
                  </span>
                ) : (
                  <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
                    🔒 ปิดรับสมัครชั่วคราว
                  </span>
                )}
                <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-extrabold px-2.5 py-1 rounded-full">
                  จ้างเหมาบริการ ตามระเบียบพัสดุ การจัดซื้อจัดจ้างฯ
                </span>
                {form.channel === "LINE OA" && (
                  <span className="bg-emerald-500 text-slate-950 text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1">
                    💬 จาก LINE Official Account
                  </span>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2">
                <Briefcase className="w-8 h-8 text-amber-400 shrink-0" />
                ระบบรับสมัครครูและบุคลากรทางการศึกษา
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง เปิดรับสมัครบุคคลเพื่อจัดจ้างเป็นผู้ปฏิบัติงานในรูปแบบ<strong>จ้างเหมาบริการ ตามระเบียบพัสดุ การจัดซื้อจัดจ้างฯ</strong> ประจำปีการศึกษา 2570
              </p>
            </div>

            {/* Switch back to Student Admission Button */}
            <button
              onClick={() => onNavigate("home")}
              className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl flex items-center gap-2 transition cursor-pointer border border-white/20 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" /> สลับไป "ระบบรับสมัครนักเรียน (ปวช./ปวส.)"
            </button>
          </div>

          {/* Prominent Announcement Banner if recruitment is temporarily closed */}
          {!isRecruitmentOpen && (
            <div className="bg-amber-500/15 border border-amber-400/40 rounded-2xl p-4 sm:p-5 text-amber-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mt-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-bold text-lg shrink-0 shadow-md">
                  🔒
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                      ประกาศสำคัญ
                    </span>
                    <h4 className="font-black text-amber-300 text-sm sm:text-base">
                      {admissionConfig?.teacherRecruitment?.closedNoticeTitle || "ปิดระบบรับสมัครครูและบุคลากรทางการศึกษาชั่วคราว"}
                    </h4>
                  </div>
                  <p className="text-xs text-amber-200/90 leading-relaxed max-w-3xl">
                    {admissionConfig?.teacherRecruitment?.closedNoticeDetails || "ขณะนี้วิทยาลัยฯ ปิดรับสมัครชั่วคราว จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ ผู้ที่ยื่นใบสมัครไว้แล้วสามารถตรวจสอบผลการพิจารณาหรือพิมพ์เอกสารได้ที่แท็บ 'ตรวจสอบสถานะ'"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab("check")}
                className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow transition shrink-0 cursor-pointer flex items-center gap-1.5 self-start md:self-center"
              >
                <Search className="w-4 h-4" /> ตรวจสอบสถานะใบสมัคร
              </button>
            </div>
          )}

          {/* Sub Navigation Tabs */}
          <div className="flex flex-wrap gap-2 mt-6 pt-6 border-t border-white/10">
            <button
              onClick={() => { setActiveTab("positions"); setSuccessApp(null); }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                activeTab === "positions"
                  ? "bg-amber-400 text-slate-950 shadow-md"
                  : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Briefcase className="w-4 h-4" /> ตำแหน่งงาน ({positions.length})
            </button>

            <button
              onClick={() => {
                if (!selectedPosition && positions.length > 0) {
                  setSelectedPosition(positions[0]);
                }
                setActiveTab("apply");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                activeTab === "apply"
                  ? "bg-amber-400 text-slate-950 shadow-md"
                  : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <FileText className="w-4 h-4" /> กรอกใบสมัครออนไลน์
              {!isRecruitmentOpen && (
                <span className="bg-amber-400 text-slate-950 text-[9px] px-1.5 py-0.2 rounded-full font-black ml-1">
                  🔒 ปิดชั่วคราว
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab("check")}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition cursor-pointer ${
                activeTab === "check"
                  ? "bg-amber-400 text-slate-950 shadow-md"
                  : "bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Search className="w-4 h-4" /> ตรวจสอบสถานะ & พิมพ์ใบสมัคร
            </button>
          </div>
        </div>

        {/* TAB 1: POSITIONS LIST */}
        {activeTab === "positions" && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-red-600" />
                  ประกาศรับสมัครบุคลากร ประจำปีการศึกษา 2570
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  เลือกตำแหน่งที่ท่านสนใจเพื่อดูคุณสมบัติเฉพาะตำแหน่งและกรอกใบสมัครออนไลน์
                </p>
              </div>
            </div>

            {loading ? (
              <div className="p-12 text-center text-slate-400 font-bold">กำลังโหลดรายการตำแหน่ง...</div>
            ) : positions.length === 0 ? (
              <div className="p-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
                ยังไม่มีการเปิดรับสมัครตำแหน่งใหม่ในขณะนี้
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {positions.map((pos) => (
                  <div
                    key={pos.id}
                    className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md hover:border-red-500/40 transition flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-start gap-2">
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                          pos.category === "ครูผู้สอน"
                            ? "bg-red-100 text-red-800 border border-red-200"
                            : "bg-blue-100 text-blue-800 border border-blue-200"
                        }`}>
                          {pos.category}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                            รับ {pos.vacancies} อัตรา
                          </span>
                          {!isRecruitmentOpen && (
                            <span className="text-[10px] font-black text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 flex items-center gap-1">
                              🔒 ปิดรับสมัครชั่วคราว
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 className="text-base font-extrabold text-slate-900 leading-snug">
                        {pos.title}
                      </h4>

                      <div className="text-xs text-slate-600 space-y-1.5 pt-1">
                        <div className="flex items-start gap-2">
                          <GraduationCap className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <span><strong>วุฒิการศึกษา:</strong> {pos.degreeRequired}</span>
                        </div>
                        <div className="flex items-start gap-2">
                          <Award className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <span>
                            <strong>ใบประกอบวิชาชีพครู:</strong>{" "}
                            {pos.hasLicenseRequired
                              ? "จำเป็นต้องมีใบอนุญาตประกอบวิชาชีพครู"
                              : "หากมีจะได้รับการพิจารณาเป็นกรณีพิเศษ"}
                          </span>
                        </div>
                        {pos.salary && (
                          <div className="flex items-center gap-2 text-slate-500">
                            <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                            <span>อัตราเงินเดือน: {pos.salary}</span>
                          </div>
                        )}
                        {pos.description && (
                          <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-2">
                            {pos.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {isRecruitmentOpen ? (
                      <button
                        onClick={() => handleSelectPositionToApply(pos)}
                        className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md shadow-red-600/20"
                      >
                        สมัครตำแหน่งนี้ <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => setActiveTab("apply")}
                          className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer border border-slate-200"
                        >
                          <Lock className="w-3.5 h-3.5 text-amber-600" />
                          <span>ดูประกาศปิดรับสมัคร</span>
                        </button>
                        <button
                          onClick={() => setActiveTab("check")}
                          className="py-2.5 px-3.5 bg-red-50 hover:bg-red-100 text-red-700 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1 transition cursor-pointer border border-red-200"
                          title="ตรวจสอบสถานะสำหรับผู้สมัครเดิม"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>ตรวจสถานะ</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: APPLICATION FORM */}
        {activeTab === "apply" && (
          <div className="space-y-6">
            {successApp ? (
              <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-xl text-center space-y-6 animate-fade-in max-w-2xl mx-auto">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-10 h-10" />
                </div>

                <div className="space-y-2">
                  <span className="bg-emerald-600 text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full">
                    ส่งใบสมัครเรียบร้อยแล้ว
                  </span>
                  <h3 className="text-2xl font-black text-slate-900">
                    บันทึกข้อมูลการสมัครงานสำเร็จ
                  </h3>
                  <p className="text-xs text-slate-500">
                    วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ได้รับข้อมูลใบสมัครของท่านแล้ว
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-left space-y-2 font-medium text-xs text-slate-700">
                  <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                    <span className="text-slate-500">รหัสใบสมัครครู/บุคลากร:</span>
                    <span className="font-mono text-base font-extrabold text-red-600 bg-red-50 px-2.5 py-0.5 rounded border border-red-200">
                      {successApp.appId}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">ตำแหน่งที่สมัคร:</span>
                    <span className="font-bold text-slate-900">{successApp.positionTitle}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">ชื่อ-นามสกุล:</span>
                    <span className="font-bold text-slate-900">{successApp.title}{successApp.firstName} {successApp.lastName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">เบอร์โทรศัพท์:</span>
                    <span className="font-mono font-bold text-slate-900">{successApp.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">สถานะปัจจุบัน:</span>
                    <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full text-[11px] font-bold">
                      {successApp.status}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                  <button
                    onClick={() => window.print()}
                    className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-red-600/30"
                  >
                    <Printer className="w-4 h-4" /> พิมพ์หลักฐานการสมัคร
                  </button>
                  <button
                    onClick={() => {
                      setSuccessApp(null);
                      setActiveTab("positions");
                    }}
                    className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl transition cursor-pointer"
                  >
                    กลับสู่หน้ารายการตำแหน่ง
                  </button>
                </div>
              </div>
            ) : !isRecruitmentOpen ? (
              <div className="bg-white rounded-3xl p-8 sm:p-12 border-2 border-amber-300/80 shadow-xl max-w-3xl mx-auto space-y-8 animate-fade-in text-center">
                <div className="w-20 h-20 bg-amber-100 text-amber-800 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-amber-200">
                  <Lock className="w-10 h-10 stroke-[2.2]" />
                </div>

                <div className="space-y-3">
                  <span className="bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider px-3.5 py-1 rounded-full shadow-xs">
                    🔒 ปิดรับสมัครชั่วคราว
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {admissionConfig?.teacherRecruitment?.closedNoticeTitle || "ปิดระบบรับสมัครครูและบุคลากรทางการศึกษาชั่วคราว"}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                    {admissionConfig?.teacherRecruitment?.closedNoticeDetails || "ขณะนี้วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ได้ปิดรับการส่งใบสมัครใหม่ชั่วคราว เพื่อประมวลผลและคัดเลือกผู้สมัครในรอบปัจจุบัน จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ"}
                  </p>
                </div>

                {/* Helpful Options for Applicants */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left pt-2">
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 flex flex-col justify-between">
                    <div>
                      <span className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
                        <Search className="w-4 h-4 text-red-600" /> ตรวจสอบผล & พิมพ์ใบสมัครเดิม
                      </span>
                      <p className="text-xs text-slate-500 leading-relaxed mt-1">
                        ผู้สมัครที่ได้ส่งใบสมัครไว้แล้ว สามารถค้นหาด้วยเลขบัตรประชาชน 13 หลัก เพื่อดูผลและพิมพ์เอกสารได้ตลอดเวลา
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("check")}
                      className="w-full mt-3 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl transition cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                    >
                      <Search className="w-3.5 h-3.5" /> ตรวจสอบสถานะใบสมัคร
                    </button>
                  </div>

                  <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 flex flex-col justify-between">
                    <div>
                      <span className="font-extrabold text-xs text-slate-800 flex items-center gap-1.5">
                        <Phone className="w-4 h-4 text-emerald-600" /> ช่องทางติดต่อฝ่ายบุคคล
                      </span>
                      <p className="text-xs text-slate-500 leading-relaxed mt-1">
                        ติดต่อสอบถามข้อมูลการรับสมัคร หรือสอบถามรอบถัดไปผ่านช่องทางทางการของวิทยาลัยฯ
                      </p>
                      <div className="space-y-1.5 pt-2 text-xs">
                        <div className="font-bold text-slate-700 flex items-center gap-1">
                          📞 โทรศัพท์: <a href="tel:038026722" className="text-red-600 hover:underline">038-026-722</a>
                        </div>
                        <div className="font-bold text-slate-700 flex items-center gap-1">
                          💬 LINE OA: <a href="https://line.me/R/ti/p/@269upyoc" target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline">@269upyoc</a>
                        </div>
                      </div>
                    </div>
                    <a
                      href="https://line.me/R/ti/p/@269upyoc"
                      target="_blank"
                      rel="noreferrer"
                      className="w-full mt-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl transition cursor-pointer shadow-sm flex items-center justify-center gap-1.5 text-center"
                    >
                      <span>แอด LINE สอบถามเจ้าหน้าที่</span>
                    </a>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => setActiveTab("positions")}
                    className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    ← ดูรายการตำแหน่งงาน
                  </button>
                  <button
                    onClick={() => onNavigate("home")}
                    className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    🏛️ กลับสู่หน้าแรกวิทยาลัย
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
                <div>
                  <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-red-600" />
                    แบบฟอร์มสมัครงานออนไลน์ (ครูและบุคลากร)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    กรุณากรอกข้อมูลตามความเป็นจริงเพื่อประโยชน์ในการพิจารณาคัดเลือก
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    {errorMsg}
                  </div>
                )}

                {/* Section 1: Position Selection */}
                <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-3">
                  <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-red-600" /> ตำแหน่งที่ประสงค์จะสมัคร *
                  </label>
                  <select
                    value={selectedPosition?.id || ""}
                    onChange={(e) => {
                      const pos = positions.find(p => p.id === e.target.value);
                      if (pos) {
                        setSelectedPosition(pos);
                        setForm(prev => ({
                          ...prev,
                          positionId: pos.id,
                          positionTitle: pos.title,
                          category: pos.category
                        }));
                      }
                    }}
                    required
                    className="w-full text-xs font-bold p-3 border border-slate-200 rounded-xl bg-white focus:border-red-500 focus:outline-none"
                  >
                    <option value="">-- กรุณาเลือกตำแหน่งที่ต้องการสมัคร --</option>
                    {positions.map(p => (
                      <option key={p.id} value={p.id}>
                        [{p.category}] {p.title} (รับ {p.vacancies} อัตรา)
                      </option>
                    ))}
                  </select>

                  {selectedPosition && (
                    <div className="text-[11px] text-slate-600 bg-white p-3 rounded-xl border border-slate-200/80 space-y-1">
                      <p><strong>คุณสมบัติเฉพาะตำแหน่ง:</strong> {selectedPosition.degreeRequired}</p>
                      <p><strong>ใบอนุญาตประกอบวิชาชีพครู:</strong> {selectedPosition.hasLicenseRequired ? "จำเป็นต้องมี" : "ไม่บังคับ"}</p>
                    </div>
                  )}
                </div>

                {/* Section 2: Personal Info */}
                <div className="space-y-4">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider text-red-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                    <User className="w-4 h-4" /> 1. ข้อมูลส่วนตัวและช่องทางติดต่อ
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">คำนำหน้า *</label>
                      <select
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      >
                        <option value="นาย">นาย</option>
                        <option value="นาง">นาง</option>
                        <option value="นางสาว">นางสาว</option>
                        <option value="อาจารย์">อาจารย์</option>
                        <option value="ดร.">ดร.</option>
                      </select>
                    </div>

                    <div className="space-y-1 sm:col-span-1.5">
                      <label className="text-xs font-bold text-slate-700">ชื่อจริง *</label>
                      <input
                        type="text"
                        required
                        value={form.firstName}
                        onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                        placeholder="ชื่อจริง"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-1.5">
                      <label className="text-xs font-bold text-slate-700">นามสกุล *</label>
                      <input
                        type="text"
                        required
                        value={form.lastName}
                        onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                        placeholder="นามสกุล"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">เลขประจำตัวประชาชน (13 หลัก) *</label>
                      <input
                        type="text"
                        required
                        maxLength={13}
                        value={form.idCard}
                        onChange={(e) => setForm({ ...form, idCard: e.target.value.replace(/\D/g, "") })}
                        placeholder="เลข 13 หลัก"
                        className="w-full text-xs font-mono p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">เบอร์โทรศัพท์ติดต่อ *</label>
                      <input
                        type="tel"
                        required
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="เช่น 0812345678"
                        className="w-full text-xs font-mono p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">อีเมล (Email) *</label>
                      <input
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="เช่น name@gmail.com"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">LINE ID</label>
                      <input
                        type="text"
                        value={form.lineId}
                        onChange={(e) => setForm({ ...form, lineId: e.target.value })}
                        placeholder="LINE ID สำหรับติดต่อ"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-bold text-slate-700">ที่อยู่ปัจจุบันตามทะเบียนบ้าน / ติดต่อได้</label>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                        placeholder="บ้านเลขที่ หมู่ ซอย ถนน ตำบล อำเภอ จังหวัด"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Education & License */}
                <div className="space-y-4">
                  <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider text-red-700 flex items-center gap-1.5 border-b border-slate-100 pb-2">
                    <GraduationCap className="w-4 h-4" /> 2. วุฒิการศึกษาและใบประกอบวิชาชีพครู
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">ระดับการศึกษาสูงสุด *</label>
                      <select
                        value={form.educationLevel}
                        onChange={(e) => setForm({ ...form, educationLevel: e.target.value })}
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      >
                        <option value="ปริญญาตรี">ปริญญาตรี</option>
                        <option value="ปริญญาโท">ปริญญาโท</option>
                        <option value="ปริญญาเอก">ปริญญาเอก</option>
                        <option value="ปวส.">ปวส. (เฉพาะสายสนับสนุน)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">สาขาวิชาเอก (Major) *</label>
                      <input
                        type="text"
                        required
                        value={form.major}
                        onChange={(e) => setForm({ ...form, major: e.target.value })}
                        placeholder="เช่น วิศวกรรมเครื่องกล, คอมพิวเตอร์ศึกษา"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">สถาบันการศึกษาที่สำเร็จ *</label>
                      <input
                        type="text"
                        required
                        value={form.university}
                        onChange={(e) => setForm({ ...form, university: e.target.value })}
                        placeholder="ชื่อมหาวิทยาลัย / สถาบัน"
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">ผลการเรียนเฉลี่ยสะสม (GPA)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="4.00"
                        value={form.gpa}
                        onChange={(e) => setForm({ ...form, gpa: parseFloat(e.target.value) || 0 })}
                        className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700">ใบอนุญาตประกอบวิชาชีพครู</label>
                      <div className="flex items-center gap-4 pt-2">
                        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="radio"
                            checked={form.hasTeacherLicense === true}
                            onChange={() => setForm({ ...form, hasTeacherLicense: true })}
                          />
                          มีใบอนุญาต
                        </label>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="radio"
                            checked={form.hasTeacherLicense === false}
                            onChange={() => setForm({ ...form, hasTeacherLicense: false })}
                          />
                          ไม่มี / อยู่ระหว่างดำเนินการ
                        </label>
                      </div>
                    </div>

                    {form.hasTeacherLicense && (
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">เลขที่ใบอนุญาตประกอบวิชาชีพ</label>
                        <input
                          type="text"
                          value={form.teacherLicenseNo}
                          onChange={(e) => setForm({ ...form, teacherLicenseNo: e.target.value })}
                          placeholder="ระบุเลขที่ใบอนุญาต"
                          className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Section 4: Experience */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700">ประสบการณ์ทำงานหรือการสอน (ถ้ามี)</label>
                  <textarea
                    rows={3}
                    value={form.experienceDetail}
                    onChange={(e) => setForm({ ...form, experienceDetail: e.target.value })}
                    placeholder="ระบุประวัติการทำงาน การฝึกสอน หรือผลงานที่ผ่านมาโดยสรุป..."
                    className="w-full text-xs p-3 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                  />
                </div>

                {/* Submit Action */}
                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-4">
                  <p className="text-[11px] text-slate-400">
                    * ข้อมูลของท่านจะถูกเก็บรักษาตามนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ของวิทยาลัยฯ
                  </p>

                  <div className="flex gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setActiveTab("positions")}
                      className="w-full sm:w-auto px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full sm:w-auto px-8 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl transition cursor-pointer shadow-lg shadow-red-600/30 flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {submitting ? "กำลังบันทึกใบสมัคร..." : "ยืนยันส่งใบสมัครงาน"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 3: CHECK APPLICATION STATUS */}
        {activeTab === "check" && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
            <div>
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Search className="w-5 h-5 text-red-600" />
                ตรวจสอบสถานะการสมัครงาน (ครูและบุคลากร)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                กรอกเลขประจำตัวประชาชน 13 หลัก หรือรหัสใบสมัคร (เช่น TRCT-T2570-001) เพื่อดูผลการพิจารณา
              </p>
            </div>

            <form onSubmit={handleCheckStatus} className="flex gap-2 max-w-xl">
              <input
                type="text"
                required
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="กรอกเลขประจำตัวประชาชน 13 หลัก หรือ รหัสใบสมัคร"
                className="flex-grow text-xs font-bold p-3 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={searchLoading}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Search className="w-4 h-4" />
                {searchLoading ? "กำลังค้นหา..." : "ตรวจสอบ"}
              </button>
            </form>

            {searchError && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {searchError}
              </div>
            )}

            {searchResult && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4 animate-fade-in max-w-2xl">
                <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                  <div>
                    <span className="text-[10px] bg-red-600 text-white px-2.5 py-0.5 rounded-full font-bold">
                      {searchResult.appId}
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900 mt-1">
                      {searchResult.title}{searchResult.firstName} {searchResult.lastName}
                    </h4>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-black ${
                    searchResult.status === "ผ่านการคัดเลือก (ตัวจริง)" ? "bg-emerald-100 text-emerald-800 border border-emerald-300" :
                    searchResult.status === "มีสิทธิ์สอบสัมภาษณ์" ? "bg-blue-100 text-blue-800 border border-blue-300" :
                    searchResult.status === "ไม่ผ่านการพิจารณา" ? "bg-red-100 text-red-800" :
                    "bg-amber-100 text-amber-900 border border-amber-300"
                  }`}>
                    {searchResult.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs text-slate-600 font-medium">
                  <div>
                    <span className="text-slate-400 block">ตำแหน่งที่สมัคร:</span>
                    <strong className="text-slate-900">{searchResult.positionTitle}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">วันที่สมัคร:</span>
                    <strong className="text-slate-900">
                      {new Date(searchResult.createdAt).toLocaleDateString("th-TH")}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">วุฒิการศึกษา:</span>
                    <span className="text-slate-900">{searchResult.educationLevel} สาขา {searchResult.major}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">เบอร์โทรศัพท์:</span>
                    <span className="text-slate-900 font-mono">{searchResult.phone}</span>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสมัครนี้
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
