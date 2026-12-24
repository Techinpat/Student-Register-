import React, { useState, useEffect } from "react";
import { 
  Bot, Send, Check, Copy, ExternalLink, QrCode, RefreshCw, AlertCircle, 
  CheckCircle2, Sparkles, Smartphone, ShieldCheck, HelpCircle, ArrowRight,
  MessageSquare, PhoneCall, BookOpen, Search, GraduationCap, Globe, Eye,
  Lock, Key, Power, Info, ChevronRight, Zap
} from "lucide-react";
import { SocialChannelsConfig, TelegramConfig, getPersistentAppUrl } from "../types";
import { COLLEGE_LOGO_URL } from "../assets/logos";

interface TelegramBotManagerProps {
  onNavigate?: (page: string, params?: Record<string, string>) => void;
}

export default function TelegramBotManager({ onNavigate }: TelegramBotManagerProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [settingWebhook, setSettingWebhook] = useState(false);

  const [testResult, setTestResult] = useState<{ success: boolean; message: string; bot?: any } | null>(null);
  const [webhookResult, setWebhookResult] = useState<{ success: boolean; message: string } | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Active simulated tab in mobile preview
  const [simulatedChat, setSimulatedChat] = useState<Array<{ sender: "user" | "bot"; text: string; time: string; buttons?: string[] }>>([
    {
      sender: "bot",
      text: "สวัสดีครับคุณสมชาย 🎓\nยินดีต้อนรับสู่ Telegram Bot ฝ่ายรับสมัคร วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง!\n\n✨ เรียนฟรี ตามนโยบาย อบจ.ระยอง\n📌 ไม่กำหนดเกรดขั้นต่ำ\n\nแตะเลือกเมนูลัดด้านล่างเพื่อทำรายการได้ทันทีครับ 👇",
      time: "10:30"
    }
  ]);

  const [config, setConfig] = useState<TelegramConfig>({
    enabled: true,
    botToken: "",
    botUsername: "TRCT_Admission_Bot",
    botUrl: "https://t.me/TRCT_Admission_Bot",
    title: "Telegram Bot รับสมัครเรียน & AI ผู้ช่วย (ฟรี ไม่มีโควต้า)",
    description: "สมัครเรียน ปวช./ปวส. ตรวจสอบสถานะ และปรึกษา AI ผ่าน Telegram ได้ตลอด 24 ชม. ฟรี ไม่มีลิมิตข้อความ",
    welcomeMessage: "ยินดีต้อนรับสู่ Telegram Bot ฝ่ายรับสมัคร วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง 🎓\nเปิดรับสมัครนักเรียนใหม่ ปีการศึกษา 2570 ระดับ ปวช. และ ปวส. แล้ววันนี้!\n\n✨ เรียนฟรี ตามนโยบาย อบจ.ระยอง\n📌 ไม่กำหนดเกรดขั้นต่ำ\n\nท่านสามารถแตะเลือกเมนูลัดด้านล่างเพื่อทำรายการได้ทันทีครับ 👇",
    enableAiAssistant: true,
    persistentMenuEnabled: true,
    menuButtons: {
      row1: ["🎓 สมัครเรียน ปวช./ปวส.", "🔍 ตรวจสอบผลการสมัคร"],
      row2: ["📚 สาขาวิชาที่เปิดสอน", "📞 ขอให้เจ้าหน้าที่โทรกลับ"],
      row3: ["🤖 ถาม-ตอบ AI TRCT", "🌐 เปิดเว็บไซต์วิทยาลัย"]
    },
    webhookActive: false,
    webhookUrl: "",
    lastConnected: "",
    botFirstName: "TRCT Admission Bot"
  });

  const [suggestedWebhookUrl, setSuggestedWebhookUrl] = useState("");

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/telegram/config");
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setConfig(prev => ({
            ...prev,
            ...data.config,
            menuButtons: data.config.menuButtons || prev.menuButtons
          }));
          if (data.config.suggestedWebhookUrl) {
            setSuggestedWebhookUrl(data.config.suggestedWebhookUrl);
          }
        }
      }
    } catch (e) {
      console.error("Error loading Telegram config:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    try {
      const res = await fetch("/api/telegram/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config)
      });
      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
      }
    } catch (e) {
      console.error("Error saving Telegram config:", e);
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!config.botToken) {
      setTestResult({
        success: false,
        message: "กรุณากรอก Telegram Bot Token ก่อนทดสอบการเชื่อมต่อ"
      });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: config.botToken })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTestResult({
          success: true,
          message: data.message || `เชื่อมต่อสำเร็จ! บอท: ${data.bot?.first_name} (@${data.bot?.username})`,
          bot: data.bot
        });
        setConfig(prev => ({
          ...prev,
          botUsername: data.bot?.username || prev.botUsername,
          botFirstName: data.bot?.first_name || prev.botFirstName,
          botUrl: `https://t.me/${data.bot?.username || prev.botUsername}`,
          lastConnected: new Date().toISOString()
        }));
      } else {
        setTestResult({
          success: false,
          message: data.error || "ไม่สามารถเชื่อมต่อได้ ตรวจสอบความถูกต้องของ Token"
        });
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อไปยังเซิร์ฟเวอร์ Telegram"
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSetWebhook = async () => {
    if (!config.botToken) {
      setWebhookResult({
        success: false,
        message: "กรุณากรอก Telegram Bot Token ก่อนตั้งค่า Webhook"
      });
      return;
    }
    setSettingWebhook(true);
    setWebhookResult(null);
    try {
      const res = await fetch("/api/telegram/set-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          botToken: config.botToken,
          webhookUrl: suggestedWebhookUrl || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWebhookResult({
          success: true,
          message: data.message || "ลงทะเบียน Webhook และปุ่มเมนูเรียบร้อยแล้ว!"
        });
        setConfig(prev => ({
          ...prev,
          webhookActive: true,
          webhookUrl: data.webhookUrl || prev.webhookUrl
        }));
      } else {
        setWebhookResult({
          success: false,
          message: data.error || "ไม่สามารถลงทะเบียน Webhook ได้"
        });
      }
    } catch (err: any) {
      setWebhookResult({
        success: false,
        message: err.message || "เกิดข้อผิดพลาดในการตั้งค่า Webhook"
      });
    } finally {
      setSettingWebhook(false);
    }
  };

  // Simulate clicking one of the 6 menu buttons in the phone preview
  const handleSimulateMenuClick = (btnText: string) => {
    const timeStr = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    const newChat = [...simulatedChat, { sender: "user" as const, text: btnText, time: timeStr }];

    let botResponse = "";
    if (btnText.includes("สมัครเรียน")) {
      botResponse = "🎓 ระบบรับสมัครเรียนออนไลน์ ปีการศึกษา 2570\nวิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง\n\n✨ สิทธิ์เรียนฟรี ตามนโยบาย อบจ.ระยอง\n\n👉 สามารถแตะปุ่มด้านล่างเพื่อเปิดแบบฟอร์มสมัครเรียนออนไลน์ได้ทันทีครับ!";
    } else if (btnText.includes("ตรวจสอบ")) {
      botResponse = "🔍 ระบบตรวจสอบสถานะใบสมัคร\n\nกรุณาพิมพ์เลขประจำตัวประชาชน 13 หลัก หรือเลขที่ใบสมัคร (เช่น 2570-VEE-0002) ส่งมาได้เลยครับ ระบบจะค้นหาและแจ้งสถานะให้ทันที!";
    } else if (btnText.includes("สาขาวิชา")) {
      botResponse = "📚 สาขาวิชาที่เปิดรับสมัคร 2570:\n\n🔸 ปวช.: ช่างยนต์, ช่างไฟฟ้า, เมคคาทรอนิกส์, เทคนิคยานยนต์ไฟฟ้า\n🔹 ปวส.: เทคนิคยานยนต์ไฟฟ้า, ช่างไฟฟ้า, เมคคาทรอนิกส์และหุ่นยนต์\n\n💡 เรียนฟรี ไม่มีค่าธรรมเนียมสมัคร";
    } else if (btnText.includes("โทรกลับ")) {
      botResponse = "📞 บริการขอให้อาจารย์ฝ่ายแนะแนวโทรติดต่อกลับ\n\nกรุณาพิมพ์ ชื่อ-นามสกุล และ เบอร์โทรศัพท์ (เช่น: สมชาย ใจดี 0812345678) ส่งมาได้เลยครับ อาจารย์จะโทรกลับให้คำแนะนำทันที!";
    } else if (btnText.includes("AI TRCT")) {
      botResponse = "🤖 AI TRCT สวัสดีครับ! ท่านสามารถสอบถามเรื่องการสมัครเรียน, การเดินทาง, เครื่องแบบ, ค่าใช้จ่าย หรือคุณสมบัติได้ตลอด 24 ชั่วโมงเลยครับ";
    } else {
      botResponse = "🌐 วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง\n📍 อ.เมือง จ.ระยอง\n📞 โทร: 038-026-722\n🌐 เว็บไซต์: " + getPersistentAppUrl();
    }

    setTimeout(() => {
      setSimulatedChat([...newChat, { sender: "bot", text: botResponse, time: timeStr }]);
    }, 350);
    setSimulatedChat(newChat);
  };

  const portalLinkWithTelegram = `${getPersistentAppUrl()}?channel=telegram`;

  return (
    <div className="space-y-6">
      {/* Top Banner: Why Telegram Bot replaces LINE Rich Menu */}
      <div className="bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-700 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 bg-repeat pointer-events-none" style={{ backgroundImage: "radial-gradient(#fff 2px, transparent 2px)", backgroundSize: "20px 20px" }}></div>
        
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-xs font-black text-sky-100 border border-white/20">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>ทดแทน LINE Rich Menu • ฟรี 100% ไม่มีลิมิตโควต้าข้อความ</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2.5">
              <span>🤖 ระบบ Telegram Bot & เมนูลัดอัจฉริยะ (Persistent Menu)</span>
            </h2>
            <p className="text-xs sm:text-sm text-sky-100 font-medium leading-relaxed">
              ตอบโจทย์ปัญหา LINE OA เต็มโควต้าส่งฟรี (300-500 ข้อความ/เดือน) ด้วย Telegram Bot ที่ใช้งานได้ฟรีตลอดชีพ ส่งข้อความได้ไม่จำกัดจำนวน พร้อมแป้นพิมพ์เมนูลอยถาวร (Persistent Reply Keyboard) 6 ช่อง ที่ทำงานเหมือน LINE Rich Menu ทุกประการ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {config.botUsername && (
              <a
                href={`https://t.me/${config.botUsername}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 bg-white text-blue-700 hover:bg-sky-50 font-black text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <span>เปิดแชท Telegram บอท</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2.5 bg-sky-500 hover:bg-sky-400 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              {saving ? "กำลังบันทึก..." : "💾 บันทึกการตั้งค่า"}
            </button>
          </div>
        </div>

        {/* Feature comparison highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6 pt-6 border-t border-white/20 text-xs">
          <div className="bg-white/10 rounded-2xl p-3.5 backdrop-blur-xs border border-white/15">
            <div className="font-extrabold text-amber-300 flex items-center gap-1.5 mb-1">
              <span>🆓 ฟรีไม่จำกัดข้อความ (No Quota)</span>
            </div>
            <p className="text-sky-100 text-[11px] leading-relaxed">
              Telegram ไม่มีข้อจำกัด 300-500 ข้อความเหมือน LINE OA สามารถบรอดแคสต์และส่งข้อความหาผู้สมัครได้ฟรีไม่จำกัด
            </p>
          </div>

          <div className="bg-white/10 rounded-2xl p-3.5 backdrop-blur-xs border border-white/15">
            <div className="font-extrabold text-emerald-300 flex items-center gap-1.5 mb-1">
              <span>📱 Persistent Menu เหมือน Rich Menu</span>
            </div>
            <p className="text-sky-100 text-[11px] leading-relaxed">
              แป้นพิมพ์เมนูลัด 6 ปุ่ม ปักหมุดลอยถาวรที่ด้านล่างหน้าจอแชท แตะเลือกเมนูได้ทันที ไม่เลื่อนหาย
            </p>
          </div>

          <div className="bg-white/10 rounded-2xl p-3.5 backdrop-blur-xs border border-white/15">
            <div className="font-extrabold text-cyan-300 flex items-center gap-1.5 mb-1">
              <span>⚡ Web App / Mini App ในตัว</span>
            </div>
            <p className="text-sky-100 text-[11px] leading-relaxed">
              ผู้ใช้สามารถกดปุ่ม "🎓 สมัครเรียน" เพื่อเปิดแบบฟอร์มรับสมัครขึ้นมาเป็นหน้าต่างในตัวแอป Telegram ได้ทันที
            </p>
          </div>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl flex items-center justify-between text-xs font-bold animate-fade-in shadow-xs">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            บันทึกการตั้งค่าระบบ Telegram Bot และเมนูลัดเรียบร้อยแล้ว!
          </span>
          <span className="text-[10px] bg-emerald-200 px-2 py-0.5 rounded-full font-mono">ซิงค์ขึ้น Cloud แล้ว</span>
        </div>
      )}

      {/* Main Grid: Settings & Phone Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Configuration & Setup Guide (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Quick Setup Guide: 3 easy steps */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>วิธีสร้าง Telegram Bot ฟรีใน 1 นาที (ผ่าน @BotFather)</span>
              </h3>
              <span className="text-[10px] font-bold bg-sky-100 text-sky-800 px-2.5 py-0.5 rounded-full">
                ง่ายมาก • ไม่ต้องเขียนโค้ด
              </span>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 rounded-2xl border border-slate-200/80 transition">
                <span className="w-6 h-6 rounded-full bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">1</span>
                <div className="space-y-1">
                  <p className="font-bold text-slate-900">
                    เปิดแอป Telegram แล้วค้นหาบัญชีทางการ <code className="bg-slate-200 px-1.5 py-0.5 rounded text-sky-700 font-bold">@BotFather</code>
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    หรือแตะเปิดลิงก์ตรง: <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="text-sky-600 underline font-semibold">https://t.me/BotFather</a>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 rounded-2xl border border-slate-200/80 transition">
                <span className="w-6 h-6 rounded-full bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">2</span>
                <div className="space-y-1">
                  <p className="font-bold text-slate-900">
                    พิมพ์คำสั่ง <code className="bg-slate-200 px-1.5 py-0.5 rounded text-sky-700 font-bold">/newbot</code> เพื่อสร้างบอทใหม่
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    ตั้งชื่อบอท เช่น: <code className="text-slate-700 font-semibold">วิทยาลัยเทคโนโลยีตากสินระยอง</code> และตั้ง Username ลงท้ายด้วย <code>bot</code> เช่น: <code className="text-slate-700 font-semibold">TRCT_Admission_bot</code>
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 rounded-2xl border border-slate-200/80 transition">
                <span className="w-6 h-6 rounded-full bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">3</span>
                <div className="space-y-1">
                  <p className="font-bold text-slate-900">
                    คัดลอกรหัส <code className="bg-slate-200 px-1.5 py-0.5 rounded text-sky-700 font-bold">HTTP API Token</code> มาวางในช่องด้านล่าง
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    ตัวอย่าง Token: <code className="text-slate-500 text-[10px]">7123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ12345678</code>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bot Token & Core Settings */}
          <form onSubmit={handleSave} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Key className="w-4 h-4 text-sky-600" />
                <span>การเชื่อมต่อ Telegram Bot API</span>
              </h3>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4"
                />
                <span>เปิดใช้งานระบบบอท</span>
              </label>
            </div>

            {/* Token Input */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <span>Telegram Bot Token</span>
                  <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowToken(!showToken)}
                  className="text-[11px] text-sky-600 hover:text-sky-800 font-bold cursor-pointer"
                >
                  {showToken ? "ซ่อนรหัส" : "แสดงรหัส"}
                </button>
              </div>
              <div className="relative">
                <input
                  type={showToken ? "text" : "password"}
                  value={config.botToken}
                  onChange={(e) => setConfig({ ...config, botToken: e.target.value.trim() })}
                  placeholder="เช่น 7123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ12345678"
                  className="w-full font-mono text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-100 pr-24"
                />
                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing || !config.botToken}
                  className="absolute right-1.5 top-1.5 bottom-1.5 px-3 bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white font-bold text-[10px] rounded-lg transition flex items-center gap-1 cursor-pointer"
                >
                  {testing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                  <span>ทดสอบ</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                รับ Token ฟรีได้ทันทีจาก @BotFather ในแอป Telegram
              </p>
            </div>

            {/* Test Connection Result Box */}
            {testResult && (
              <div className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                testResult.success 
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
                  : "bg-red-50 border-red-200 text-red-800"
              }`}>
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5">
                  <p className="font-bold">{testResult.message}</p>
                  {testResult.bot && (
                    <p className="text-[11px] font-mono opacity-80">
                      ID: {testResult.bot.id} | Username: @{testResult.bot.username}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Bot Username & Public Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Username ของบอท (@username)</label>
                <div className="flex items-center">
                  <span className="bg-slate-100 border border-r-0 border-slate-300 px-2.5 py-2.5 rounded-l-xl text-slate-500 font-bold">@</span>
                  <input
                    type="text"
                    value={config.botUsername}
                    onChange={(e) => {
                      const u = e.target.value.replace(/^@/, "");
                      setConfig({ ...config, botUsername: u, botUrl: `https://t.me/${u}` });
                    }}
                    placeholder="TRCT_Admission_Bot"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-r-xl text-xs font-semibold focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">ลิงก์ตรงสำหรับเปิดแชท</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={config.botUrl || `https://t.me/${config.botUsername || "TRCT_Admission_Bot"}`}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(config.botUrl || `https://t.me/${config.botUsername || "TRCT_Admission_Bot"}`);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition cursor-pointer shrink-0"
                    title="คัดลอกลิงก์"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Webhook Auto-Configuration */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-sky-600" /> Webhook รับส่งข้อความอัตโนมัติ
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  config.webhookActive 
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                    : "bg-slate-200 text-slate-600"
                }`}>
                  {config.webhookActive ? "🟢 Webhook ทำงานอยู่" : "⚪ ยังไม่ได้ผูก Webhook"}
                </span>
              </div>

              <div className="text-[11px] text-slate-600 font-mono bg-white p-2.5 rounded-xl border border-slate-200 break-all">
                {suggestedWebhookUrl || `${getPersistentAppUrl()}/api/telegram/webhook`}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[10px] text-slate-400">
                  คลิกปุ่มเพื่อสั่งให้ Telegram ส่งข้อความเข้ามาที่เซิร์ฟเวอร์ และเปิดปุ่มเมนู Web App ทันที
                </p>
                <button
                  type="button"
                  onClick={handleSetWebhook}
                  disabled={settingWebhook || !config.botToken}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  {settingWebhook ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  <span>ผูก Webhook & ปุ่ม Web App ทันที</span>
                </button>
              </div>

              {webhookResult && (
                <div className={`p-3 rounded-xl text-xs font-medium ${
                  webhookResult.success ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                }`}>
                  {webhookResult.message}
                </div>
              )}
            </div>

            {/* Welcome Message Editor */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800">
                ข้อความต้อนรับเมื่อผู้ใช้กดเริ่มใช้งาน (/start)
              </label>
              <textarea
                rows={4}
                value={config.welcomeMessage}
                onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                className="w-full text-xs p-3 rounded-xl border border-slate-300 focus:border-sky-500 font-medium"
              />
              <p className="text-[10px] text-slate-400">
                ข้อความนี้จะถูกส่งอัตโนมัติพร้อมแสดงแป้นพิมพ์เมนูลอยถาวร (Persistent Menu) ทันทีที่ผู้ใช้เริ่มแชท
              </p>
            </div>

            {/* AI TRCT Assistant Toggle */}
            <div className="flex items-center justify-between p-3.5 bg-gradient-to-r from-red-50 to-amber-50 rounded-2xl border border-red-200/80">
              <div className="space-y-0.5">
                <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-red-600" />
                  <span>เปิดใช้งาน AI TRCT ตอบคำถามอัตโนมัติใน Telegram</span>
                </span>
                <p className="text-[11px] text-slate-500">
                  เมื่อผู้ใช้พิมพ์คำถามทั่วไป ระบบ AI จะค้นหาข้อมูลวิทยาลัยและตอบกลับอย่างสุภาพ เป็นทางการ
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={config.enableAiAssistant !== false}
                  onChange={(e) => setConfig({ ...config, enableAiAssistant: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-red-600"></div>
              </label>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center gap-2"
              >
                {saving ? "กำลังบันทึก..." : "💾 บันทึกการตั้งค่า Telegram Bot"}
              </button>
            </div>
          </form>

          {/* Persistent Menu Configuration (Rich Menu Replacement) */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-sky-600" />
                  <span>แป้นพิมพ์เมนูลัด 6 ปุ่ม (เทียบเท่า LINE Rich Menu 6 ช่อง)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  ปุ่มเมนูจะแสดงอยู่ตลอดเวลาที่ด้านล่างของหน้าจอแชท Telegram โดยไม่มีการเลื่อนหาย
                </p>
              </div>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                Persistent Reply Keyboard
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {/* Row 1 */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 1 (แถวบนซ้าย)</span>
                <span className="font-extrabold text-slate-800">🎓 สมัครเรียน ปวช./ปวส.</span>
                <p className="text-[10px] text-slate-500">ส่งลิงก์รับสมัครเรียน & เปิด Web App ฟอร์ม</p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 2 (แถวบนขวา)</span>
                <span className="font-extrabold text-slate-800">🔍 ตรวจสอบผลการสมัคร</span>
                <p className="text-[10px] text-slate-500">ค้นหาสถานะใบสมัครด้วยเลขบัตร 13 หลัก</p>
              </div>

              {/* Row 2 */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 3 (แถวกลางซ้าย)</span>
                <span className="font-extrabold text-slate-800">📚 สาขาวิชาที่เปิดสอน</span>
                <p className="text-[10px] text-slate-500">แสดงรายชื่อสาขา ปวช. และ ปวส. ทั้งหมด</p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 4 (แถวกลางขวา)</span>
                <span className="font-extrabold text-slate-800">📞 ขอให้เจ้าหน้าที่โทรกลับ</span>
                <p className="text-[10px] text-slate-500">บันทึกเบอร์โทรเข้าคิวงานแอดมินทันที</p>
              </div>

              {/* Row 3 */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 5 (แถวล่างซ้าย)</span>
                <span className="font-extrabold text-slate-800">🤖 ถาม-ตอบ AI TRCT</span>
                <p className="text-[10px] text-slate-500">สอบถามข้อมูล ระเบียบการ ทุน กับ AI</p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 block">ปุ่มที่ 6 (แถวล่างขวา)</span>
                <span className="font-extrabold text-slate-800">🌐 เปิดเว็บไซต์วิทยาลัย</span>
                <p className="text-[10px] text-slate-500">ข้อมูลที่อยู่ แผนที่ และเบอร์ติดต่อตรง</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Interactive Mobile Simulator (5 cols) */}
        <div className="lg:col-span-5 sticky top-6">
          <div className="bg-slate-900 rounded-[2.5rem] p-4 shadow-2xl border-4 border-slate-800 max-w-sm mx-auto">
            {/* Phone Speaker Notch */}
            <div className="w-24 h-4 bg-slate-800 rounded-full mx-auto mb-3 flex items-center justify-center">
              <div className="w-10 h-1.5 bg-slate-700 rounded-full"></div>
            </div>

            {/* Mobile Screen Container */}
            <div className="bg-[#0e1621] rounded-2xl overflow-hidden flex flex-col h-[620px] shadow-inner text-white text-xs font-sans">
              {/* Telegram Header */}
              <div className="bg-[#17212b] px-3.5 py-2.5 flex items-center justify-between border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={COLLEGE_LOGO_URL}
                    alt="Bot Avatar"
                    className="w-9 h-9 rounded-full bg-white object-cover border border-sky-400/40 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-bold text-white text-xs truncate">
                        {config.botFirstName || "TRCT Admission"}
                      </span>
                      <span className="text-[9px] bg-sky-500/20 text-sky-300 font-bold px-1.5 py-0.2 rounded font-mono">
                        bot
                      </span>
                    </div>
                    <span className="text-[10px] text-sky-400 block">online • พร้อมให้บริการ</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSimulatedChat([
                      {
                        sender: "bot",
                        text: "สวัสดีครับคุณสมชาย 🎓\nยินดีต้อนรับสู่ Telegram Bot ฝ่ายรับสมัคร วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง!\n\n✨ เรียนฟรี ตามนโยบาย อบจ.ระยอง\n📌 ไม่กำหนดเกรดขั้นต่ำ\n\nแตะเลือกเมนูลัดด้านล่างเพื่อทำรายการได้ทันทีครับ 👇",
                        time: "10:30"
                      }
                    ]);
                  }}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
                  title="รีเซ็ตบทสนทนา"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Chat Messages Body */}
              <div className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-[#0e1621] text-[11px]">
                <div className="text-center my-1">
                  <span className="bg-[#17212b]/80 text-slate-400 text-[9px] font-bold px-2.5 py-0.5 rounded-full">
                    วันนี้
                  </span>
                </div>

                {simulatedChat.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 shadow-sm whitespace-pre-line leading-relaxed ${
                        msg.sender === "user"
                          ? "bg-[#2b5278] text-white rounded-tr-xs"
                          : "bg-[#182533] text-slate-100 rounded-tl-xs border border-slate-700/50"
                      }`}
                    >
                      {msg.text}
                      <span className="text-[9px] text-slate-400 block text-right mt-1 font-mono">
                        {msg.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Telegram Input Bar with Mini App Button */}
              <div className="bg-[#17212b] px-2.5 py-1.5 border-t border-slate-800/80 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSimulateMenuClick("🎓 สมัครเรียน ปวช./ปวส.")}
                  className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-400 text-white rounded-xl text-[10px] font-black flex items-center gap-1 cursor-pointer transition shadow-xs shrink-0"
                  title="ปุ่ม Mini App เมนูด่วน"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>สมัครเรียน</span>
                </button>
                <div className="flex-1 bg-[#242f3d] text-slate-400 text-[11px] px-3 py-1.5 rounded-xl border border-slate-700">
                  พิมพ์ข้อความ หรือแตะเมนูลัด...
                </div>
                <button
                  type="button"
                  onClick={() => handleSimulateMenuClick("🤖 ถาม-ตอบ AI TRCT")}
                  className="p-1.5 text-sky-400 hover:text-sky-300 cursor-pointer"
                  title="ส่งข้อความ"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>

              {/* PERSISTENT KEYBOARD (THE RICH MENU OF TELEGRAM!) */}
              <div className="bg-[#242f3d] p-2 border-t border-slate-700/80 shrink-0 space-y-1.5 shadow-2xl">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[9px] font-bold text-sky-300 uppercase tracking-wider flex items-center gap-1">
                    <Smartphone className="w-3 h-3" /> แป้นพิมพ์เมนูลอยถาวร (Persistent Menu)
                  </span>
                  <span className="text-[9px] text-slate-400">แตะเพื่อทดสอบ</span>
                </div>

                {/* 2x3 Grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("🎓 สมัครเรียน ปวช./ปวส.")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    🎓 สมัครเรียน ปวช./ปวส.
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("🔍 ตรวจสอบผลการสมัคร")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    🔍 ตรวจสอบผลการสมัคร
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("📚 สาขาวิชาที่เปิดสอน")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    📚 สาขาวิชาที่เปิดสอน
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("📞 ขอให้เจ้าหน้าที่โทรกลับ")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    📞 ขอให้เจ้าหน้าที่โทรกลับ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("🤖 ถาม-ตอบ AI TRCT")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    🤖 ถาม-ตอบ AI TRCT
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateMenuClick("🌐 เปิดเว็บไซต์วิทยาลัย")}
                    className="p-2.5 bg-[#17212b] hover:bg-sky-900/60 active:scale-95 text-white font-bold text-[11px] rounded-xl border border-slate-700/80 transition text-center shadow-xs cursor-pointer truncate"
                  >
                    🌐 เปิดเว็บไซต์วิทยาลัย
                  </button>
                </div>
              </div>
            </div>

            {/* Phone Home Bar */}
            <div className="w-32 h-1 bg-slate-700 rounded-full mx-auto mt-3"></div>
          </div>
        </div>
      </div>
    </div>
  );
}
