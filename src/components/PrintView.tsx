import React, { useEffect, useState } from "react";
import { Printer, ArrowLeft, Loader, Square } from "lucide-react";
import { Registration, formatThaiBirthDateFull, getPersistentAppUrl } from "../types";
import { PAO_LOGO_URL, COLLEGE_LOGO_URL, GDRIVE_DIRECT_URL, paoLogoSvgDataUri, collegeLogoSvgDataUri } from "../assets/logos";
import { fetchRegistrationByIdFromFirestore } from "../lib/firebase";

interface PrintViewProps {
  appId: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

export default function PrintView({ appId, onNavigate }: PrintViewProps) {
  const [data, setData] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [officerName, setOfficerName] = useState(() => {
    try {
      return localStorage.getItem("officer_name") || "";
    } catch {
      return "";
    }
  });
  const [emailCopyTarget, setEmailCopyTarget] = useState("");
  const [sendingEmailCopy, setSendingEmailCopy] = useState(false);
  const [emailCopyStatus, setEmailCopyStatus] = useState<{ text: string; previewUrl?: string } | null>(null);

  useEffect(() => {
    let targetAppId = appId;
    if (!targetAppId) {
      try {
        const saved = localStorage.getItem("trct_applicant_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.appId) targetAppId = parsed.appId;
        }
      } catch (e) {
        console.error(e);
      }
    }

    if (!targetAppId || targetAppId === "blank") {
      const blankData: Registration = {
        appId: "TRCT-XXXXX",
        academicYear: "2570",
        round: "...................................................",
        level: "...................................................",
        department: "...................................................",
        deptCode: ".......",
        createdAt: new Date().toISOString(),
        title: "",
        firstName: "",
        lastName: "",
        gender: "",
        birthDate: "",
        age: 0,
        idCard: "",
        phone: "",
        gpa: 0,
        prevSchool: "",
        status: "รอตรวจสอบ",
        photoUrl: ""
      };
      setData(blankData);
      setLoading(false);
      return;
    }

    fetch(`/api/registrations/${targetAppId}`)
      .then(async (res) => {
        if (!res.ok) {
          // Fallback to Google Cloud Firestore
          const firestoreReg = await fetchRegistrationByIdFromFirestore(targetAppId);
          if (firestoreReg) return firestoreReg;
          throw new Error("ไม่พบข้อมูลผู้สมัครที่ระบุ");
        }
        return res.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch(async (err) => {
        try {
          const firestoreReg = await fetchRegistrationByIdFromFirestore(targetAppId);
          if (firestoreReg) {
            setData(firestoreReg);
            setLoading(false);
            return;
          }
        } catch {
          // ignore
        }
        setError(err.message);
        setLoading(false);
      });
  }, [appId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader className="w-10 h-10 animate-spin text-red-600" />
        <p className="text-slate-500 font-bold">กำลังโหลดข้อมูลใบสมัคร...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto p-8 text-center bg-white rounded-2xl shadow-sm border border-slate-100 my-10 space-y-4">
        <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto">
          ⚠️
        </div>
        <h4 className="font-extrabold text-slate-900">ไม่พบข้อมูลใบสมัคร</h4>
        <p className="text-sm text-slate-500">{error || "กรุณาตรวจสอบเลขที่ใบสมัครใหม่อีกครั้ง"}</p>
        <button
          onClick={() => onNavigate("home")}
          className="px-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
        >
          กลับหน้าหลัก
        </button>
      </div>
    );
  }

  const handlePrint = () => {
    window.print();
  };

  const handleSendCopyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !data.appId || data.appId === "TRCT-XXXXX") return;
    setSendingEmailCopy(true);
    setEmailCopyStatus(null);
    try {
      const targetEmail = (emailCopyTarget || data.email || "").trim();
      const res = await fetch(`/api/registrations/${encodeURIComponent(data.appId)}/resend-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "confirmation",
          targetEmail: targetEmail.includes("@") ? targetEmail : undefined,
          sendToCollege: true,
        }),
      });
      const result = await res.json();
      if (res.ok && result.success) {
        if (result.registration) {
          setData(result.registration);
        }
        setEmailCopyStatus({
          text: `✅ ${result.message}`,
          previewUrl: result.emailResult?.applicantPreviewUrl || result.emailResult?.previewUrl || undefined,
        });
      } else {
        setEmailCopyStatus({ text: `❌ ${result.error || "ไม่สามารถส่งสำเนาอีเมลได้"}` });
      }
    } catch (err: any) {
      setEmailCopyStatus({ text: "❌ เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" });
    } finally {
      setSendingEmailCopy(false);
    }
  };

  const isBlank = appId === "blank";

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-4">
      {/* Dynamic CSS Print Calibration for perfect A4 page fit */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 2mm 3mm 2mm 3mm;
          }
          body {
            background: white !important;
            color: black !important;
            font-size: 9.5pt !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print, .print\\:hidden {
            display: none !important;
          }
          #printable_form {
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            box-shadow: none !important;
            width: 100% !important;
            max-width: 100% !important;
          }
        }
      `}</style>

      {/* Action panel - hidden during print */}
      <div className="print:hidden bg-slate-900 text-white rounded-2xl p-6 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate("home")}
              className="p-2 hover:bg-slate-800 text-white rounded-lg transition"
              title="กลับ"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h4 className="font-extrabold text-white text-base">
                {isBlank ? "📄 พิมพ์แบบฟอร์มใบสมัครเปล่า (สำหรับเขียนกรอกด้วยมือ)" : "ใบสมัครออนไลน์อย่างเป็นทางการ"}
              </h4>
              <p className="text-slate-400 text-xs">
                {isBlank ? "พิมพ์ลงบนกระดาษ A4 เพื่อใช้เขียนกรอกข้อมูลส่งในแบบออฟไลน์ด้วยมือ" : `เลขที่ใบสมัคร: ${data.appId}`}
              </p>
            </div>
          </div>

          <div className="flex gap-3 w-full sm:w-auto">
            <button
              onClick={() => onNavigate("home")}
              className="flex-1 sm:flex-none px-5 py-2.5 bg-slate-800 hover:bg-slate-700 font-bold text-sm rounded-xl border border-slate-700 transition cursor-pointer text-center text-white"
            >
              กลับหน้าหลัก
            </button>
            <button
              onClick={handlePrint}
              className="flex-1 sm:flex-none px-6 py-2.5 bg-red-600 hover:bg-red-700 font-extrabold text-sm rounded-xl shadow-lg shadow-red-600/20 transition cursor-pointer flex items-center justify-center gap-2 text-white"
            >
              <Printer className="w-4 h-4" /> 🖨️ {isBlank ? "พิมพ์แบบฟอร์มเปล่า" : "พิมพ์ใบสมัครตอนนี้"}
            </button>
          </div>
        </div>

        {/* Dynamic Officer Name Input Tool & Email Copy Sender */}
        {!isBlank && (
          <div className="border-t border-slate-800 pt-4 space-y-4">
            <form onSubmit={handleSendCopyEmail} className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
                  📧 ส่งสำเนาใบสมัครเข้าอีเมลผู้สมัคร & อีเมลวิทยาลัยฯ
                </div>
                <p className="text-[11px] text-slate-300">
                  ระบุอีเมลของผู้สมัครเพื่อรับสำเนาใบสมัครออนไลน์พร้อมส่งแจ้งเตือนเข้าอีเมลฝ่ายรับสมัครของวิทยาลัยฯ
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 flex-1 max-w-md">
                <input
                  type="email"
                  value={emailCopyTarget || data.email || ""}
                  onChange={(e) => setEmailCopyTarget(e.target.value)}
                  placeholder="ระบุอีเมลผู้สมัคร (เช่น student@gmail.com)"
                  className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3.5 py-2 text-xs text-white focus:border-amber-400 focus:outline-none placeholder-slate-500 font-medium"
                />
                <button
                  type="submit"
                  disabled={sendingEmailCopy}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl transition cursor-pointer shrink-0 disabled:opacity-50"
                >
                  {sendingEmailCopy ? "กำลังส่งสำเนา..." : "📨 ส่งสำเนาใบสมัคร"}
                </button>
              </div>
            </form>
            {emailCopyStatus && (
              <div className="bg-slate-800 border border-emerald-500/40 rounded-xl px-4 py-2.5 text-xs text-emerald-300 font-bold flex flex-wrap items-center justify-between gap-2">
                <span>{emailCopyStatus.text}</span>
                {emailCopyStatus.previewUrl && (
                  <a
                    href={emailCopyStatus.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-300 hover:text-amber-200 underline font-extrabold"
                  >
                    🔗 เปิดดูตัวอย่างอีเมลสำเนาใบสมัครที่ส่ง
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">✍️ ตั้งค่าชื่อเจ้าหน้าที่ล่วงหน้า (ระบุเพื่อแสดงในใบสมัคร)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={officerName}
                    onChange={(e) => {
                      setOfficerName(e.target.value);
                      localStorage.setItem("officer_name", e.target.value);
                    }}
                    placeholder="ระบุชื่อเจ้าหน้าที่ผู้ตรวจเอกสาร เช่น นางสาวสมศรี มีดี"
                    className="flex-1 rounded-xl bg-slate-800 border border-slate-700 px-4 py-2 text-sm text-white focus:border-red-500 focus:outline-none placeholder-slate-500 font-medium"
                  />
                  {officerName && (
                    <button
                      onClick={() => {
                        setOfficerName("");
                        localStorage.removeItem("officer_name");
                      }}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-bold transition text-white"
                    >
                      ล้างข้อมูล
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                💡 <span className="text-slate-200 font-bold">ข้อมูลนี้จะบันทึกในบราวเซอร์ของคุณโดยอัตโนมัติ</span> ไม่จำเป็นต้องกรอกใหม่ในครั้งถัดไป
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Official Government style Printable Document (Calibrated for single page A4) */}
      <div className="bg-white border border-slate-300 shadow-lg p-6 sm:p-8 rounded-none max-w-[210mm] mx-auto text-black print:border-none print:shadow-none print:p-0 leading-tight text-xs" id="printable_form">
        {/* Document Header */}
        <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3 mb-3">
          <div className="space-y-1.5 flex-1 pr-3">
            <div className="flex items-center gap-2.5">
              <img
                src={COLLEGE_LOGO_URL}
                alt="วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง"
                className="w-11 h-11 rounded-full border border-slate-300 object-cover bg-white shrink-0"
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
              <div>
                <h3 className="text-sm font-black tracking-tight leading-tight">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h3>
                <h4 className="text-[11px] font-bold text-slate-700">สังกัดองค์การบริหารส่วนจังหวัดระยอง</h4>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 font-bold pt-0.5">
              {isBlank ? "ใบสมัครเข้าเรียน (พิมพ์เพื่อกรอกข้อมูลด้วยมือ)" : "ใบสมัครเข้าเรียนออนไลน์"} ปีการศึกษา {data.academicYear} | สถานะ: <span className="text-red-700 font-extrabold">{isBlank ? "เอกสารกรอกมือ" : data.status}</span>
            </p>

            {/* Dynamic QR Code scanner */}
            <div className="flex gap-2 items-center mt-1 p-1.5 bg-slate-50 border border-slate-200 rounded-lg w-fit">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(
                  getPersistentAppUrl() + window.location.pathname + (isBlank ? "?page=register" : `?page=print&appId=${data.appId}`)
                )}`}
                alt="QR Code"
                className="w-10 h-10 border border-slate-300 bg-white p-0.5 rounded"
              />
              <div className="space-y-0">
                <p className="text-[9px] font-black text-slate-800 tracking-tight">{isBlank ? "สแกนสมัครออนไลน์" : "สแกนตรวจสถานะ"}</p>
                <p className="text-[8px] text-slate-500">{isBlank ? "แสกนสมัครง่ายทางมือถือ" : "สแกนตรวจสอบข้อมูล"}</p>
              </div>
            </div>
          </div>

          <div className="space-y-1 text-right shrink-0">
            <div className="inline-block border border-slate-400 bg-slate-50 px-2.5 py-1 text-center rounded-md">
              <span className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block leading-none">เลขที่ใบสมัคร</span>
              <span className="text-xs font-black tracking-tight text-slate-900 font-mono" id="print_app_id">{isBlank ? "........................." : data.appId}</span>
            </div>
            
            {/* Applicant Photo Box (1.5 inch photo requirement - tight height) */}
            <div className="w-18 h-22 border-2 border-dashed border-slate-400 rounded overflow-hidden flex items-center justify-center mx-auto bg-slate-50 relative mt-0.5">
              {data.photoUrl ? (
                <img
                  src={data.photoUrl}
                  alt="รูปถ่ายผู้สมัคร 1.5 นิ้ว"
                  className="w-full h-full object-cover block"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : null}
              {(!data.photoUrl) && (
                <div className="text-center p-0.5 text-[8.5px] text-slate-600 font-bold leading-tight">
                  รูปถ่าย 1.5 นิ้ว<br />
                  จำนวน 1 รูป<br />
                  <span className="text-[7.5px] font-normal text-slate-400">(ติดที่นี่)</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 1: Applied Program */}
        <div className="space-y-1 mb-2">
          <h5 className="font-extrabold text-xs border-b border-slate-800 pb-0.5 text-slate-900">1. ข้อมูลหลักสูตรที่สมัครเข้าเรียน</h5>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
            <div><span className="font-bold">รอบที่รับสมัคร:</span> {isBlank ? "..................................................." : data.round}</div>
            <div><span className="font-bold">ปีการศึกษา:</span> {isBlank ? "..................................................." : data.academicYear}</div>
            <div><span className="font-bold">ระดับการศึกษา:</span> {isBlank ? "[  ] ปวช.     [  ] ปวส." : data.level}</div>
            <div><span className="font-bold">สาขาวิชาหลัก:</span> {isBlank ? "..................................................." : `${data.department} (รหัส: ${data.deptCode})`}</div>
          </div>
        </div>

        {/* Section 2: Student Personal Info */}
        <div className="space-y-1 mb-2">
          <h5 className="font-extrabold text-xs border-b border-slate-800 pb-0.5 text-slate-900">2. ข้อมูลส่วนตัวผู้สมัคร</h5>
          <div className="grid grid-cols-3 gap-y-1 gap-x-3 border border-slate-200 p-2 rounded-lg bg-slate-50/20 text-[11px]">
            <div className="col-span-2 flex items-baseline gap-1">
              <span className="font-bold text-slate-800 shrink-0">ชื่อ - นามสกุล (ไทย):</span>{" "}
              <span className="font-extrabold text-slate-900 whitespace-nowrap break-keep">
                {isBlank ? "[  ] นาย   [  ] นางสาว   [  ] อื่นๆ ............................................" : `${data.title}${data.firstName} ${data.lastName}`}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-800">เพศ:</span>{" "}
              {isBlank ? "[  ] ชาย     [  ] หญิง" : data.gender}
            </div>
            
            <div className="col-span-2 flex items-baseline gap-1">
              <span className="font-bold text-slate-800 shrink-0">ชื่อ - นามสกุล (อังกฤษ):</span>{" "}
              <span className="font-bold text-slate-800 whitespace-nowrap break-keep">
                {isBlank ? "..........................................................................................." : `${data.firstNameEn || "-"} ${data.lastNameEn || "-"}`}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-800">เลขบัตรประชาชน:</span>{" "}
              {isBlank ? "..................................................." : <span className="font-mono font-bold whitespace-nowrap">{data.idCard}</span>}
            </div>

            <div>
              <span className="font-bold text-slate-800">วัน/เดือน/ปีเกิด:</span>{" "}
              {isBlank ? "........ / ............ / ............." : formatThaiBirthDateFull(data.birthDate)}
            </div>
            <div>
              <span className="font-bold text-slate-800">อายุ:</span>{" "}
              {isBlank ? "..............." : data.age} ปี
            </div>
            <div>
              <span className="font-bold text-slate-800">กรุ๊ปเลือด:</span>{" "}
              {isBlank ? "[ ]A  [ ]B  [ ]O  [ ]AB" : (data.bloodGroup || "O")}
            </div>

            <div>
              <span className="font-bold text-slate-800">สัญชาติ/เชื้อชาติ:</span>{" "}
              {isBlank ? "............. / ............." : `${data.nationality || "ไทย"} / ${data.ethnicity || "ไทย"}`}
            </div>
            <div>
              <span className="font-bold text-slate-800">ศาสนา:</span>{" "}
              {isBlank ? "..........................." : (data.religion || "พุทธ")}
            </div>
            <div>
              <span className="font-bold text-slate-800">ส่วนสูง/น้ำหนัก:</span>{" "}
              {isBlank ? "........ ซม. / ........ กก." : `${data.height || "-"} ซม. / ${data.weight || "-"} กก.`}
            </div>

            <div className="col-span-2">
              <span className="font-bold text-slate-800">โรคประจำตัว:</span>{" "}
              {isBlank ? "..........................................................................................." : (data.disability || "ไม่มี")}
            </div>
            <div>
              <span className="font-bold text-slate-800">เบอร์โทรศัพท์:</span>{" "}
              {isBlank ? "..................................................." : <span className="font-bold text-red-700 font-mono">{data.phone}</span>}
            </div>

            <div className="col-span-3 border-t border-slate-200 pt-1 mt-0.5">
              <span className="font-bold text-slate-800">ที่อยู่ตามทะเบียนบ้าน:</span>{" "}
              {isBlank ? (
                <span>บ้านเลขที่ .......... หมู่ .......... ซอย ......................... ถนน ......................... ตำบล ......................... อำเภอ ......................... จังหวัด ......................... รหัสไปรษณีย์ ................</span>
              ) : (
                `${data.addressNo} ${data.moo && `หมู่ ${data.moo}`} ${data.soi && `ซอย ${data.soi}`} ${data.road && `ถนน ${data.road}`} ตำบล${data.subdistrict} อำเภอ${data.district} จังหวัด${data.province} ${data.zipcode}`
              )}
            </div>
          </div>
        </div>

        {/* Section 3: Educational History */}
        <div className="space-y-1 mb-2.5">
          <h5 className="font-extrabold text-xs border-b border-slate-800 pb-0.5 text-slate-900">3. ประวัติการศึกษาเดิม</h5>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
            <div>
              <span className="font-bold">สถานศึกษาเดิม:</span>{" "}
              {isBlank ? "................................................................................" : `${data.prevSchool} (จ.${data.prevSchoolProvince || "-"})`}
            </div>
            <div>
              <span className="font-bold">วุฒิการศึกษาเดิม:</span>{" "}
              {isBlank ? "[  ] ม.3     [  ] ปวช.     [  ] อื่นๆ ..........................." : data.eduLevel}
            </div>
            <div>
              <span className="font-bold">สาขา/แผนการเรียน:</span>{" "}
              {isBlank ? "................................................................................" : (data.prevMajor || "ทั่วไป")}
            </div>
            <div>
              <span className="font-bold">เกรดเฉลี่ยสะสม (GPAX):</span>{" "}
              {isBlank ? "........................................" : <span className="font-extrabold text-red-700 underline">{data.gpa}</span>}
            </div>
          </div>
        </div>

        {/* Section 4: Family Details */}
        <div className="space-y-1 mb-2">
          <h5 className="font-extrabold text-xs border-b border-slate-800 pb-0.5 text-slate-900">4. ข้อมูลครอบครัวและผู้ปกครอง</h5>
          <div className="grid grid-cols-2 gap-y-1 gap-x-4 text-[11px]">
            <div>
              <span className="font-bold">บิดา:</span>{" "}
              <span className="whitespace-nowrap break-keep">{isBlank ? "................................................................................" : (data.fatherName || "ไม่ได้ระบุ")}</span>
            </div>
            <div>
              <span className="font-bold">เบอร์โทรบิดา:</span>{" "}
              {isBlank ? "................................................................................" : (data.fatherPhone || "-")}
            </div>
            <div>
              <span className="font-bold">มารดา:</span>{" "}
              <span className="whitespace-nowrap break-keep">{isBlank ? "................................................................................" : (data.motherName || "ไม่ได้ระบุ")}</span>
            </div>
            <div>
              <span className="font-bold">เบอร์โทรมารดา:</span>{" "}
              {isBlank ? "................................................................................" : (data.motherPhone || "-")}
            </div>
            <div>
              <span className="font-bold">ผู้ปกครองปัจจุบัน:</span>{" "}
              <span className="whitespace-nowrap break-keep">{isBlank ? "................................................................................" : `${data.guardianName || `${data.title}${data.firstName} ${data.lastName}`} (${data.guardianRelation || "ตนเอง"})`}</span>
            </div>
            <div>
              <span className="font-bold">เบอร์โทรผู้ปกครอง:</span>{" "}
              {isBlank ? "................................................................................" : (data.guardianPhone || data.phone)}
            </div>
          </div>
        </div>

        {/* Signatures Panel */}
        <div className="grid grid-cols-2 gap-6 border-t border-slate-300 pt-2.5 mb-2.5 text-[11px]">
          <div className="text-center space-y-5 py-1">
            <p className="font-semibold">ขอรับรองว่าข้อมูลข้างต้นเป็นความจริงทุกประการ</p>
            <div className="space-y-0.5">
              <p>ลงชื่อ................................................................. ผู้สมัครเรียน</p>
              <p className="whitespace-nowrap break-keep">( {isBlank ? "................................................................." : `${data.title}${data.firstName} ${data.lastName}`} )</p>
              <p>วันที่............/................../................</p>
            </div>
          </div>

          <div className="text-center space-y-5 py-1">
            <p className="font-semibold">อนุญาตให้ผู้สมัครเข้าศึกษาตามหลักสูตรข้างต้น</p>
            <div className="space-y-0.5">
              <p>ลงชื่อ................................................................. ผู้ปกครอง</p>
              <p className="whitespace-nowrap break-keep">( {isBlank ? "................................................................." : (data.guardianName || "...................................................")} )</p>
              <p>วันที่............/................../................</p>
            </div>
          </div>
        </div>

        {/* Official Use checklist */}
        <div className="border border-slate-400 bg-slate-50/80 p-2.5 rounded text-[10px] space-y-1.5">
          <h6 className="font-extrabold text-[11px] text-slate-900 text-center border-b border-slate-300 pb-1">สำหรับเจ้าหน้าที่ฝ่ายรับสมัครและลงทะเบียนเรียน</h6>
          
          {data?.isPendingDocuments && (
            <div className="bg-amber-100 border border-amber-300 p-2 rounded text-[10px] text-amber-950 font-bold flex items-center justify-between">
              <span>⏳ ผู้สมัครยื่นคำขอสมัครแบบ "รอเอกสาร" (นำส่งเอกสารเพิ่มเติมภายหลังในวันสัมภาษณ์/รายงานตัว)</span>
              {data.pendingDocReason && <span className="font-normal italic">เหตุผล: {data.pendingDocReason}</span>}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="space-y-1">
              <p className="font-bold text-slate-800">🔍 ตรวจสอบเอกสารหลักฐานประกอบการสมัคร:</p>
              <div className="grid grid-cols-1 gap-0.5 text-[9.5px]">
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 1. สำเนาบัตรประชาชน (ผู้สมัคร)</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 2. สำเนาทะเบียนบ้าน (ผู้สมัคร + ผู้ปกครอง)</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 3. ระเบียนแสดงผลการเรียน (ปพ.1)</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 4. หนังสือรับรองความประพฤติ / ใบเกียรติบัตร</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 5. หลักฐานผลงานด้านกีฬา / ผู้มีความสามารถพิเศษ (ถ้ามี)</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 6. สำเนาบัตรประชาชนผู้ปกครอง</label>
                <label className="flex items-center gap-1"><Square className="w-3 h-3 text-slate-500" /> 7. รูปถ่ายขนาด 1.5 นิ้ว จำนวน 1 รูป</label>
              </div>
            </div>

            <div className="space-y-2 text-center border-l border-slate-300 pl-3 flex flex-col justify-between">
              <div>
                <p className="font-bold text-slate-800 mb-1">✍️ ผลการตรวจสอบคุณสมบัติขั้นแรก:</p>
                <div className="flex justify-center gap-4 text-[10px]">
                  <label className="flex items-center gap-1 font-bold"><Square className="w-3 h-3" /> ผ่านคุณสมบัติ</label>
                  <label className="flex items-center gap-1 font-bold"><Square className="w-3 h-3" /> ไม่ผ่านคุณสมบัติ</label>
                </div>
              </div>
              <div className="space-y-0.5">
                <p>ลงชื่อ................................................................ เจ้าหน้าที่ผู้ตรวจ</p>
                <p className="font-bold text-slate-900">
                  ( {officerName ? officerName : "................................................................."} )
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
