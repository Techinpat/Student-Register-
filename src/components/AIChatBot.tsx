import React, { useState, useEffect, useRef } from "react";
import { 
  MessageSquare, Send, X, Bot, Sparkles, RefreshCw, User, PhoneCall, 
  ExternalLink, CheckCircle2, ChevronDown, AlertCircle, FileText, 
  Check, Phone, HelpCircle
} from "lucide-react";

export default function AIChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Quick lead / callback registration form states
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadFullName, setLeadFullName] = useState("");
  const [leadAge, setLeadAge] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadInterest, setLeadInterest] = useState("สมัครเรียน ปวช./ปวส.");
  const [leadNotes, setLeadNotes] = useState("");
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadSuccessMsg, setLeadSuccessMsg] = useState("");

  // Initialize or fetch session ID from localStorage
  useEffect(() => {
    let sid = localStorage.getItem("trct_chat_session_id");
    if (!sid) {
      sid = "session_" + Math.random().toString(36).substring(2, 15);
      localStorage.setItem("trct_chat_session_id", sid);
    }
    setSessionId(sid);
  }, []);

  // Fetch messages when chat is opened or refreshed
  const fetchMessages = async (sid: string) => {
    if (!sid) return;
    setFetching(true);
    try {
      const res = await fetch(`/api/chats/${sid}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.chat) {
          setMessages(data.chat.messages || []);
        }
      }
    } catch (err) {
      console.error("Failed to fetch chat history:", err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (isOpen && sessionId) {
      fetchMessages(sessionId);
    }
  }, [isOpen, sessionId]);

  // Periodic poll to check for new messages (e.g. from admins replying)
  useEffect(() => {
    if (!isOpen || !sessionId) return;
    const interval = setInterval(() => {
      fetchMessages(sessionId);
    }, 5000);
    return () => clearInterval(interval);
  }, [isOpen, sessionId]);

  // Auto scroll to bottom of messages
  useEffect(() => {
    if (!showLeadForm) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading, showLeadForm]);

  const sendMessageText = async (textToSend: string) => {
    if (!textToSend.trim() || loading || !sessionId) return;
    const userText = textToSend.trim();
    setInput("");
    setLoading(true);

    // Append user message locally for instant UI feedback
    const temporaryUserMessage = {
      id: "temp_" + Date.now(),
      sender: "user",
      text: userText,
      createdAt: new Date().toISOString()
    };
    setMessages((prev) => [...prev, temporaryUserMessage]);

    try {
      const storedName = localStorage.getItem("trct_register_name") || leadFullName || "ผู้ถามทั่วไป";

      const res = await fetch(`/api/chats/${sessionId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: userText,
          sender: "user",
          userName: storedName
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.chat) {
          setMessages(data.chat.messages || []);
        }
      }
    } catch (err) {
      console.error("Failed to send message:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageText(input);
  };

  // Handle lead form submission
  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadFullName.trim() || !leadPhone.trim()) {
      alert("กรุณากรอกชื่อ-นามสกุล และเบอร์โทรศัพท์ติดต่อกลับ");
      return;
    }

    setLeadSubmitting(true);
    try {
      const res = await fetch("/api/callbacks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: leadFullName.trim(),
          age: leadAge.trim(),
          phone: leadPhone.trim(),
          interest: leadInterest,
          notes: leadNotes.trim(),
          source: "chat_ai",
          sessionId
        })
      });

      if (res.ok) {
        setLeadSuccessMsg("บันทึกข้อมูลเรียบร้อยแล้ว! เจ้าหน้าที่จะติดต่อกลับค่ะ");
        // Save name for chat session
        localStorage.setItem("trct_register_name", leadFullName.trim());
        setTimeout(() => {
          setShowLeadForm(false);
          setLeadSuccessMsg("");
          setLeadNotes("");
          fetchMessages(sessionId);
        }, 1200);
      } else {
        const err = await res.json();
        alert(err.error || "ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      }
    } catch (err) {
      console.error("Lead submission error:", err);
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLeadSubmitting(false);
    }
  };

  // Helper to render rich text with links and action pills
  const renderMessageContent = (text: string, isUser: boolean) => {
    if (isUser) {
      return <div className="whitespace-pre-wrap">{text}</div>;
    }

    // Check if the message contains LINE or FB links
    const hasLine = text.includes("line.me") || text.includes("@269upyoc");
    const hasFB = text.includes("m.me") || text.includes("facebook");
    const hasCallbackHint = text.includes("ฝากข้อมูล") || text.includes("ติดต่อกลับ") || text.includes("ตกค้าง");

    // Replace bold formatting **text**
    const formatted = text.split("\n").map((line, lineIdx) => {
      const parts = line.split(/(\*\*.*?\*\*)/g);
      return (
        <span key={lineIdx} className="block min-h-[1.2em]">
          {parts.map((p, pIdx) => {
            if (p.startsWith("**") && p.endsWith("**")) {
              return <strong key={pIdx} className="font-extrabold text-slate-900">{p.slice(2, -2)}</strong>;
            }
            return p;
          })}
        </span>
      );
    });

    return (
      <div className="space-y-2">
        <div className="leading-relaxed font-normal text-slate-800 text-xs sm:text-sm">
          {formatted}
        </div>

        {/* Action quick buttons for links */}
        {(hasLine || hasFB || hasCallbackHint) && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5 mt-2">
            {hasCallbackHint && (
              <button
                type="button"
                onClick={() => setShowLeadForm(true)}
                className="bg-red-600 hover:bg-red-700 text-white text-[11px] font-black px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm transition active:scale-95 cursor-pointer"
              >
                <PhoneCall className="w-3 h-3" />
                <span>📝 ฝากข้อมูลให้แอดมินโทรกลับ</span>
              </button>
            )}
            {hasLine && (
              <a
                href="https://line.me/R/ti/p/@269upyoc"
                target="_blank"
                rel="noreferrer"
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm transition"
              >
                <span>💬</span>
                <span>แอดไลน์ @269upyoc</span>
                <ExternalLink className="w-2.5 h-2.5 ml-0.5 opacity-80" />
              </a>
            )}
            {hasFB && (
              <a
                href="https://m.me/361443227708329"
                target="_blank"
                rel="noreferrer"
                className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm transition"
              >
                <span>📘</span>
                <span>ทัก Facebook Messenger</span>
                <ExternalLink className="w-2.5 h-2.5 ml-0.5 opacity-80" />
              </a>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 print:hidden font-sans">
      {/* Floating Chat Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 text-white p-4 rounded-full shadow-2xl flex items-center justify-center gap-2 hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer border border-red-500/10 group"
          id="btn_open_chat"
        >
          <div className="relative">
            <MessageSquare className="w-6 h-6 animate-pulse" />
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white"></span>
          </div>
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-500 ease-in-out font-extrabold text-sm whitespace-nowrap pl-0 group-hover:pl-1">
            สอบถามข้อมูล / ฝากเบอร์โทรกลับ (AI TRCT)
          </span>
        </button>
      )}

      {/* Chat Window Container */}
      {isOpen && (
        <div
          className="bg-white rounded-3xl border border-slate-100 shadow-2xl w-80 sm:w-[420px] h-[520px] sm:h-[600px] flex flex-col justify-between overflow-hidden animate-fade-in relative"
          id="chat_window"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-slate-900 to-slate-950 px-4 py-3.5 text-white flex items-center justify-between border-b border-slate-800 shadow-md shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="bg-red-600 p-2 rounded-xl text-white flex items-center justify-center shadow-lg shadow-red-600/20">
                <Bot className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <h6 className="font-extrabold text-xs sm:text-sm flex items-center gap-1.5">
                  ระบบผู้ช่วยอัจฉริยะ (AI TRCT)
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                </h6>
                <p className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-ping"></span>
                  ระบบออนไลน์ (AI & แอดมินวิทยาลัย)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLeadForm(!showLeadForm)}
                className={`text-[11px] font-black px-2.5 py-1 rounded-lg transition flex items-center gap-1 cursor-pointer ${
                  showLeadForm ? "bg-red-600 text-white" : "bg-slate-800 text-red-300 hover:bg-slate-700 hover:text-white"
                }`}
                title="เปิดแบบฟอร์มฝากเบอร์โทรกลับ"
              >
                <PhoneCall className="w-3 h-3" />
                <span>{showLeadForm ? "ดูข้อความ" : "ฝากเบอร์โทรกลับ"}</span>
              </button>
              <button
                type="button"
                onClick={() => fetchMessages(sessionId)}
                disabled={fetching}
                title="รีเฟรชแชท"
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetching ? "animate-spin text-white" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Omnichannel Bar: LINE OA & Facebook Messenger */}
          <div className="bg-slate-100 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-600 shrink-0">
            <span className="font-bold flex items-center gap-1">⚡ ช่องทางด่วน:</span>
            <div className="flex items-center gap-1.5 font-bold">
              <a
                href="https://line.me/R/ti/p/@269upyoc"
                target="_blank"
                rel="noreferrer"
                className="text-emerald-700 hover:text-emerald-800 flex items-center gap-1 bg-white hover:bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 transition text-[10px]"
              >
                <span>💬</span> LINE OA (@269upyoc)
              </a>
              <a
                href="https://m.me/361443227708329"
                target="_blank"
                rel="noreferrer"
                className="text-blue-700 hover:text-blue-800 flex items-center gap-1 bg-white hover:bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 transition text-[10px]"
              >
                <span>📘</span> Messenger
              </a>
            </div>
          </div>

          {/* OVERLAY: Lead / Callback Registration Form */}
          {showLeadForm ? (
            <div className="flex-grow overflow-y-auto p-4 bg-slate-50 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="bg-white p-3.5 rounded-2xl border border-red-100 shadow-sm flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div>
                    <h6 className="font-extrabold text-xs text-slate-900">
                      ลงทะเบียนเบื้องต้น & จัดคิวให้แอดมินติดต่อกลับ
                    </h6>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      กรอกข้อมูลสั้นๆ ด้านล่าง เจ้าหน้าที่จะตรวจค้นข้อมูลและโทรติดต่อกลับตามคิวโดยเร็วที่สุดค่ะ
                    </p>
                  </div>
                </div>

                {leadSuccessMsg ? (
                  <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-emerald-800 text-center space-y-2 animate-fade-in">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                    <p className="font-extrabold text-xs">{leadSuccessMsg}</p>
                    <p className="text-[10px] text-emerald-600">กำลังสลับกลับไปยังหน้าต่างแชท...</p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitLead} className="space-y-2.5 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        ชื่อ - นามสกุล <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="เช่น สมชาย ใจดี"
                        value={leadFullName}
                        onChange={(e) => setLeadFullName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-red-500 focus:outline-none bg-slate-50/50 font-medium"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          อายุ (ปี)
                        </label>
                        <input
                          type="number"
                          placeholder="เช่น 16"
                          value={leadAge}
                          onChange={(e) => setLeadAge(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-red-500 focus:outline-none bg-slate-50/50 font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          เบอร์โทรติดต่อกลับ <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="เช่น 0812345678"
                          value={leadPhone}
                          onChange={(e) => setLeadPhone(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-red-500 focus:outline-none bg-slate-50/50 font-medium font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        เรื่องที่สนใจ / ต้องการปรึกษา
                      </label>
                      <select
                        value={leadInterest}
                        onChange={(e) => setLeadInterest(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-red-500 focus:outline-none bg-slate-50/50 font-medium"
                      >
                        <option value="สมัครเรียน ปวช. (โควตา/ทั่วไป)">🎓 สมัครเรียน ปวช. (โควตา/ทั่วไป)</option>
                        <option value="สมัครเรียน ปวส. (โควตา/ทั่วไป)">🎓 สมัครเรียน ปวส. (โควตา/ทั่วไป)</option>
                        <option value="สมัครงานครู/บุคลากร (จ้างเหมาบริการ)">💼 สมัครงานครู/บุคลากร (จ้างเหมาบริการ)</option>
                        <option value="ตรวจสอบใบสมัครตกค้างในระบบ">🔍 ตรวจสอบใบสมัครตกค้างในระบบ</option>
                        <option value="สอบถามสิทธิ์เรียนฟรี/ค่าธรรมเนียม">💰 สอบถามสิทธิ์เรียนฟรี / ทุนการศึกษา</option>
                        <option value="ปรึกษาและสอบถามทั่วไป">💬 ปรึกษาและสอบถามทั่วไป</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        ข้อความหรือคำถามเพิ่มเติม (ถ้ามี)
                      </label>
                      <textarea
                        rows={2}
                        placeholder="เช่น สอบถามสาขาช่างยนต์ หรือช่วยดูใบสมัครที่ส่งเมื่อวานให้ด้วย..."
                        value={leadNotes}
                        onChange={(e) => setLeadNotes(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 focus:border-red-500 focus:outline-none bg-slate-50/50 font-medium resize-none"
                      />
                    </div>

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={leadSubmitting}
                        className="flex-1 bg-red-600 hover:bg-red-700 text-white font-extrabold py-2 px-3 rounded-xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{leadSubmitting ? "กำลังส่งข้อมูล..." : "ยืนยันส่งข้อมูลให้แอดมินโทรกลับ"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLeadForm(false)}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 px-3 rounded-xl transition cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            /* Regular Messages list */
            <div className="flex-grow overflow-y-auto p-3.5 bg-slate-50/60 space-y-3 scrollbar-thin">
              {/* Introductory greeting */}
              <div className="flex gap-2 max-w-[92%] items-start">
                <div className="w-7 h-7 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="bg-white text-slate-800 text-xs sm:text-sm p-3 rounded-2xl rounded-tl-none border border-slate-100 shadow-sm leading-relaxed font-medium space-y-2">
                  <p>
                    สวัสดีค่ะ! ยินดีต้อนรับสู่ **วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง** ค่ะ 😊
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-600">
                    ยินดีตอบข้อสงสัยการสมัครเรียน หลักสูตร ปวช./ปวส., สาขาวิชา, สิทธิ์เรียนฟรี, หรือการสมัครงานครู (จ้างเหมาบริการ ตามระเบียบพัสดุฯ) สอบถามได้เลยค่ะ
                  </p>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setShowLeadForm(true)}
                      className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 text-[10px] font-black px-2 py-1 rounded-md transition cursor-pointer flex items-center gap-1"
                    >
                      <PhoneCall className="w-3 h-3 text-red-600" />
                      <span>ฝากเบอร์ให้แอดมินโทรกลับ</span>
                    </button>
                    <a
                      href="https://line.me/R/ti/p/@269upyoc"
                      target="_blank"
                      rel="noreferrer"
                      className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[10px] font-bold px-2 py-1 rounded-md transition flex items-center gap-1"
                    >
                      <span>💬 LINE OA (@269upyoc)</span>
                    </a>
                  </div>
                </div>
              </div>

              {messages.map((m) => {
                const isUser = m.sender === "user";
                return (
                  <div
                    key={m.id}
                    className={`flex gap-2 max-w-[92%] ${isUser ? "ml-auto flex-row-reverse" : "mr-auto"}`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 shadow-sm ${
                        isUser ? "bg-slate-900 text-white" : "bg-red-100 text-red-700"
                      }`}
                    >
                      {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                    </div>
                    <div
                      className={`text-xs sm:text-sm p-3 rounded-2xl shadow-sm leading-relaxed ${
                        isUser
                          ? "bg-red-600 text-white rounded-tr-none font-medium"
                          : "bg-white text-slate-800 rounded-tl-none border border-slate-100 font-normal"
                      }`}
                    >
                      {renderMessageContent(m.text, isUser)}
                    </div>
                  </div>
                );
              })}

              {/* Loading / Typing states */}
              {loading && (
                <div className="flex gap-2 max-w-[85%]">
                  <div className="w-7 h-7 rounded-lg bg-red-100 text-red-700 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-white text-slate-400 text-xs p-3 rounded-2xl rounded-tl-none border border-slate-100 shadow-sm flex items-center gap-1">
                    <span>AI กำลังประมวลผลคำตอบ</span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "0ms" }}></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "150ms" }}></span>
                    <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: "300ms" }}></span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Quick Suggestion Chips */}
          {!showLeadForm && (
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setShowLeadForm(true)}
                className="whitespace-nowrap bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-black px-2.5 py-1 rounded-full border border-red-200 transition cursor-pointer flex items-center gap-1"
              >
                <span>📝</span> ฝากเบอร์ให้โทรกลับ
              </button>
              <button
                type="button"
                onClick={() => sendMessageText("ช่วยดูให้ด้วยว่า มีใบสมัครตกค้างในระบบหรือไม่")}
                className="whitespace-nowrap bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200 transition cursor-pointer flex items-center gap-1"
              >
                <span>🔍</span> ตรวจใบสมัครตกค้าง
              </button>
              <button
                type="button"
                onClick={() => sendMessageText("สอบถามการเปิดรับสมัครเรียน ปวช. และ ปวส. มีสาขาอะไรบ้าง")}
                className="whitespace-nowrap bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200 transition cursor-pointer flex items-center gap-1"
              >
                <span>🎓</span> สาขา ปวช./ปวส.
              </button>
              <button
                type="button"
                onClick={() => sendMessageText("สมัครงานครูและบุคลากร มีตำแหน่งอะไรเปิดรับบ้าง")}
                className="whitespace-nowrap bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-slate-200 transition cursor-pointer flex items-center gap-1"
              >
                <span>💼</span> รับสมัครครู
              </button>
            </div>
          )}

          {/* Input form */}
          {!showLeadForm && (
            <form
              onSubmit={handleSend}
              className="p-3 bg-white border-t border-slate-100 flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                placeholder="พิมพ์คำถาม หรือพิมพ์ชื่อ-เบอร์โทรเพื่อติดต่อกลับ..."
                className="flex-grow rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs sm:text-sm focus:border-red-500 focus:bg-white focus:outline-none transition font-medium"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="bg-red-600 hover:bg-red-700 text-white p-2.5 rounded-xl transition flex items-center justify-center shrink-0 shadow-md shadow-red-600/10 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
