import React, { useState } from "react";
import { 
  BookOpen, Users, Clock, AlertTriangle, CheckCircle2, 
  ChevronRight, ShieldAlert, FileText, ArrowRight, BookMarked,
  Info, Sparkles, MessageSquare, Database, Check, ListChecks
} from "lucide-react";

interface HelpViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

export default function HelpView({ onNavigate }: HelpViewProps) {
  const [activeTab, setActiveTab] = useState<"student" | "admin" | "quota" | "deadlines">("student");

  // Mock deadline countdowns based on current date: 2026-07-01
  const deadlines = [
    {
      round: "รอบโควตา (Quota)",
      date: "3 ส.ค. – 2 ต.ค. 69",
      status: "closed",
      message: "🔒 ปิดรับสมัครรอบโควตาไว้ชั่วคราวแล้ว (สิ้นสุดรับสมัครเมื่อ 2 ต.ค. 69)",
      color: "text-slate-400 bg-slate-100",
      alertType: "neutral"
    },
    {
      round: "รอบทั่วไป (General)",
      date: "2 พ.ย. 69 – 28 กุมภาพันธ์ 2570",
      status: "open",
      daysLeft: 132,
      message: "🟢 กำลังเปิดรับสมัครออนไลน์รอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70) - กรุณากรอกแบบฟอร์มเพื่อรักษาสิทธิ์ของท่าน",
      color: "text-emerald-700 bg-emerald-50 border border-emerald-100/80 animate-pulse",
      alertType: "success"
    },
    {
      round: "รอบที่ 2 (มูลนิธิ อบจ.ระยอง)",
      date: "30 เมษายน 2570",
      status: "incoming",
      daysLeft: 303,
      message: "รอบเสริมพิเศษสำหรับผู้ขอรับทุนการศึกษา อบจ. จะเปิดหลังจากจบรอบทั่วไป",
      color: "text-purple-700 bg-purple-50 border border-purple-100/80",
      alertType: "info"
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8" id="help_view">
      {/* 1. Header Banner */}
      <div className="bg-gradient-to-r from-red-800 to-slate-900 rounded-3xl p-8 sm:p-10 text-white shadow-xl relative overflow-hidden border border-yellow-500/20">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:3rem_3rem] opacity-30"></div>
        <div className="relative max-w-3xl space-y-3">
          <span className="px-3 py-1 bg-yellow-500/20 text-yellow-300 rounded-full text-xs font-black tracking-wide uppercase border border-yellow-500/30">
            💡 ศูนย์ช่วยเหลือและแนะนำการใช้งาน
          </span>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
            คู่มือการใช้งานระบบรับสมัครเรียนออนไลน์
          </h2>
          <p className="text-slate-300 text-sm sm:text-base font-medium leading-relaxed">
            รวบรวมข้อมูลสำหรับนักเรียนผู้สมัครเรียนแนะแนวการกรอกข้อมูล และคู่มือการทำงานของเจ้าหน้าที่ผู้ดูแลระบบ (Admin) พร้อมบริการแจ้งเตือนการหมดเขตรับสมัครอย่างใกล้ชิด
          </p>
        </div>
      </div>

      {/* 2. Horizontal Tab Bar */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab("student")}
          className={`px-5 py-3 text-sm font-black rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "student"
              ? "bg-red-50 text-red-700 border-t-2 border-red-600 font-extrabold"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          📖 คู่มือสำหรับนักเรียน (ผู้สมัคร)
        </button>
        <button
          onClick={() => setActiveTab("admin")}
          className={`px-5 py-3 text-sm font-black rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "admin"
              ? "bg-red-50 text-red-700 border-t-2 border-red-600 font-extrabold"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <Users className="w-4 h-4" />
          👥 คู่มือเจ้าหน้าที่ / มอบหมายงาน (Admin Manual)
        </button>
        <button
          onClick={() => setActiveTab("quota")}
          className={`px-5 py-3 text-sm font-black rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "quota"
              ? "bg-red-50 text-red-700 border-t-2 border-red-600 font-extrabold"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <BookMarked className="w-4 h-4" />
          📊 จัดสรรโควตาแต่ละสถานศึกษา & เกณฑ์ GPA
        </button>
        <button
          onClick={() => setActiveTab("deadlines")}
          className={`px-5 py-3 text-sm font-black rounded-t-xl transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            activeTab === "deadlines"
              ? "bg-red-50 text-red-700 border-t-2 border-red-600 font-extrabold"
              : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          }`}
        >
          <Clock className="w-4 h-4" />
          ⚠️ กำหนดการหมดเขต & แจ้งเตือนสิทธิ์
        </button>
      </div>

      {/* 3. Main Help Content panels */}
      <div className="bg-white rounded-2xl border border-slate-100 p-6 sm:p-8 shadow-sm">
        
        {/* TAB A: STUDENT MANUAL */}
        {activeTab === "student" && (
          <div className="space-y-8 animate-fade-in" id="student_guide">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <span className="text-2xl">🎓</span> ขั้นตอนและคู่มือการสมัครเรียนของนักเรียน
              </h3>
              <p className="text-xs text-slate-500 mt-1">รายละเอียดแนะนำการกรอกใบสมัครและการจัดเตรียมเอกสารที่จำเป็น</p>
            </div>

            {/* Quick steps bento */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                {
                  step: "01",
                  title: "เลือกสาขาวิชาและรอบ",
                  desc: "เลือกสมัครในระดับชั้น ปวช. หรือ ปวส. และเลือกสาขาวิชาที่ท่านต้องการศึกษาต่อ (ตรวจสอบเกณฑ์ GPA ขั้นต่ำในแต่ละสาขา)"
                },
                {
                  step: "02",
                  title: "กรอกข้อมูลประวัติ",
                  desc: "ระบุประวัติส่วนบุคคล ข้อมูลที่อยู่ ประวัติสถานศึกษาเดิม พร้อมรายละเอียดความสามารถพิเศษ และงานอดิเรกเพื่อใช้พิจารณาสอบสัมภาษณ์"
                },
                {
                  step: "03",
                  title: "เซ็นชื่อยินยอม PDPA",
                  desc: "ลงนามให้ความยินยอมการเก็บข้อมูลตามมาตรฐาน พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (กรณีอายุต่ำกว่า 19 ปี ต้องลงนามร่วมกับผู้ปกครอง)"
                },
                {
                  step: "04",
                  title: "อัปโหลดรูปถ่าย & รอผล",
                  desc: "อัปโหลดรูปถ่ายหน้าตรง และรูปถ่ายระเบียนการเรียน ปพ.1 เพื่อส่งใบสมัคร จากนั้นใช้ฟังก์ชันค้นหาหน้าหลักเพื่อพิมพ์ใบสมัครฉบับเต็ม"
                }
              ].map((s, i) => (
                <div key={i} className="bg-slate-50/50 rounded-2xl border border-slate-150 p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <span className="text-xs font-black text-red-600 bg-red-50 px-2 py-0.5 rounded-md font-mono">
                      ขั้นตอนที่ {s.step}
                    </span>
                    <h5 className="font-extrabold text-slate-800 text-sm leading-snug">{s.title}</h5>
                    <p className="text-xs text-slate-500 leading-relaxed font-semibold">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Document Checklist */}
            <div className="bg-red-50/40 rounded-2xl border border-red-100 p-6 space-y-4">
              <h4 className="font-extrabold text-red-950 text-sm flex items-center gap-2">
                <ListChecks className="w-5 h-5 text-red-600" />
                📋 รายการเอกสารที่ต้องใช้แนบอัปโหลด (Document Checklist)
              </h4>
              <p className="text-xs text-red-800 leading-relaxed">
                กรุณาเตรียมความพร้อมของเอกสารให้อยู่ในรูปแบบไฟล์รูปภาพ (.jpg, .jpeg, .png) เพื่อความชัดเจนในการตรวจสอบโดยเจ้าหน้าที่ฝ่ายรับสมัคร:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-semibold">
                <div className="bg-white p-4 rounded-xl border border-red-100/50 space-y-2">
                  <div className="text-red-700 font-bold">1. รูปถ่ายผู้สมัครหน้าตรง</div>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    รูปภาพขนาด 1 หรือ 1.5 นิ้ว หน้าตรง สวมชุดนักเรียน/นักศึกษา หรือชุดสุภาพเรียบร้อย (ไม่สวมหมวกหรือแว่นตาดำ)
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-red-100/50 space-y-2">
                  <div className="text-red-700 font-bold">2. สำเนาระเบียนแสดงผลการเรียน (ปพ.1)</div>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    หน้าแสดงเกรดเฉลี่ยสะสมรวม (GPAX) และต้องมีตราประทับของโรงเรียนเดิมชัดเจน เพื่อคัดกรองโควตาและคะแนน
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-red-100/50 space-y-2">
                  <div className="text-red-700 font-bold">3. การลงนามยินยอมตามหลักกฎหมาย</div>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    ผู้สมัครต้องกรอกแบบฟอร์มลงลายมือชื่อดิจิทัลทั้งของนักเรียนและผู้ปกครองในขั้นตอนระบบคุ้มครองข้อมูลส่วนบุคคล (PDPA)
                  </p>
                </div>
              </div>
            </div>

            {/* Student FAQ Section */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <Info className="w-4.5 h-4.5 text-slate-500" />
                คำถามพบบ่อยในการสมัครของนักเรียน (FAQ)
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden text-xs">
                {[
                  {
                    q: "สามารถสมัครผ่านมือถือได้หรือไม่?",
                    a: "ระบบรองรับการใช้งานผ่านหน้าจอสมาร์ตโฟนและแท็บเล็ตได้อย่างดีเยี่ยม ผู้สมัครสามารถใช้นิ้วเขียนลายมือชื่อลงในจอสัมผัส และถ่ายภาพเอกสารจากมือถือเพื่อแนบไฟล์ได้ทันที"
                  },
                  {
                    q: "หากข้อมูลผิดพลาดหลังจากส่งใบสมัครแล้ว ต้องทำอย่างไร?",
                    a: "หลังจากส่งใบสมัครแล้ว ผู้สมัครจะไม่สามารถแก้ไขได้ด้วยตนเองเพื่อป้องกันความสับสน กรุณาแจ้งฝ่ายประชาสัมพันธ์รับสมัคร หรือแชทคุยกับ 'บอทผู้ช่วยอัจฉริยะ (AI Chat)' เพื่อส่งคำร้องขอให้แอดมินแก้ไขข้อมูลสถานศึกษาเดิม ความสามารถ หรือข้อมูลส่วนตัวให้"
                  },
                  {
                    q: "จะพิมพ์ใบสมัครเพื่อไปรายงานตัวได้อย่างไร?",
                    a: "กรุณาไปที่หน้าหลักของวิทยาลัย เลื่อนไปที่ส่วน 'ตรวจสอบสถานะ / พิมพ์ใบสมัคร' กรอกเลขประจำตัวประชาชน 13 หลักของท่าน จากนั้นคลิกปุ่มค้นหา เมื่อพบใบสมัครแล้วให้กดปุ่ม '🖨️ พิมพ์ใบสมัครฉบับเต็ม' เพื่อบันทึกเป็น PDF หรือพิมพ์ลงกระดาษ"
                  }
                ].map((faq, idx) => (
                  <div key={idx} className="p-4 bg-slate-50/30 hover:bg-slate-50/70 transition">
                    <p className="font-extrabold text-slate-950 flex items-center gap-1.5">
                      <span className="text-red-600">Q:</span> {faq.q}
                    </p>
                    <p className="text-slate-600 mt-1.5 pl-4 leading-relaxed font-semibold">
                      <span className="font-bold text-slate-400">A:</span> {faq.a}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 flex justify-center">
              <button
                onClick={() => onNavigate("register")}
                className="px-8 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm rounded-xl transition shadow-md shadow-red-600/10 flex items-center gap-2 cursor-pointer"
              >
                <span>กรอกใบสมัครเรียนออนไลน์ทันที</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TAB B: ADMIN MANUAL */}
        {activeTab === "admin" && (
          <div className="space-y-8 animate-fade-in" id="admin_guide">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b pb-4">
              <div>
                <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="text-2xl">👥</span> คู่มือการใช้งานรายฟังก์ชันและการมอบหมายงานเจ้าหน้าที่ (3 ส.ค. 2569)
                </h3>
                <p className="text-xs text-slate-500 mt-1">รายละเอียดคำอธิบายหน้าที่ความรับผิดชอบและการใช้งานระบบในแต่ละส่วนอย่างครบถ้วน</p>
              </div>
              <span className="px-3 py-1 bg-red-50 text-red-700 text-xs font-extrabold rounded-lg border border-red-100 self-start shrink-0">
                สำหรับผู้บริหาร & เจ้าหน้าที่ผู้รับผิดชอบ
              </span>
            </div>

            {/* Function-by-function manual grid */}
            <div className="space-y-6">
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-red-700 font-extrabold text-sm">
                  <span className="p-1 bg-red-100 rounded-md">📌 ฟังก์ชันที่ 1</span>
                  <span>ระบบรับสมัครและกรอกใบสมัครออนไลน์ (Registration Form)</span>
                </div>
                <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                  <strong>หน้าที่เจ้าหน้าที่แนะแนว:</strong> แนะนำผู้สมัครให้กรอกข้อมูล 4 ขั้นตอน เลือกแผนการเรียน ระบุประวัติสถานศึกษาเดิม อัปโหลดรูปถ่าย และลงนามดิจิทัลยินยอม PDPA
                </p>
                <ul className="text-xs text-slate-500 space-y-1 pl-4 list-disc font-medium">
                  <li>ตรวจสอบเลขบัตรประชาชน 13 หลัก ป้องกันการกรอกข้อมูลซ้ำซ้อน</li>
                  <li>ระบบคํานวณเกรดเฉลี่ยสะสม (GPAX) และตรวจเช็คคุณสมบัติเบื้องต้น</li>
                </ul>
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-blue-700 font-extrabold text-sm">
                  <span className="p-1 bg-blue-100 rounded-md">🔍 ฟังก์ชันที่ 2</span>
                  <span>ระบบตรวจสอบสถานะ & พิมพ์ใบสมัครฉบับเต็ม (Search & PDF Print)</span>
                </div>
                <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                  <strong>หน้าที่เจ้าหน้าที่ทะเบียน:</strong> ตรวจสอบสถานะใบสมัครด้วยเลขบัตรประชาชน 13 หลัก กดพิมพ์ใบสมัครเปล่า (สำหรับผู้สมัครเขียนมือ) หรือพิมพ์ใบสมัครฉบับเต็มที่มีรูปถ่ายและลายเซ็น PDPA
                </p>
                <ul className="text-xs text-slate-500 space-y-1 pl-4 list-disc font-medium">
                  <li>รองรับการบันทึกใบสมัครเป็นไฟล์ PDF หรือพิมพ์ออกทางเครื่องพิมพ์ทันที</li>
                  <li>แสดงสถานะปัจจุบัน และข้อความหมายเหตุแจ้งเตือนจากเจ้าหน้าที่</li>
                </ul>
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 font-extrabold text-sm">
                  <span className="p-1 bg-emerald-100 rounded-md">📋 ฟังก์ชันที่ 3</span>
                  <span>ระบบคัดกรองและปรับสถานะผู้สมัคร (Candidate Review & Status)</span>
                </div>
                <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                  <strong>หน้าที่เจ้าหน้าที่รับสมัคร:</strong> ตรวจส่องรูปภาพเอกสาร ปพ.1, รูปถ่ายผู้สมัคร, ปรับสถานะเป็น "ผู้มีสิทธิ์สอบสัมภาษณ์" หรือ "มีสิทธิ์รายงานตัว/มอบตัว" พร้อมกรอกหมายเหตุ
                </p>
                <ul className="text-xs text-slate-500 space-y-1 pl-4 list-disc font-medium">
                  <li>ค้นหาผู้สมัครตามชื่อ สาขาวิชา หรือสถานะใบสมัครได้แบบ Real-time</li>
                  <li>ส่งออกข้อมูลสรุปรายชื่อผู้สมัครเป็น Excel / CSV หรือรายงานสรุปเข้า อบจ.ระยอง</li>
                </ul>
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-amber-700 font-extrabold text-sm">
                  <span className="p-1 bg-amber-100 rounded-md">💬 ฟังก์ชันที่ 4</span>
                  <span>ระบบควบคุมดูแลบอทแชทผู้ช่วยอัจฉริยะ (AI Chat & Live Takeover)</span>
                </div>
                <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                  <strong>หน้าที่แอดมินตอบแชท:</strong> ตรวจดูข้อความสนทนาระหว่างนักเรียนกับ AI Chat สามารถพิมพ์ตอบโต้แทรกความช่วยเหลือได้ทันที หรือเปิด/ปิดระบบตอบอัตโนมัติของ AI บอทได้
                </p>
                <ul className="text-xs text-slate-500 space-y-1 pl-4 list-disc font-medium">
                  <li>บอทตอบคำถามพบบ่อยเกี่ยวกับการสมัคร สถานที่เรียน และวันรายงานตัวให้อัตโนมัติ 24 ชม.</li>
                  <li>สลับโหมด Live Chat แอดมินสดเมื่อผู้สมัครต้องการความช่วยเหลือเพิ่มเติม</li>
                </ul>
              </div>

              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center gap-2 text-purple-700 font-extrabold text-sm">
                  <span className="p-1 bg-purple-100 rounded-md">⚙️ ฟังก์ชันที่ 5</span>
                  <span>ระบบจัดการสาขา ฟิลด์ข้อมูล และการสำรองข้อมูล (Settings & Backup)</span>
                </div>
                <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                  <strong>หน้าที่ผู้ดูแลระบบ (System Admin):</strong> เพิ่ม/ลดสาขาวิชาเปิดรับ ตั้งค่าฟิลด์ข้อมูลส่วนพิเศษในใบสมัคร และกดปุ่มสำรองฐานข้อมูล (Export Backup JSON) ทุกสัปดาห์
                </p>
                <ul className="text-xs text-slate-500 space-y-1 pl-4 list-disc font-medium">
                  <li>สามารถเปิด/ปิดการรับสมัครแต่ละสาขาวิชาได้ทันทีเมื่อยอดสมัครเต็มตามโควตา</li>
                  <li>รองรับการกู้คืนฐานข้อมูล (Restore) กลับคืนระบบได้อย่างปลอดภัย</li>
                </ul>
              </div>
            </div>

            {/* Quick Access Info for Admin */}
            <div className="p-4 bg-slate-900 text-white border rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs shadow-md">
              <div className="space-y-1 text-center sm:text-left">
                <p className="font-extrabold text-amber-400">พร้อมใช้งานจริงในวันที่ 3 สิงหาคม 2569</p>
                <p className="text-slate-300">กรุณากำชับเจ้าหน้าที่ให้ตรวจสอบสิทธิ์รหัสผ่าน และทดสอบการพิมพ์ใบสมัครก่อนวันเปิดรับสมัครจริง</p>
              </div>
              <button
                onClick={() => onNavigate("admin")}
                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl transition cursor-pointer shrink-0 shadow-sm"
              >
                🔐 เข้าสู่ระบบจัดการแอดมิน
              </button>
            </div>
          </div>
        )}

        {/* TAB QUOTA: QUOTA ALLOCATION & GPA RULES */}
        {activeTab === "quota" && (
          <div className="space-y-8 animate-fade-in" id="quota_guide">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <span className="text-2xl">📊</span> ข้อมูลจัดสรรจำนวนโควตาและเกณฑ์การคัดเลือก (ปีการศึกษา 2570)
              </h3>
              <p className="text-xs text-slate-500 mt-1">อ้างอิงจากเอกสารประกาศแนบท้าย ตารางจัดสรรโควตาวิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</p>
            </div>

            {/* Summary Highlights */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-5 bg-red-50/60 rounded-2xl border border-red-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 bg-red-600 text-white text-xs font-black rounded-md">ปวช.</span>
                  <span className="text-xs font-extrabold text-red-700">แผนการรับทั้งสิ้น 170 คน</span>
                </div>
                <p className="text-xs text-slate-700 font-semibold leading-relaxed">
                  โควตาโรงเรียนเครือข่ายสะพานเชื่อมโยง 145 คน (ไม่กำหนด GPAX ขั้นต่ำ) + กลุ่มทั่วไป 25 คน
                </p>
                <div className="text-[11px] bg-white p-3 rounded-xl border border-red-100 text-slate-600 space-y-1">
                  <p className="font-bold text-red-800">🎯 เกณฑ์ GPA กลุ่มทั่วไป ปวช.:</p>
                  <p>• สาขาช่างอุตสาหกรรม: ไม่ต่ำกว่า <strong className="text-red-700">2.50</strong></p>
                  <p>• สาขาท่องเที่ยว: ไม่ต่ำกว่า <strong className="text-red-700">2.30</strong> หรือผู้มีภาวะผู้นำ</p>
                </div>
              </div>

              <div className="p-5 bg-blue-50/60 rounded-2xl border border-blue-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 bg-blue-700 text-white text-xs font-black rounded-md">ปวส.</span>
                  <span className="text-xs font-extrabold text-blue-800">แผนการรับทั้งสิ้น 120 คน</span>
                </div>
                <p className="text-xs text-slate-700 font-semibold leading-relaxed">
                  นักเรียนเดิม 30 คน + โรงเรียนเครือข่าย 64 คน + สกร. 10 คน + กลุ่มทั่วไป 16 คน
                </p>
                <div className="text-[11px] bg-white p-3 rounded-xl border border-blue-100 text-slate-600 space-y-1">
                  <p className="font-bold text-blue-900">🎯 เกณฑ์ GPA กลุ่มทั่วไป ปวส.:</p>
                  <p>• สาขาช่างอุตสาหกรรม: ไม่ต่ำกว่า <strong className="text-blue-700">2.50</strong></p>
                  <p>• สาขาท่องเที่ยว/โรงแรม/ธุรกิจค้าปลีก: ไม่ต่ำกว่า <strong className="text-blue-700">2.30</strong> หรือผู้มีภาวะผู้นำ</p>
                </div>
              </div>
            </div>

            {/* Detailed Table Level 1 (ปวช.) */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <span>1️⃣</span> ตารางจัดสรรโควตานักเรียน ระดับ ปวช. จำแนกรายสถานศึกษา (รวม 170 คน)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-12 text-center">ลำดับ</th>
                      <th className="p-3">สถานศึกษา / กลุ่มเป้าหมาย</th>
                      <th className="p-3 w-28 text-center">จำนวน (คน)</th>
                      <th className="p-3">เกณฑ์การพิจารณา / GPA ขั้นต่ำ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr className="bg-amber-50/40">
                      <td className="p-3 text-center font-bold">1</td>
                      <td className="p-3 font-bold text-slate-900">โรงเรียนมัธยมตากสินระยอง</td>
                      <td className="p-3 text-center font-black text-red-600 text-sm">45</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">2</td>
                      <td className="p-3 font-bold">โรงเรียนชุมชนวัดบ้านแลง</td>
                      <td className="p-3 text-center font-black text-slate-900">28</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">3</td>
                      <td className="p-3 font-bold">โรงเรียนวัดตะพงนอก</td>
                      <td className="p-3 text-center font-black text-slate-900">14</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">4</td>
                      <td className="p-3 font-bold">โรงเรียนชุมชนวัดทับมา</td>
                      <td className="p-3 text-center font-black text-slate-900">12</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">5</td>
                      <td className="p-3 font-bold">โรงเรียนวัดป่าประดู่</td>
                      <td className="p-3 text-center font-black text-slate-900">11</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">6</td>
                      <td className="p-3 font-bold">โรงเรียนบ้านค่าย</td>
                      <td className="p-3 text-center font-black text-slate-900">11</td>
                      <td className="p-3">ตามความสมัครใจของผู้เรียน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">7-14</td>
                      <td className="p-3 font-bold">โรงเรียนขนาดเล็ก (โครงการสะพานเชื่อมโยงฯ 8 แห่ง แห่งละ 4 คน)</td>
                      <td className="p-3 text-center font-black text-slate-900">32</td>
                      <td className="p-3">จัดสรรโควตาแห่งละ 4 คน โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-red-50/60 font-bold">
                      <td className="p-3 text-center text-red-700">15</td>
                      <td className="p-3 text-red-900 font-extrabold">โรงเรียนทั่วไป (ตามคุณสมบัติเรียนดี/ภาวะผู้นำ)</td>
                      <td className="p-3 text-center font-black text-red-700 text-sm">25</td>
                      <td className="p-3 text-red-900">
                        สาขาช่างอุตสาหกรรมไม่ต่ำกว่า <strong>2.50</strong> | สาขาท่องเที่ยวไม่ต่ำกว่า <strong>2.30</strong> หรือมีภาวะผู้นำ
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-slate-900 text-white font-extrabold">
                    <tr>
                      <td colSpan={2} className="p-3 text-right">รวมยอดรับรอบโควตา ระดับ ปวช.:</td>
                      <td className="p-3 text-center text-amber-400 font-black text-base">170</td>
                      <td className="p-3 text-slate-300">คน (100%)</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Detailed Table Level 2 (ปวส.) */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <span>2️⃣</span> ตารางจัดสรรที่นั่ง ระดับ ปวส. จำแนกรายสถานศึกษา (รวม 120 คน)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-12 text-center">ลำดับ</th>
                      <th className="p-3">สถานศึกษา / กลุ่มเป้าหมาย</th>
                      <th className="p-3 w-28 text-center">จำนวน (คน)</th>
                      <th className="p-3">เกณฑ์การพิจารณา / GPA ขั้นต่ำ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr className="bg-blue-50/40">
                      <td className="p-3 text-center font-bold">1</td>
                      <td className="p-3 font-bold text-slate-900">นักเรียนเดิมของวิทยาลัยตากสินระยอง</td>
                      <td className="p-3 text-center font-black text-blue-700 text-sm">30</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ (25%)</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">2</td>
                      <td className="p-3 font-bold">โรงเรียนมัธยมตากสินระยอง</td>
                      <td className="p-3 text-center font-black text-slate-900">26</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">3</td>
                      <td className="p-3 font-bold">โรงเรียนวัดป่าประดู่</td>
                      <td className="p-3 text-center font-black text-slate-900">12</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">4</td>
                      <td className="p-3 font-bold">โรงเรียนบ้านค่าย</td>
                      <td className="p-3 text-center font-black text-slate-900">12</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">5</td>
                      <td className="p-3 font-bold">โรงเรียนเพรักษมาตา</td>
                      <td className="p-3 text-center font-black text-slate-900">6</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">6</td>
                      <td className="p-3 font-bold">โรงเรียนนครระยองวิทยาคม (วัดโขดใต้)</td>
                      <td className="p-3 text-center font-black text-slate-900">6</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr className="bg-slate-50/50">
                      <td className="p-3 text-center font-bold">7</td>
                      <td className="p-3 font-bold">โรงเรียนระยองวิทยาคมปากน้ำ</td>
                      <td className="p-3 text-center font-black text-slate-900">6</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ</td>
                    </tr>
                    <tr>
                      <td className="p-3 text-center font-bold">8</td>
                      <td className="p-3 font-bold">สกร. อำเภอเมือง / ปลวกแดง</td>
                      <td className="p-3 text-center font-black text-slate-900">8</td>
                      <td className="p-3">พิจารณาตามความสมัครใจ โดยไม่กำหนดผลการเรียนเฉลี่ยขั้นต่ำ (8%)</td>
                    </tr>
                    <tr className="bg-blue-50/60 font-bold">
                      <td className="p-3 text-center text-blue-700">9</td>
                      <td className="p-3 text-blue-900 font-extrabold">โรงเรียนทั่วไป (ตามคุณสมบัติเรียนดี/ภาวะผู้นำ)</td>
                      <td className="p-3 text-center font-black text-blue-700 text-sm">16</td>
                      <td className="p-3 text-blue-900">
                        สาขาช่างอุตสาหกรรมไม่ต่ำกว่า <strong>2.50</strong> | สาขาท่องเที่ยว/โรงแรม/ค้าปลีกไม่ต่ำกว่า <strong>2.30</strong> หรือภาวะผู้นำ
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-slate-900 text-white font-extrabold">
                    <tr>
                      <td colSpan={2} className="p-3 text-right">รวมยอดรับรอบโควตา ระดับ ปวส.:</td>
                      <td className="p-3 text-center text-amber-400 font-black text-base">120</td>
                      <td className="p-3 text-slate-300">คน (100%)</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB C: DEADLINES & ALERTS */}
        {activeTab === "deadlines" && (
          <div className="space-y-8 animate-fade-in" id="deadline_alerts">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                <span className="text-2xl">🚨</span> การแจ้งเตือนการหมดเขตรับสมัครและข้อมูลรักษาสิทธิ์
              </h3>
              <p className="text-xs text-slate-500 mt-1">ตรวจสอบระยะเวลาเปิดรับสมัครตามประกาศวิทยาลัยและรับการแจ้งเตือนสิทธิ์หมดอายุการมอบตัว</p>
            </div>

            {/* Active alerts panel */}
            <div className="space-y-4">
              {deadlines.map((dl, index) => (
                <div key={index} className={`p-6 rounded-2xl ${dl.color} flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4`}>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm sm:text-base text-slate-900">{dl.round}</span>
                      {dl.status === "open" && (
                        <span className="bg-emerald-600 text-white font-extrabold text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider animate-bounce">
                          กำลังเปิดรับสมัครอยู่
                        </span>
                      )}
                      {dl.status === "closed" && (
                        <span className="bg-slate-400 text-white font-extrabold text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                          ปิดระบบแล้ว
                        </span>
                      )}
                      {dl.status === "incoming" && (
                        <span className="bg-purple-600 text-white font-extrabold text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                          รอเปิดรับสมัคร
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 font-semibold">{dl.message}</p>
                    <p className="text-[11px] text-slate-400 font-bold">🎯 วันสุดท้ายของรอบ: {dl.date}</p>
                  </div>

                  <div className="text-right shrink-0">
                    {dl.status === "open" && dl.daysLeft && (
                      <div className="space-y-0.5">
                        <span className="text-slate-400 text-[10px] block font-bold">เวลาที่เหลือสำหรับรักษาสิทธิ์</span>
                        <span className="text-2xl sm:text-3xl font-black text-emerald-800 font-mono">
                          {dl.daysLeft} วัน
                        </span>
                      </div>
                    )}
                    {dl.status === "incoming" && dl.daysLeft && (
                      <div className="space-y-0.5">
                        <span className="text-slate-400 text-[10px] block font-bold">จะเปิดสมัครในอีก</span>
                        <span className="text-2xl sm:text-3xl font-black text-purple-800 font-mono">
                          {dl.daysLeft} วัน
                        </span>
                      </div>
                    )}
                    {dl.status === "closed" && (
                      <span className="text-slate-400 text-xs font-bold">สิ้นสุดขั้นตอนรับสมัคร</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Alert banner warnings */}
            <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-6 flex gap-4 items-start">
              <ShieldAlert className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h5 className="font-extrabold text-amber-900 text-sm">⚠️ ข้อควรระวังและสิทธิ์หมดอายุการมอบตัว</h5>
                <div className="text-xs text-amber-800 leading-relaxed space-y-1.5 font-semibold">
                  <p>
                    1. <strong>รายงานตัวล่าช้า:</strong> ผู้สมัครที่สอบสัมภาษณ์ผ่านแล้วแต่ไม่ได้ดำเนินการมารายงานตัวและกรอกข้อความให้สัตย์ปฏิญาณมอบตัวภายในวันและเวลาที่กำหนด จะถือว่า "สละสิทธิ์ทันที" โดยวิทยาลัยจะดึงผู้สมัครจากบัญชีสำรองขึ้นมาทดแทน
                  </p>
                  <p>
                    2. <strong>การส่งข้อมูลที่บิดเบือน:</strong> หากฝ่ายทะเบียนตรวจสอบความถูกต้องภายหลังในแฟ้มประวัติ และพบว่าใบระเบียบการเรียน ปพ.1 หรือเกรดเฉลี่ยสะสมที่ผู้สมัครกรอกไม่ตรงตามความจริง จะถูกตัดสิทธิ์จากการพิจารณาทันทีโดยไม่มีข้อยกเว้น
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
