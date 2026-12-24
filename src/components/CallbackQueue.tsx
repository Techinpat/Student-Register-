import React, { useState, useEffect } from "react";
import { 
  PhoneCall, Phone, Clock, CheckCircle2, AlertCircle, User, Calendar, 
  MessageSquare, Search, Filter, Check, Edit3, Trash2, Plus, RefreshCw, 
  ExternalLink, FileSpreadsheet, Sparkles, X, ChevronRight, ArrowUpDown
} from "lucide-react";

export interface CallbackLead {
  id: string;
  sessionId?: string;
  fullName: string;
  age?: string | number;
  phone: string;
  interest: string;
  notes?: string;
  source: string;
  status: "pending" | "contacting" | "contacted" | "resolved" | "cancelled";
  assignedAdmin?: string;
  followUpNotes?: string; // ได้คำตอบว่าอย่างไรบ้าง
  contactedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CallbackQueueProps {
  currentUser?: { name: string; role: string };
  onOpenChatSession?: (sessionId: string) => void;
}

export default function CallbackQueue({ currentUser, onOpenChatSession }: CallbackQueueProps) {
  const [callbacks, setCallbacks] = useState<CallbackLead[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  
  // Modal states
  const [editingItem, setEditingItem] = useState<CallbackLead | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  
  // Edit form state
  const [editStatus, setEditStatus] = useState<CallbackLead["status"]>("pending");
  const [editAdmin, setEditAdmin] = useState("");
  const [editFollowUpNotes, setEditFollowUpNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // New lead form state
  const [newName, setNewName] = useState("");
  const [newAge, setNewAge] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newInterest, setNewInterest] = useState("สมัครเรียน ปวช./ปวส.");
  const [newNotes, setNewNotes] = useState("");

  const fetchCallbacks = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/callbacks");
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.callbacks) {
          setCallbacks(data.callbacks);
        }
      }
    } catch (err) {
      console.error("Failed to fetch callbacks:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCallbacks();
    const interval = setInterval(fetchCallbacks, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenEdit = (item: CallbackLead) => {
    setEditingItem(item);
    setEditStatus(item.status || "pending");
    setEditAdmin(item.assignedAdmin || currentUser?.name || "");
    setEditFollowUpNotes(item.followUpNotes || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setSaving(true);
    try {
      const res = await fetch(`/api/callbacks/${editingItem.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          assignedAdmin: editAdmin.trim(),
          followUpNotes: editFollowUpNotes.trim()
        })
      });

      if (res.ok) {
        setEditingItem(null);
        await fetchCallbacks();
      } else {
        alert("บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } catch (err) {
      console.error("Failed to save callback:", err);
      alert("เกิดข้อผิดพลาดในการบันทึก");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      alert("กรุณากรอกชื่อและเบอร์โทรศัพท์");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/callbacks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: newName.trim(),
          age: newAge.trim(),
          phone: newPhone.trim(),
          interest: newInterest,
          notes: newNotes.trim(),
          source: "manual"
        })
      });

      if (res.ok) {
        setIsNewModalOpen(false);
        setNewName("");
        setNewAge("");
        setNewPhone("");
        setNewNotes("");
        await fetchCallbacks();
      } else {
        alert("เพิ่มข้อมูลไม่สำเร็จ");
      }
    } catch (err) {
      console.error("Failed to create callback:", err);
      alert("เกิดข้อผิดพลาดในการบันทึก");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("คุณแน่ใจหรือไม่ว่าต้องการลบรายการติดต่อกลับนี้?")) return;
    try {
      const res = await fetch(`/api/callbacks/${id}`, { method: "DELETE" });
      if (res.ok) {
        setCallbacks((prev) => prev.filter((c) => c.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete callback:", err);
    }
  };

  // Filtered callbacks
  const filtered = callbacks.filter((item) => {
    if (filterStatus !== "all" && item.status !== filterStatus) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.fullName?.toLowerCase().includes(q);
      const matchPhone = item.phone?.includes(q);
      const matchInterest = item.interest?.toLowerCase().includes(q);
      const matchOutcome = item.followUpNotes?.toLowerCase().includes(q);
      return matchName || matchPhone || matchInterest || matchOutcome;
    }
    return true;
  });

  // KPI counts
  const pendingCount = callbacks.filter((c) => c.status === "pending" || !c.status).length;
  const contactingCount = callbacks.filter((c) => c.status === "contacting").length;
  const contactedCount = callbacks.filter((c) => c.status === "contacted").length;
  const resolvedCount = callbacks.filter((c) => c.status === "resolved").length;

  const getStatusBadge = (status: CallbackLead["status"]) => {
    switch (status) {
      case "pending":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-amber-50 text-amber-800 border border-amber-200 animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            รอติดต่อกลับ
          </span>
        );
      case "contacting":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-blue-50 text-blue-800 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            กำลังติดต่อ / นัดหมาย
          </span>
        );
      case "contacted":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            ติดต่อแล้ว
          </span>
        );
      case "resolved":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black bg-purple-50 text-purple-800 border border-purple-200">
            <CheckCircle2 className="w-3 h-3 text-purple-600" />
            ได้ข้อสรุป / มอบตัวแล้ว
          </span>
        );
      case "cancelled":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
            ติดต่อไม่ได้ / ยกเลิก
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-red-800 via-red-700 to-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-900/60 border border-red-500/30 text-red-200 text-xs font-extrabold uppercase tracking-wider mb-2">
            <PhoneCall className="w-3.5 h-3.5 text-red-400" />
            ระบบจัดคิวงานติดต่อกลับ & ลีดผู้สนใจ (Leads Queue)
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
            คิวงานติดตามผล & บันทึกคำตอบผู้สมัคร
          </h2>
          <p className="text-red-100/90 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
            แจ้งเตือนและจัดคิวติดต่อกลับผู้ฝากข้อมูลผ่าน AI TRCT และช่องทางต่างๆ ตรวจสอบว่าแอดมินโทรติดต่อหรือยัง พร้อมบันทึกผลว่าได้คำตอบอย่างไร
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchCallbacks}
            disabled={loading}
            className="p-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="รีเฟรชข้อมูลคิวงาน"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setIsNewModalOpen(true)}
            className="bg-white text-red-700 hover:bg-red-50 font-black text-xs sm:text-sm px-4 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มรายการติดต่อกลับ</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div 
          onClick={() => setFilterStatus("pending")}
          className={`p-4 rounded-2xl border transition cursor-pointer shadow-sm ${
            filterStatus === "pending" ? "bg-amber-50 border-amber-300 ring-2 ring-amber-400" : "bg-white border-slate-100 hover:border-amber-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">⏳ รอติดต่อกลับ</span>
            <span className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {pendingCount}
          </div>
          <p className="text-[10px] text-amber-700 font-bold mt-1">ต้องรีบติดต่อโดยเร็ว</p>
        </div>

        <div 
          onClick={() => setFilterStatus("contacting")}
          className={`p-4 rounded-2xl border transition cursor-pointer shadow-sm ${
            filterStatus === "contacting" ? "bg-blue-50 border-blue-300 ring-2 ring-blue-400" : "bg-white border-slate-100 hover:border-blue-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">📞 กำลังติดต่อ / นัดหมาย</span>
            <span className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <Phone className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {contactingCount}
          </div>
          <p className="text-[10px] text-blue-700 font-bold mt-1">อยู่ระหว่างพูดคุยติดตาม</p>
        </div>

        <div 
          onClick={() => setFilterStatus("contacted")}
          className={`p-4 rounded-2xl border transition cursor-pointer shadow-sm ${
            filterStatus === "contacted" ? "bg-emerald-50 border-emerald-300 ring-2 ring-emerald-400" : "bg-white border-slate-100 hover:border-emerald-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">✅ ติดต่อแล้ว</span>
            <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {contactedCount}
          </div>
          <p className="text-[10px] text-emerald-700 font-bold mt-1">โทรคุยให้ข้อมูลแล้ว</p>
        </div>

        <div 
          onClick={() => setFilterStatus("resolved")}
          className={`p-4 rounded-2xl border transition cursor-pointer shadow-sm ${
            filterStatus === "resolved" ? "bg-purple-50 border-purple-300 ring-2 ring-purple-400" : "bg-white border-slate-100 hover:border-purple-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">🎉 ได้ข้อสรุป / มอบตัว</span>
            <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
            {resolvedCount}
          </div>
          <p className="text-[10px] text-purple-700 font-bold mt-1">สมัครเรียน/มอบตัวสำเร็จ</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto no-scrollbar">
          {[
            { id: "all", label: `ทั้งหมด (${callbacks.length})` },
            { id: "pending", label: `⏳ รอติดต่อ (${pendingCount})` },
            { id: "contacting", label: `📞 กำลังติดต่อ (${contactingCount})` },
            { id: "contacted", label: `✅ ติดต่อแล้ว (${contactedCount})` },
            { id: "resolved", label: `🎉 ได้ข้อสรุป (${resolvedCount})` }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                filterStatus === tab.id
                  ? "bg-red-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="ค้นหาชื่อ, เบอร์โทร, คำตอบ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs font-medium focus:border-red-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Leads Table / Card List */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <PhoneCall className="w-12 h-12 mx-auto text-slate-300 stroke-[1.5]" />
            <p className="font-extrabold text-sm text-slate-600">ไม่มีรายการติดต่อกลับในหมวดนี้</p>
            <p className="text-xs">เมื่อมีผู้ใช้งานฝากข้อมูลผ่าน AI TRCT หรือหน้าเว็บ ข้อมูลจะปรากฏที่นี่ทันที</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-extrabold">
                  <th className="p-3.5">ผู้ฝากข้อมูล / เบอร์โทร</th>
                  <th className="p-3.5">เรื่องที่สนใจ / รายละเอียด</th>
                  <th className="p-3.5">สถานะคิวงาน</th>
                  <th className="p-3.5">ผู้รับผิดชอบ</th>
                  <th className="p-3.5">บันทึกผลการติดต่อ ("ได้คำตอบว่าอย่างไรบ้าง")</th>
                  <th className="p-3.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  return (
                    <tr 
                      key={item.id} 
                      className={`hover:bg-slate-50/50 transition ${
                        item.status === "pending" ? "bg-amber-50/20" : ""
                      }`}
                    >
                      {/* Name & Phone */}
                      <td className="p-3.5 align-top">
                        <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                          {item.fullName}
                          {item.age && (
                            <span className="text-[10px] font-normal text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              อายุ {item.age} ปี
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5">
                          <a
                            href={`tel:${item.phone}`}
                            className="inline-flex items-center gap-1 font-mono font-bold text-xs text-blue-700 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-lg border border-blue-200 transition"
                            title="กดโทรออกทันที"
                          >
                            <Phone className="w-3 h-3 text-blue-600" />
                            {item.phone}
                          </a>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {new Date(item.createdAt).toLocaleString("th-TH", {
                              day: "numeric",
                              month: "short",
                              year: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit"
                            })} น.
                          </span>
                        </div>
                      </td>

                      {/* Interest & Notes */}
                      <td className="p-3.5 align-top max-w-xs">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 mb-1">
                          {item.interest}
                        </span>
                        {item.notes && (
                          <p className="text-slate-600 text-xs mt-1 leading-snug line-clamp-2">
                            {item.notes}
                          </p>
                        )}
                        {item.sessionId && onOpenChatSession && (
                          <button
                            type="button"
                            onClick={() => onOpenChatSession(item.sessionId!)}
                            className="text-[10px] font-bold text-red-600 hover:text-red-700 flex items-center gap-0.5 mt-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>ดูประวัติแชท</span>
                          </button>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-3.5 align-top">
                        {getStatusBadge(item.status)}
                      </td>

                      {/* Assigned Admin */}
                      <td className="p-3.5 align-top">
                        <div className="flex items-center gap-1 text-slate-700 font-semibold text-xs">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          <span>{item.assignedAdmin || <span className="text-slate-400 italic">ยังไม่มอบหมาย</span>}</span>
                        </div>
                      </td>

                      {/* Follow-up Notes ("ได้คำตอบว่าอย่างไรบ้าง") */}
                      <td className="p-3.5 align-top max-w-sm">
                        {item.followUpNotes ? (
                          <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-2.5 text-slate-800 space-y-1">
                            <p className="text-xs font-semibold leading-relaxed">
                              {item.followUpNotes}
                            </p>
                            {item.contactedAt && (
                              <p className="text-[9px] text-emerald-700 font-medium">
                                ติดต่อล่าสุด: {new Date(item.contactedAt).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} น.
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">
                            ยังไม่มีบันทึกคำตอบ (คลิก "จัดคิว & บันทึกคำตอบ")
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 align-top text-right space-x-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="bg-red-600 hover:bg-red-700 text-white font-extrabold px-3 py-1.5 rounded-xl shadow-sm transition inline-flex items-center gap-1 cursor-pointer active:scale-95"
                          title="บันทึกคำตอบและเปลี่ยนสถานะ"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>บันทึกผล</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 text-slate-300 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                          title="ลบรายการ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: Record Outcome & Edit Follow-up */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-scale-up space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-base text-slate-900">
                    บันทึกผลการติดต่อ & อัปเดตคิวงาน
                  </h4>
                  <p className="text-xs text-slate-500">
                    ผู้ติดต่อ: <span className="font-extrabold text-slate-800">{editingItem.fullName}</span> (โทร: {editingItem.phone})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  สถานะการติดตาม (Status)
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-bold focus:border-red-500 focus:outline-none"
                >
                  <option value="pending">⏳ รอติดต่อกลับ (Pending)</option>
                  <option value="contacting">📞 กำลังติดต่อ / นัดหมายวันคุย (Contacting)</option>
                  <option value="contacted">✅ ติดต่อแล้วเสร็จ (Contacted)</option>
                  <option value="resolved">🎉 ได้ข้อสรุป / สมัครหรือมอบตัวแล้ว (Resolved)</option>
                  <option value="cancelled">❌ ติดต่อไม่ได้ / ขอยกเลิก (Cancelled)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  เจ้าหน้าที่ผู้รับผิดชอบ / ผู้โทรติดต่อ
                </label>
                <input
                  type="text"
                  placeholder="เช่น อ.สมศักดิ์ หรือ แอดมินฝ่ายทะเบียน"
                  value={editAdmin}
                  onChange={(e) => setEditAdmin(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-semibold focus:border-red-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  บันทึกผลการติดต่อ ("ได้คำตอบว่าอย่างไรบ้าง") <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="เช่น โทรคุยแล้ว ผู้สมัครสนใจรอบโควตา ปวช. สาขาไฟฟ้า ได้แนะนำเรื่องสิทธิ์เรียนฟรี และนัดหมายเข้ามอบตัววันจันทร์ที่ 27 ต.ค. นี้"
                  value={editFollowUpNotes}
                  onChange={(e) => setEditFollowUpNotes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 font-medium focus:border-red-500 focus:outline-none resize-none leading-relaxed"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  บันทึกรายละเอียดคำตอบที่ได้จากผู้สมัคร เพื่อให้ทีมงานทุกคนสามารถติดตามความคืบหน้าได้ตรงกัน
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 font-bold transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black shadow-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{saving ? "กำลังบันทึก..." : "บันทึกผลการติดต่อ"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Create New Callback Manually */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-scale-up space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-black text-base text-slate-900">
                    เพิ่มรายการติดต่อกลับใหม่
                  </h4>
                  <p className="text-xs text-slate-500">กรอกข้อมูลผู้ติดต่อเพื่อจัดคิวงาน</p>
                </div>
              </div>
              <button
                onClick={() => setIsNewModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNew} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  ชื่อ - นามสกุล <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="เช่น สมศักดิ์ มีสุข"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold focus:border-red-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">อายุ (ปี)</label>
                  <input
                    type="number"
                    placeholder="เช่น 17"
                    value={newAge}
                    onChange={(e) => setNewAge(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    เบอร์โทรศัพท์ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="เช่น 0891234567"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono font-semibold focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">เรื่องที่สนใจ</label>
                <select
                  value={newInterest}
                  onChange={(e) => setNewInterest(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold focus:border-red-500 focus:outline-none"
                >
                  <option value="สมัครเรียน ปวช. (โควตา/ทั่วไป)">🎓 สมัครเรียน ปวช. (โควตา/ทั่วไป)</option>
                  <option value="สมัครเรียน ปวส. (โควตา/ทั่วไป)">🎓 สมัครเรียน ปวส. (โควตา/ทั่วไป)</option>
                  <option value="สมัครงานครู/บุคลากร (จ้างเหมาบริการ)">💼 สมัครงานครู/บุคลากร (จ้างเหมาบริการ)</option>
                  <option value="ตรวจสอบใบสมัครตกค้างในระบบ">🔍 ตรวจสอบใบสมัครตกค้างในระบบ</option>
                  <option value="สอบถามสิทธิ์เรียนฟรี/ค่าธรรมเนียม">💰 สอบถามสิทธิ์เรียนฟรี / ค่าเทอม</option>
                  <option value="ปรึกษาและสอบถามทั่วไป">💬 ปรึกษาและสอบถามทั่วไป</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">หมายเหตุเพิ่มเติม</label>
                <textarea
                  rows={2}
                  placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium focus:border-red-500 focus:outline-none resize-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black shadow-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>{saving ? "กำลังเพิ่ม..." : "เพิ่มคิวงาน"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
