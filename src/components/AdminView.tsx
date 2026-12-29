import React, { useState, useEffect } from "react";
import { 
  Users, CheckCircle, CheckCircle2, AlertCircle, Award, Search, Filter, 
  Download, Eye, Edit3, Trash2, Plus, ArrowRight, LogOut, 
  ShieldCheck, LayoutDashboard, FileSpreadsheet, Settings, 
  Grid, Clipboard, Calendar, BookOpen, RefreshCw, FileText,
  Database, UploadCloud, AlertTriangle, MessageSquare, Bot, Sparkles, Send, Printer,
  HelpCircle, Share2, QrCode, Copy, Check, ExternalLink, Code, ShieldAlert, CloudCheck, Flame, Save, X, Smartphone, Briefcase, Palette, PhoneCall,
  ZoomIn, ZoomOut, RotateCw, Image as ImageIcon
} from "lucide-react";
import TelegramBotManager from "./TelegramBotManager";
import CallbackQueue from "./CallbackQueue";
import { Registration, Department, AdminUser, CustomField, formatThaiBirthDateFull, getPersistentAppUrl, SocialChannelsConfig, TeacherApplication, TeacherPosition } from "../types";
import { PAO_LOGO_URL, COLLEGE_LOGO_URL, GDRIVE_DIRECT_URL, paoLogoSvgDataUri, collegeLogoSvgDataUri } from "../assets/logos";
import { 
  saveRegistrationToFirestore, 
  fetchRegistrationsFromFirestore, 
  updateRegistrationStatusInFirestore, 
  deleteRegistrationFromFirestore 
} from "../lib/firebase";
import { DEFAULT_MOCK_REGISTRATIONS } from "../data/mockRegistrations";

interface AdminViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  departments: Department[];
  customFields: CustomField[];
  onRefreshConfig: () => void;
}

export default function AdminView({ onNavigate, departments, customFields, onRefreshConfig }: AdminViewProps) {
  // Authentication states with persistent session in localStorage
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(() => {
    try {
      const saved = localStorage.getItem("trct_admin_session");
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error("Error reading saved admin session:", e);
    }
    return null;
  });
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [showQuickAccess, setShowQuickAccess] = useState(false);

  // Sync authentication state across tabs / components
  useEffect(() => {
    const handleAuthSync = () => {
      try {
        const saved = localStorage.getItem("trct_admin_session");
        setCurrentUser(saved ? JSON.parse(saved) : null);
      } catch (e) {
        setCurrentUser(null);
      }
    };
    window.addEventListener("trct_admin_auth_changed", handleAuthSync);
    window.addEventListener("storage", handleAuthSync);
    return () => {
      window.removeEventListener("trct_admin_auth_changed", handleAuthSync);
      window.removeEventListener("storage", handleAuthSync);
    };
  }, []);

  // Core administrative states
  const [activeTab, setActiveTab] = useState("dashboard");
  const [reportSubTab, setReportSubTab] = useState<"school" | "department" | "individual">("school");
  const [reportSearchQuery, setReportSearchQuery] = useState("");
  const [shareSubTab, setShareSubTab] = useState<"general" | "line" | "facebook" | "simulator" | "analytics">("general");
  const [registrations, setRegistrations] = useState<Registration[]>(DEFAULT_MOCK_REGISTRATIONS);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(false);

  const computedDashboard = dashboardData || {
    total: registrations.length,
    byDept: registrations.reduce((acc: any, r: any) => {
      const dept = r.department || r.major || 'ไม่ระบุ';
      acc[dept] = (acc[dept] || 0) + 1;
      return acc;
    }, {}),
    byLevel: registrations.reduce((acc: any, r: any) => {
      if (r.level) acc[r.level] = (acc[r.level] || 0) + 1;
      return acc;
    }, { 'ปวช.': 0, 'ปวส.': 0 }),
    byStatus: registrations.reduce((acc: any, r: any) => {
      const st = r.status || 'รอตรวจสอบ';
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    }, {}),
    avgGpa: registrations.length > 0 ? (registrations.reduce((sum, r) => sum + (parseFloat(r.gpa) || 0), 0) / registrations.length).toFixed(2) : '0.00',
    gpaRanges: { '< 2.00': 0, '2.00 - 2.49': 0, '2.50 - 2.99': 0, '3.00 - 3.49': 0, '3.50 - 4.00': 0 },
    recent: registrations.slice(0, 10).map(r => ({
      appId: r.appId,
      name: `${r.firstName || ''} ${r.lastName || ''}`.trim(),
      level: r.level,
      dept: r.department || r.major,
      createdAt: r.createdAt,
      status: r.status
    }))
  };
  const d = computedDashboard;

  const [filters, setFilters] = useState({
    round: "",
    level: "",
    dept: "",
    status: "",
    search: "",
    channel: "",
  });

  // Modal / Detail drawer states
  const [selectedReg, setSelectedReg] = useState<Registration | null>(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState<string>("");
  const [statusNotes, setStatusNotes] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [sendEmailCheck, setSendEmailCheck] = useState(true);

  // Sub-tab: Admin management states (Director only)
  const [adminList, setAdminList] = useState<AdminUser[]>([]);
  const [newAdmin, setNewAdmin] = useState({ email: "", role: "งานแนะแนว", name: "" });
  const [adminError, setAdminError] = useState<string | null>(null);

  // Sub-tab: Department management states
  const [editedDepts, setEditedDepts] = useState<Department[]>([]);
  const [newDept, setNewDept] = useState({ level: "ปวช." as "ปวช." | "ปวส.", code: "", name: "", active: true });
  const [deptError, setDeptError] = useState<string | null>(null);

  // Sub-tab: Custom fields states
  const [newField, setNewField] = useState({ label: "", type: "text" as any, required: false, optionsStr: "" });
  const [fieldError, setFieldError] = useState<string | null>(null);

  // Backup and Restore states
  const [backupLoading, setBackupLoading] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Share & QR Code states
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedShortLink, setCopiedShortLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  // Document and Photo preview modal state (resolves blank white background issue)
  const [docPreview, setDocPreview] = useState<{
    isOpen: boolean;
    title: string;
    applicantName: string;
    appId: string;
    field: string;
    url: string;
    fileName?: string;
    isTeacher?: boolean;
  } | null>(null);
  const [docZoom, setDocZoom] = useState<number>(1);
  const [docRotation, setDocRotation] = useState<number>(0);

  const handleOpenDocPreview = (
    docUrl: string, 
    title: string, 
    applicantName: string, 
    appId: string, 
    field: string,
    fileName?: string,
    isTeacher = false
  ) => {
    if (!docUrl) return;
    setDocZoom(1);
    setDocRotation(0);
    setDocPreview({
      isOpen: true,
      title,
      applicantName,
      appId,
      field,
      url: docUrl,
      fileName: fileName || `${appId}-${field}`,
      isTeacher
    });
  };

  const handleDownloadDoc = (docUrl: string, fileName: string, appId?: string, field?: string, isTeacher = false) => {
    if (!docUrl && (!appId || !field)) return;
    try {
      if (appId && field) {
        const basePath = isTeacher ? "/api/teacher/applications" : "/api/registrations";
        const link = document.createElement("a");
        link.href = `${basePath}/${encodeURIComponent(appId)}/documents/${encodeURIComponent(field)}?download=1`;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return;
      }

      if (docUrl.startsWith("data:")) {
        const arr = docUrl.split(',');
        const mimeMatch = arr[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr], { type: mime });
        let finalName = fileName;
        if (!finalName.includes('.')) {
          let ext = mime.split('/')[1] || 'bin';
          if (ext === 'jpeg') ext = 'jpg';
          finalName += `.${ext}`;
        }
        const blobUrl = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = finalName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
      } else {
        const link = document.createElement('a');
        link.href = docUrl;
        link.download = fileName;
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (err) {
      console.error("Error downloading file:", err);
      if (appId && field) {
        const basePath = isTeacher ? "/api/teacher/applications" : "/api/registrations";
        window.location.href = `${basePath}/${encodeURIComponent(appId)}/documents/${encodeURIComponent(field)}?download=1`;
      }
    }
  };

  const handleOpenDocInNewTab = (docUrl: string, appId?: string, field?: string, isTeacher = false) => {
    if (appId && field) {
      const basePath = isTeacher ? "/api/teacher/applications" : "/api/registrations";
      window.open(`${basePath}/${encodeURIComponent(appId)}/documents/${encodeURIComponent(field)}`, '_blank');
      return;
    }
    if (docUrl.startsWith("data:")) {
      try {
        const arr = docUrl.split(',');
        const mimeMatch = arr[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr], { type: mime });
        const blobUrl = window.URL.createObjectURL(blob);
        window.open(blobUrl, '_blank');
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
      } catch (e) {
        window.open(docUrl, '_blank');
      }
    } else {
      window.open(docUrl, '_blank');
    }
  };

  // Admission rounds configuration state
  const [admissionConfig, setAdmissionConfig] = useState<any>(null);
  const [loadingAdmissionConfig, setLoadingAdmissionConfig] = useState(false);
  const [savingAdmissionConfig, setSavingAdmissionConfig] = useState(false);
  const [admissionConfigSavedMsg, setAdmissionConfigSavedMsg] = useState<string | null>(null);

  const fetchAdmissionConfig = async () => {
    try {
      setLoadingAdmissionConfig(true);
      const res = await fetch("/api/settings/admission");
      const data = await res.json();
      if (data.success && data.admissionConfig) {
        setAdmissionConfig(data.admissionConfig);
      }
    } catch (e) {
      console.error("Error loading admission config:", e);
    } finally {
      setLoadingAdmissionConfig(false);
    }
  };

  const handleSaveAdmissionConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!admissionConfig) return;
    try {
      setSavingAdmissionConfig(true);
      setAdmissionConfigSavedMsg(null);
      const res = await fetch("/api/settings/admission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(admissionConfig),
      });
      const data = await res.json();
      if (data.success) {
        setAdmissionConfig(data.admissionConfig);
        setAdmissionConfigSavedMsg("บันทึกการตั้งค่ารอบรับสมัครสำเร็จ และซิงค์ขึ้น Cloud Firestore เรียบร้อยแล้ว");
        setTimeout(() => setAdmissionConfigSavedMsg(null), 4000);
      }
    } catch (err: any) {
      alert("❌ ไม่สามารถบันทึกได้: " + err.message);
    } finally {
      setSavingAdmissionConfig(false);
    }
  };

  // Social Channels (LINE OA & Facebook Messenger) configuration state
  const [socialChannels, setSocialChannels] = useState<SocialChannelsConfig | null>(null);
  const [loadingSocialChannels, setLoadingSocialChannels] = useState(false);
  const [savingSocialChannels, setSavingSocialChannels] = useState(false);
  const [socialSavedMsg, setSocialSavedMsg] = useState<string | null>(null);
  const [copiedLineLink, setCopiedLineLink] = useState(false);
  const [copiedFbLink, setCopiedFbLink] = useState(false);
  const [copiedFbTeacherLink, setCopiedFbTeacherLink] = useState(false);
  const [copiedRichMenuA, setCopiedRichMenuA] = useState(false);
  const [copiedGreetingMsg, setCopiedGreetingMsg] = useState(false);
  const [copiedFaqMsg, setCopiedFaqMsg] = useState(false);

  const fetchSocialChannels = async () => {
    try {
      setLoadingSocialChannels(true);
      const res = await fetch("/api/settings/social-channels");
      const data = await res.json();
      if (data.success && data.socialChannels) {
        setSocialChannels(data.socialChannels);
      }
    } catch (e) {
      console.error("Error loading social channels:", e);
    } finally {
      setLoadingSocialChannels(false);
    }
  };

  // Teacher Applications Admin State
  const [teacherApplications, setTeacherApplications] = useState<TeacherApplication[]>([]);
  const [loadingTeacherApps, setLoadingTeacherApps] = useState(false);
  const [selectedTeacherApp, setSelectedTeacherApp] = useState<TeacherApplication | null>(null);
  const [teacherSearchQuery, setTeacherSearchQuery] = useState("");
  const [teacherStatusFilter, setTeacherStatusFilter] = useState("");

  const fetchTeacherApplications = async () => {
    try {
      setLoadingTeacherApps(true);
      const res = await fetch("/api/teacher/applications");
      const data = await res.json();
      if (data.success && Array.isArray(data.applications)) {
        setTeacherApplications(data.applications);
      }
    } catch (e) {
      console.error("Failed fetching teacher applications:", e);
    } finally {
      setLoadingTeacherApps(false);
    }
  };

  const handleUpdateTeacherStatus = async (appId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/teacher/applications/${appId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (data.success) {
        setTeacherApplications(prev => prev.map(a => a.appId === appId ? { ...a, status: newStatus as any } : a));
        if (selectedTeacherApp?.appId === appId) {
          setSelectedTeacherApp(prev => prev ? { ...prev, status: newStatus as any } : null);
        }
      }
    } catch (e) {
      alert("ไม่สามารถปรับสถานะได้: " + e);
    }
  };

  const handleDeleteTeacherApp = async (appId: string) => {
    if (!window.confirm(`ยืนยันการลบใบสมัครครู/บุคลากร รหัส ${appId} หรือไม่?`)) return;
    try {
      const res = await fetch(`/api/teacher/applications/${appId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setTeacherApplications(prev => prev.filter(a => a.appId !== appId));
        if (selectedTeacherApp?.appId === appId) setSelectedTeacherApp(null);
      }
    } catch (e) {
      alert("ไม่สามารถลบใบสมัครได้: " + e);
    }
  };

  const handleToggleTeacherRecruitment = async (newIsOpen: boolean) => {
    if (!admissionConfig) return;
    try {
      const updated = {
        ...admissionConfig,
        teacherRecruitment: {
          ...(admissionConfig.teacherRecruitment || {}),
          isOpen: newIsOpen,
          status: newIsOpen ? "open" : "closed",
          updatedAt: new Date().toISOString()
        }
      };
      setAdmissionConfig(updated);
      const res = await fetch("/api/settings/admission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated)
      });
      const data = await res.json();
      if (data.success) {
        setAdmissionConfig(data.admissionConfig);
        alert(newIsOpen ? "🟢 เปิดระบบรับสมัครครูและบุคลากรเรียบร้อยแล้ว" : "🔒 ปิดระบบรับสมัครครูและบุคลากรชั่วคราวเรียบร้อยแล้ว");
      }
    } catch (e: any) {
      alert("ไม่สามารถเปลี่ยนสถานะได้: " + e.message);
    }
  };

  const handleSaveSocialChannels = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!socialChannels) return;
    try {
      setSavingSocialChannels(true);
      setSocialSavedMsg(null);
      const res = await fetch("/api/settings/social-channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(socialChannels),
      });
      const data = await res.json();
      if (data.success) {
        setSocialChannels(data.socialChannels);
        setSocialSavedMsg("✅ บันทึกการตั้งค่าช่องทาง LINE OA & Facebook Messenger สำเร็จ!");
        setTimeout(() => setSocialSavedMsg(null), 3500);
      }
    } catch (err: any) {
      alert("❌ ไม่สามารถบันทึกได้: " + err.message);
    } finally {
      setSavingSocialChannels(false);
    }
  };

  const handlePrintPoster = () => {
    const shareUrl = getPersistentAppUrl();
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(shareUrl)}`;

    const printWin = window.open("", "_blank");
    if (!printWin) return;

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>โปสเตอร์รับสมัครเรียน - วิทยาลัยเทคโนโลยีตากสินระยอง</title>
          <meta charset="utf-8" />
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;800;900&display=swap');
            body {
              font-family: 'Sarabun', sans-serif;
              margin: 0;
              padding: 40px;
              background: #ffffff;
              color: #0f172a;
              text-align: center;
            }
            .poster-card {
              max-width: 650px;
              margin: 0 auto;
              border: 3px solid #0f172a;
              border-radius: 24px;
              padding: 40px 30px;
              box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
            }
            .header-logos {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 20px;
              margin-bottom: 20px;
            }
            .header-logos img {
              height: 70px;
              width: auto;
            }
            .org-title {
              font-size: 16pt;
              font-weight: 800;
              color: #1e3a8a;
              margin: 0;
            }
            .org-sub {
              font-size: 11pt;
              color: #475569;
              margin-top: 4px;
            }
            .hero-banner {
              background: linear-gradient(135deg, #1e3a8a, #0f172a);
              color: #ffffff;
              padding: 20px;
              border-radius: 16px;
              margin: 24px 0;
            }
            .hero-title {
              font-size: 24pt;
              font-weight: 900;
              color: #fbbf24;
              margin: 0;
            }
            .hero-sub {
              font-size: 16pt;
              font-weight: 800;
              margin-top: 6px;
            }
            .slogan {
              font-size: 13pt;
              color: #38bdf8;
              font-weight: 600;
              margin-top: 6px;
            }
            .qr-box {
              background: #f8fafc;
              border: 2px dashed #cbd5e1;
              border-radius: 20px;
              padding: 24px;
              display: inline-block;
              margin: 16px 0;
            }
            .qr-img {
              width: 260px;
              height: 260px;
              border-radius: 12px;
            }
            .cta-text {
              font-size: 14pt;
              font-weight: 800;
              color: #dc2626;
              margin-top: 12px;
            }
            .url-box {
              font-family: monospace;
              font-size: 12pt;
              background: #e2e8f0;
              padding: 10px 18px;
              border-radius: 10px;
              display: inline-block;
              margin-top: 8px;
              font-weight: bold;
            }
            .footer-note {
              font-size: 10pt;
              color: #64748b;
              margin-top: 24px;
              border-top: 1px solid #e2e8f0;
              padding-top: 16px;
            }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="no-print" style="margin-bottom: 20px;">
            <button onclick="window.print()" style="padding: 12px 28px; background: #dc2626; color: white; font-weight: bold; border: none; border-radius: 10px; cursor: pointer; font-size: 14px;">
              🖨️ พิมพ์โปสเตอร์นี้ (Print Poster)
            </button>
          </div>
          <div class="poster-card">
            <div class="header-logos">
              <img src="${paoLogoSvgDataUri}" alt="อบจ.ระยอง" />
              <img src="${collegeLogoSvgDataUri}" alt="วิทยาลัยเทคโนโลยีตากสินระยอง" />
            </div>
            <div class="org-title">วิทยาลัยเทคโนโลยีตากสินระยอง</div>
            <div class="org-sub">สังกัดองค์การบริหารส่วนจังหวัดระยอง</div>

            <div class="hero-banner">
              <div class="hero-title">📢 เปิดรับสมัครนักเรียน นักศึกษาใหม่</div>
              <div class="hero-sub">ปีการศึกษา 2570 (ระดับ ปวช. และ ปวส.)</div>
              <div class="slogan">✨ เกิดระยอง เรียนระยอง ทำงานระยอง ✨</div>
            </div>

            <div class="cta-text">👉 สนใจสมัครเรียนออนไลน์ สแกน QR Code ด้านล่างนี้</div>

            <div class="qr-box">
              <img src="${qrImg}" class="qr-img" alt="QR Code รับสมัครเรียน" />
              <div class="cta-text" style="font-size: 11pt; color: #1e293b; margin-top: 10px;">
                หรือเข้าใช้งานผ่านลิงค์สมัครเรียน
              </div>
              <div class="url-box">${shareUrl}</div>
            </div>

            <div class="footer-note">
              <strong>สมัครฟรี ไม่มีค่าธรรมเนียม | รู้ผลอนุมัติรวดเร็วผ่านระบบออนไลน์</strong><br/>
              ศูนย์รับสมัคร งานแนะแนว โทร. 038-011244 | วิทยาลัยเทคโนโลยีตากสินระยอง
            </div>
          </div>
          <script>
            setTimeout(() => { window.print(); }, 800);
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  // SMTP & Notification configuration states
  const [smtpConfig, setSmtpConfig] = useState({
    host: "",
    port: "587",
    user: "",
    pass: "",
    from: "",
    collegeEmail: "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
    notifyCollegeOnRegister: true,
    notifyApplicantOnRegister: true,
  });
  const [notificationLogs, setNotificationLogs] = useState<any[]>([]);
  const [smtpLoading, setSmtpLoading] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpError, setSmtpError] = useState<string | null>(null);
  const [smtpSuccessMessage, setSmtpSuccessMessage] = useState<string | null>(null);

  const fetchNotificationLogs = async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.logs)) {
          setNotificationLogs(data.logs);
        }
      }
    } catch (e) {
      console.error("Error fetching notification logs:", e);
    }
  };

  const fetchSmtpConfig = async () => {
    setSmtpLoading(true);
    setSmtpError(null);
    try {
      const res = await fetch("/api/smtp-config");
      if (res.ok) {
        const data = await res.json();
        setSmtpConfig({
          host: data.host || "",
          port: String(data.port || "587"),
          user: data.user || "",
          pass: data.pass || "",
          from: data.from || "",
          collegeEmail: data.collegeEmail || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
          notifyCollegeOnRegister: data.notifyCollegeOnRegister !== false,
          notifyApplicantOnRegister: data.notifyApplicantOnRegister !== false,
        });
      } else {
        throw new Error("Failed to load SMTP configuration");
      }
      await fetchNotificationLogs();
    } catch (err: any) {
      setSmtpError(err.message || "Error loading SMTP configuration");
    } finally {
      setSmtpLoading(false);
    }
  };

  const handleSaveSmtpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmtpSaving(true);
    setSmtpError(null);
    setSmtpSuccessMessage(null);
    try {
      const res = await fetch("/api/smtp-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(smtpConfig),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSmtpSuccessMessage("บันทึกการตั้งค่าระบบแจ้งเตือนและอีเมลวิทยาลัยฯ เรียบร้อยแล้ว!");
          setTimeout(() => setSmtpSuccessMessage(null), 4000);
        } else {
          throw new Error("Failed to save SMTP configuration");
        }
      } else {
        throw new Error("Failed to save SMTP configuration");
      }
    } catch (err: any) {
      setSmtpError(err.message || "Error saving SMTP configuration");
    } finally {
      setSmtpSaving(false);
    }
  };

  const handleTestSmtpEmail = async () => {
    setSmtpTesting(true);
    setSmtpError(null);
    setSmtpSuccessMessage(null);
    try {
      // Save current config first so test uses latest collegeEmail
      await fetch("/api/smtp-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(smtpConfig),
      });
      const res = await fetch("/api/smtp-config/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSmtpSuccessMessage(data.message || "ส่งอีเมลทดสอบสำเร็จแล้ว!");
        await fetchNotificationLogs();
      } else {
        throw new Error(data.error || "ไม่สามารถส่งอีเมลทดสอบได้");
      }
    } catch (err: any) {
      setSmtpError(err.message || "เกิดข้อผิดพลาดในการส่งอีเมลทดสอบ");
    } finally {
      setSmtpTesting(false);
    }
  };

  // Chat AI states
  const [chats, setChats] = useState<any[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string>("");
  const [selectedChat, setSelectedChat] = useState<any | null>(null);
  const [adminReplyInput, setAdminReplyInput] = useState<string>("");
  const [loadingChats, setLoadingChats] = useState(false);
  const [replying, setReplying] = useState(false);

  // Fetch list of chats
  const fetchChats = async () => {
    try {
      const res = await fetch("/api/chats");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setChats(data.chats || []);
        }
      }
    } catch (err) {
      console.error("Error fetching chats:", err);
    }
  };

  // Fetch individual chat details
  const fetchChatDetails = async (id: string) => {
    if (!id) return;
    try {
      const res = await fetch(`/api/chats/${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSelectedChat(data.chat);
        }
      }
    } catch (err) {
      console.error("Error fetching chat details:", err);
    }
  };

  // Send reply from Admin
  const handleAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminReplyInput.trim() || !selectedChatId || replying) return;

    setReplying(true);
    const textToSend = adminReplyInput.trim();
    setAdminReplyInput("");

    try {
      const res = await fetch(`/api/chats/${selectedChatId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textToSend,
          sender: "admin",
          userName: currentUser ? currentUser.name : "แอดมินเจ้าหน้าที่"
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSelectedChat(data.chat);
          fetchChats(); // Refresh listing too
        }
      }
    } catch (err) {
      console.error("Error sending admin reply:", err);
    } finally {
      setReplying(false);
    }
  };

  // Toggle Auto Reply
  const handleToggleAutoReply = async (id: string) => {
    try {
      const res = await fetch(`/api/chats/${id}/toggle-auto`, {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setChats((prev) =>
            prev.map((c) => (c.id === id ? { ...c, autoReply: data.autoReply } : c))
          );
          if (selectedChatId === id) {
            setSelectedChat((prev: any) => prev ? { ...prev, autoReply: data.autoReply } : null);
          }
        }
      }
    } catch (err) {
      console.error("Error toggling auto reply:", err);
    }
  };

  // Delete chat session
  const handleDeleteChat = async (id: string) => {
    if (!window.confirm("คุณต้องการลบห้องแชทและประวัติการคุยนี้ใช่หรือไม่?")) return;
    try {
      const res = await fetch(`/api/chats/${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setChats((prev) => prev.filter((c) => c.id !== id));
        if (selectedChatId === id) {
          setSelectedChatId("");
          setSelectedChat(null);
        }
      }
    } catch (err) {
      console.error("Error deleting chat:", err);
    }
  };

  // Poll chats list when active
  useEffect(() => {
    if (activeTab === "chats" && currentUser) {
      fetchChats();
      const interval = setInterval(() => {
        fetchChats();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [activeTab, currentUser]);

  // Poll selected chat when active
  useEffect(() => {
    if (activeTab === "chats" && selectedChatId && currentUser) {
      fetchChatDetails(selectedChatId);
      const interval = setInterval(() => {
        fetchChatDetails(selectedChatId);
      }, 4000);
      return () => clearInterval(interval);
    }
  }, [activeTab, selectedChatId, currentUser]);

  // Fetch SMTP configuration when the tab becomes active
  useEffect(() => {
    if (activeTab === "smtp" && currentUser) {
      fetchSmtpConfig();
    }
  }, [activeTab, currentUser]);

  // Fetch admission rounds configuration when the tab becomes active
  useEffect(() => {
    if ((activeTab === "rounds" || activeTab === "dashboard" || activeTab === "teachers") && currentUser) {
      fetchAdmissionConfig();
    }
    if (activeTab === "teachers" && currentUser) {
      fetchTeacherApplications();
    }
  }, [activeTab, currentUser]);

  // Pending callbacks count state for notification badge & alert
  const [pendingCallbacksCount, setPendingCallbacksCount] = useState<number>(0);

  const fetchPendingCallbacksCount = async () => {
    try {
      const res = await fetch("/api/callbacks/pending-count");
      if (res.ok) {
        const data = await res.json();
        if (data.success && typeof data.pendingCount === "number") {
          setPendingCallbacksCount(data.pendingCount);
        }
      }
    } catch (e) {
      // quiet catch
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchPendingCallbacksCount();
      const interval = setInterval(fetchPendingCallbacksCount, 8000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  // Handle Quick Login for testers / admins
  const handleQuickLogin = (email: string, password?: string) => {
    setLoadingLogin(true);
    setLoginError(null);
    let isBackendAuthError = false;
    fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
      .then((res) => {
        const contentType = res.headers.get("content-type");
        if (!res.ok) {
          if (contentType && contentType.includes("application/json")) {
            isBackendAuthError = true;
            return res.json().then(errData => {
              throw new Error(errData.error || "สิทธิ์การเข้าถึงถูกปฏิเสธ");
            });
          }
          throw new Error("บัญชีถูกระงับหรือไม่มีสิทธิ์");
        }
        if (contentType && contentType.includes("application/json")) {
          return res.json();
        }
        throw new Error("ตรวจพบหน้าเว็บจำลองแคชเก่า กรุณากดปุ่มรีเฟรชหน้าเบราว์เซอร์ของคุณ (กด F5 หรือ Ctrl+F5) เพื่อโหลดระบบรับสมัครอัปเดตล่าสุด");
      })
      .then((data) => {
        if (data && data.success && data.admin) {
          // Persist session to localStorage so page switching or refreshing never loses login state
          try {
            localStorage.setItem("trct_admin_session", JSON.stringify(data.admin));
            window.dispatchEvent(new Event("trct_admin_auth_changed"));
          } catch (e) {
            console.error("Error saving admin session:", e);
          }
          setCurrentUser(data.admin);
          setLoginEmail("");
          setLoginPassword("");
        }
      })
      .catch((err) => {
        if (isBackendAuthError) {
          setLoginError(err.message || "สิทธิ์การเข้าถึงถูกปฏิเสธ");
          return;
        }
        // Fallback for static hosting (GitHub Pages) where backend server is not running
        const rawInput = (email || "").trim().toLowerCase();
        const fullEmailInput = rawInput.includes("@") ? rawInput : `${rawInput}@trct.ac.th`;
        const userPass = (password || "").trim();
        const defaultAdmins = [
          { email: "admin@trct.ac.th", role: "แอดมินหลัก", name: "นายธนดล รวยระรื่น (แอดมินหลัก)", password: "trct_admin" },
          { email: "director@trct.ac.th", role: "ผู้อำนวยการ", name: "นางสาวสุปราณี เสาวคนธ์ (ผู้อำนวยการวิทยาลัยฯ)", password: "trct_director" },
          { email: "deputy@trct.ac.th", role: "รองผู้อำนวยการ", name: "นายสุชาติ หมอยาดี (รองผู้อำนวยการ)", password: "trct_deputy" },
          { email: "vice_director@trct.ac.th", role: "รองผู้อำนวยการ", name: "นายสุชาติ หมอยาดี (รองผู้อำนวยการ)", password: "trct_vdirector" },
          { email: "academic@trct.ac.th", role: "กลุ่มงานวิชาการ", name: "นางสาวศิริวดี ภูมี (หัวหน้ากลุ่มงานวิชาการ)", password: "trct_academic" },
          { email: "student_affairs@trct.ac.th", role: "กลุ่มงานพัฒนานักเรียน นักศึกษา", name: "นางสาวกัญญลักษณ์ ขอบอรัญเลิศสิน (หัวหน้ากลุ่มงานพัฒนาฯ)", password: "trct_student" },
          { email: "student_dev@trct.ac.th", role: "กลุ่มงานพัฒนานักเรียน นักศึกษา", name: "นางสาวกัญญลักษณ์ ขอบอรัญเลิศสิน (หัวหน้างานพัฒนานักเรียนฯ)", password: "trct_sdev" },
          { email: "resource@trct.ac.th", role: "กลุ่มงานบริหารทรัพยากร", name: "นางสาวธนพร สิงห์เสนา (หัวหน้ากลุ่มงานบริหารทรัพยากร)", password: "trct_resource" },
          { email: "planning@trct.ac.th", role: "กลุ่มงานแผนงานและงบประมาณ", name: "นายเตชินทร์พัฒน์ แสงประจักร (หัวหน้ากลุ่มงานแผนงานฯ)", password: "trct_planning" },
          { email: "strategy@trct.ac.th", role: "กลุ่มงานกลยุทธ์และความร่วมมือ", name: "นางสาวภัคธินันท์ ฉัตรสิริสันต์ (หัวหน้ากลุ่มงานกลยุทธ์ฯ)", password: "trct_strategy" },
          { email: "guidance@trct.ac.th", role: "งานแนะแนว", name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", password: "trct_guidance" },
          { email: "guidance_officer@trct.ac.th", role: "งานแนะแนว", name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", password: "trct_guidance2" },
          { email: "panyaporn@trct.ac.th", role: "งานแนะแนว", name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", password: "trct_panyaporn" },
          { email: "piyamas@trct.ac.th", role: "งานแนะแนว", name: "นางสาวปิยมาศ ธรรมหลวง (ผู้ช่วยเจ้าหน้าที่แนะแนว)", password: "trct_piyamas" },
          { email: "guidance_assistant@trct.ac.th", role: "งานแนะแนว", name: "นางสาวปิยมาศ ธรรมหลวง (ผู้ช่วยเจ้าหน้าที่แนะแนว)", password: "trct_assistant" },
          { email: "patiphan@trct.ac.th", role: "งานทะเบียน", name: "นายปฏิภาณ สิงห์เขต (เจ้าหน้าที่งานทะเบียน)", password: "trct_patiphan" },
          { email: "reg_guidance@trct.ac.th", role: "งานทะเบียน", name: "นายปฏิภาณ สิงห์เขต (เจ้าหน้าที่งานทะเบียน)", password: "trct_regguidance" },
          { email: "pimchanok@trct.ac.th", role: "งานทะเบียน", name: "นางสาวพิมพ์ชนก แพรกทอง (เจ้าหน้าที่งานทะเบียน)", password: "trct_pimchanok" },
          { email: "reg_officer@trct.ac.th", role: "งานทะเบียน", name: "นางสาวพิมพ์ชนก แพรกทอง (เจ้าหน้าที่งานทะเบียน)", password: "trct_reg" },
          { email: "ailada@trct.ac.th", role: "งานการเงิน", name: "นางสาวไอลดา กอเซ็ม (หัวหน้างานการเงิน)", password: "trct_ailada" },
          { email: "finance_head@trct.ac.th", role: "งานการเงิน", name: "นางสาวไอลดา กอเซ็ม (หัวหน้างานการเงิน)", password: "trct_finhead" },
          { email: "phakaporn@trct.ac.th", role: "งานการเงิน", name: "นางสาวภคพร บุญระยอง (เจ้าหน้าที่การเงิน)", password: "trct_phakaporn" },
          { email: "finance_officer@trct.ac.th", role: "งานการเงิน", name: "นางสาวภคพร บุญระยอง (เจ้าหน้าที่การเงิน)", password: "trct_finance" }
        ];
        const matched = defaultAdmins.find(a =>
          a.email.toLowerCase() === fullEmailInput ||
          a.email.toLowerCase() === rawInput ||
          a.email.toLowerCase().split("@")[0] === rawInput
        );
        if (!matched) {
          setLoginError("ไม่พบบัญชีผู้ใช้นี้ในระบบ กรุณาตรวจสอบชื่อผู้ใช้หรืออีเมล");
          return;
        }
        if (!userPass || userPass.toLowerCase() !== matched.password.toLowerCase()) {
          setLoginError("รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบรหัสผ่านอีกครั้ง");
          return;
        }
        const adminObj: AdminUser = {
          email: matched.email,
          role: matched.role,
          name: matched.name,
          active: true,
          createdAt: new Date().toISOString()
        };
        try {
          localStorage.setItem("trct_admin_session", JSON.stringify(adminObj));
          window.dispatchEvent(new Event("trct_admin_auth_changed"));
        } catch (e) {
          console.error(e);
        }
        setCurrentUser(adminObj);
        setLoginEmail("");
        setLoginPassword("");
      })
      .finally(() => setLoadingLogin(false));
  };

  // Explicit Logout Handler
  const handleLogout = () => {
    try {
      localStorage.removeItem("trct_admin_session");
      window.dispatchEvent(new Event("trct_admin_auth_changed"));
    } catch (e) {
      console.error(e);
    }
    setCurrentUser(null);
  };

  const handleManualLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail) return;
    handleQuickLogin(loginEmail, loginPassword);
  };

  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<string>("พร้อมใช้งาน 100%");

  // Fetch Admin dashboard & registrations data with Firestore Auto-Sync
  const loadAdminData = async () => {
    if (!currentUser) return;
    setLoadingData(true);
    
    try {
      // 1. Fetch registrations from backend
      const res = await fetch("/api/registrations");
      const serverRegs: Registration[] = res.ok ? await res.json() : [];

      // 2. Fetch registrations from permanent Google Firestore
      let firestoreRegs: Registration[] = [];
      try {
        firestoreRegs = await fetchRegistrationsFromFirestore();
      } catch (fErr) {
        console.warn("Firestore fetch notice:", fErr);
      }

      // 3. Merge both collections by appId (Firestore takes priority or combines missing records)
      const mergedMap = new Map<string, Registration>();
      serverRegs.forEach((r) => {
        if (r.appId) mergedMap.set(r.appId, r);
      });
      firestoreRegs.forEach((r) => {
        if (r.appId) mergedMap.set(r.appId, r);
      });

      const mergedList = Array.from(mergedMap.values()).sort((a, b) => {
        const timeA = new Date(a.createdAt || 0).getTime();
        const timeB = new Date(b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      setRegistrations(mergedList);

      // Auto-save any local records that aren't yet in Firestore
      if (firestoreRegs.length < mergedList.length) {
        const firestoreAppIds = new Set(firestoreRegs.map((f) => f.appId));
        mergedList.forEach((item) => {
          if (!firestoreAppIds.has(item.appId)) {
            saveRegistrationToFirestore(item).catch(() => {});
          }
        });
      }
    } catch (err) {
      console.error("Error loading registrations:", err);
    }

    // Fetch dashboard stats
    fetch("/api/dashboard?year=2570")
      .then((res) => res.json())
      .then((data) => setDashboardData(data))
      .catch((err) => console.error(err))
      .finally(() => setLoadingData(false));

    // Fetch admins list
    fetch("/api/admins")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setAdminList(data);
        } else if (data && Array.isArray(data.admins)) {
          setAdminList(data.admins);
        } else {
          setAdminList([]);
        }
      })
      .catch((err) => {
        console.error("Error fetching admins:", err);
        setAdminList([]);
      });
  };

  // Manual one-click sync with Google Cloud Firestore
  const handleSyncFirestore = async () => {
    setSyncingFirestore(true);
    try {
      // 1. Save all current registrations to Firestore
      let syncedCount = 0;
      for (const reg of registrations) {
        await saveRegistrationToFirestore(reg);
        syncedCount++;
      }

      // 2. Fetch fresh list from Firestore
      const firestoreRegs = await fetchRegistrationsFromFirestore();
      if (firestoreRegs.length > 0) {
        const mergedMap = new Map<string, Registration>();
        registrations.forEach((r) => { if (r.appId) mergedMap.set(r.appId, r); });
        firestoreRegs.forEach((r) => { if (r.appId) mergedMap.set(r.appId, r); });
        setRegistrations(Array.from(mergedMap.values()));
      }

      setFirestoreStatus(`ซิงค์ข้อมูล ${syncedCount} รายการเรียบร้อย`);
      alert(`🎉 เชื่อมต่อและซิงค์ฐานข้อมูล Google Cloud Firestore สำเร็จ 100%!\n\nจำนวนข้อมูลที่ซิงค์: ${syncedCount} รายการ\nข้อมูลทั้งหมดจะคงอยู่อย่างถาวรปลอดภัยใน Google Cloud`);
    } catch (error: any) {
      alert("❌ เกิดข้อผิดพลาดในการซิงค์: " + error.message);
    } finally {
      setSyncingFirestore(false);
    }
  };

  useEffect(() => {
    loadAdminData();
    setEditedDepts(departments);
  }, [currentUser, departments]);

  // Handle Status Update Submit
  const [showEditRegModal, setShowEditRegModal] = useState(false);
  const [editRegForm, setEditRegForm] = useState<Partial<Registration>>({});
  const [savingEditReg, setSavingEditReg] = useState(false);

  // Quick Add / Restore Applicant State
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);
  const [savingQuickAdd, setSavingQuickAdd] = useState(false);
  const [quickAddForm, setQuickAddForm] = useState({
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
    status: "รอตรวจสอบ",
  });

  const handleQuickAddApplicant = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = quickAddForm.idCard.replace(/[-\s]/g, "");
    if (cleanId.length !== 13 || isNaN(Number(cleanId))) {
      alert("กรุณากรอกเลขประจำตัวประชาชนให้ครบ 13 หลัก");
      return;
    }
    if (!quickAddForm.firstName.trim() || !quickAddForm.lastName.trim()) {
      alert("กรุณากรอกชื่อและนามสกุลผู้สมัคร");
      return;
    }

    setSavingQuickAdd(true);
    try {
      const res = await fetch("/api/registrations/quick-restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...quickAddForm,
          idCard: cleanId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "ไม่สามารถบันทึกข้อมูลได้");
      }

      if (data.registration) {
        await saveRegistrationToFirestore(data.registration);
        setRegistrations((prev) => {
          const exists = prev.some((r) => r.appId === data.registration.appId);
          return exists
            ? prev.map((r) => (r.appId === data.registration.appId ? data.registration : r))
            : [...prev, data.registration];
        });
      }
      setShowQuickAddModal(false);
      setQuickAddForm({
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
        status: "รอตรวจสอบ",
      });
      loadAdminData();
      alert(`✅ บันทึก/กู้คืนข้อมูลผู้สมัครสำเร็จ!\nเลขที่ใบสมัคร: ${data.registration?.appId}\nซิงค์ขึ้นฐานข้อมูล Google Cloud Firestore เรียบร้อยแล้ว`);
    } catch (err: any) {
      alert("❌ เกิดข้อผิดพลาด: " + err.message);
    } finally {
      setSavingQuickAdd(false);
    }
  };

  const handleOpenEditReg = (reg: Registration) => {
    setEditRegForm({ ...reg });
    setShowEditRegModal(true);
  };

  const handleSaveEditReg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReg) return;
    setSavingEditReg(true);
    try {
      const response = await fetch(`/api/registrations/${encodeURIComponent(selectedReg.appId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editRegForm),
      });
      const data = await response.json();
      if (response.ok && data.registration) {
        await saveRegistrationToFirestore(data.registration);
        setRegistrations((prev) => prev.map((r) => (r.appId === selectedReg.appId ? data.registration : r)));
        setSelectedReg(data.registration);
        setShowEditRegModal(false);
        loadAdminData();
        alert(`✅ บันทึกการแก้ไขข้อมูลผู้สมัคร (${selectedReg.appId}) และซิงค์ขึ้น Cloud Firestore เรียบร้อยแล้ว`);
      } else {
        alert(`❌ ไม่สามารถบันทึกข้อมูลได้: ${data.error || "เกิดข้อผิดพลาด"}`);
      }
    } catch (err: any) {
      alert("❌ เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: " + err.message);
    } finally {
      setSavingEditReg(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!selectedReg) return;
    setUpdatingStatus(true);
    try {
      const response = await fetch(`/api/registrations/${selectedReg.appId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, notes: statusNotes, notifyEmail: sendEmailCheck }),
      });

      // Update in Google Cloud Firestore as well
      updateRegistrationStatusInFirestore(selectedReg.appId, newStatus, statusNotes).catch((e) =>
        console.error("Firestore status update error:", e)
      );

      if (response.ok) {
        const result = await response.json();
        // Update local arrays
        setRegistrations((prev) =>
          prev.map((r) => (r.appId === selectedReg.appId ? result.registration : r))
        );
        setSelectedReg(result.registration);
        setShowStatusModal(false);
        loadAdminData(); // Refresh counts

        if (sendEmailCheck) {
          if (result.emailResult?.success) {
            alert(`✅ ปรับสถานะเป็น "${newStatus}" เรียบร้อยแล้ว\n✉️ ส่งอีเมลแจ้งเตือนถึงผู้สมัครที่ ${result.registration.email} แล้ว\n🔥 ซิงค์ Google Firestore เรียบร้อย`);
          } else if (result.emailResult) {
            alert(`✅ ปรับสถานะเรียบร้อยแล้ว\n⚠️ แต่อีเมลแจ้งเตือนไม่ส่ง: ${result.emailResult.reason || result.emailResult.error || "ไม่ได้ระบุอีเมล"}`);
          }
        } else {
          alert(`✅ บันทึกอัปเดตสถานะเป็น "${newStatus}" เรียบร้อยแล้ว (อัปเดตบน Google Firestore ด้วย)`);
        }
      }
    } catch (e) {
      console.error(e);
      alert("เกิดข้อผิดพลาดในการปรับสถานะ");
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Handle Delete Registration
  const handleDeleteRegistration = async (appId: string) => {
    if (!window.confirm(`⚠️ คุณแน่ใจหรือไม่ว่าต้องการลบใบสมัครเลขที่ "${appId}" ออกจากระบบ? (การดำเนินการนี้จะลบทั้งในเซิร์ฟเวอร์และ Google Cloud Firestore ถาวร)`)) {
      return;
    }

    try {
      // 1. Delete on server API
      const res = await fetch(`/api/registrations/${appId}`, {
        method: "DELETE",
      });

      // 2. Delete on Google Cloud Firestore
      await deleteRegistrationFromFirestore(appId);

      // 3. Update state
      setRegistrations((prev) => prev.filter((r) => r.appId !== appId));
      if (selectedReg?.appId === appId) {
        setSelectedReg(null);
      }
      alert(`🗑️ ลบข้อมูลใบสมัคร ${appId} เรียบร้อยแล้ว`);
      loadAdminData();
    } catch (err: any) {
      console.error(err);
      alert("เกิดข้อผิดพลาดในการลบข้อมูล: " + err.message);
    }
  };

  // Upload/Attach photo or document for applicant
  const [uploadingAttachment, setUploadingAttachment] = useState<string | null>(null);
  const handleAdminUploadAttachment = async (
    appId: string, 
    field: "photoUrl" | "goodConductDocUrl" | "transcriptDocUrl" | "idCardDocUrl" | "houseRegDocUrl" | "parentIdCardDocUrl" | "sportsDocUrl", 
    file: File
  ) => {
    setUploadingAttachment(field);
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64 = e.target?.result as string;
        if (!base64) return;

        try {
          const resp = await fetch(`/api/registrations/${encodeURIComponent(appId)}/attachments`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ [field]: base64 }),
          });
          const data = await resp.json();
          if (resp.ok && data.registration) {
            // Also sync to Cloud Firestore
            await saveRegistrationToFirestore(data.registration);
            
            // Update state
            setRegistrations((prev) => prev.map((r) => r.appId === appId ? data.registration : r));
            if (selectedReg?.appId === appId) {
              setSelectedReg(data.registration);
            }
            alert(`✅ บันทึกไฟล์แนบเรียบร้อยและซิงค์ขึ้น Cloud Firestore ถาวรแล้ว`);
          } else {
            alert("เกิดข้อผิดพลาดในการบันทึกไฟล์");
          }
        } catch (err: any) {
          console.error(err);
          alert("เกิดข้อผิดพลาดในการอัปโหลดไฟล์: " + err.message);
        } finally {
          setUploadingAttachment(null);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      console.error(err);
      setUploadingAttachment(null);
    }
  };

  // Resend notification / application copy email manually (to both applicant and college email)
  const handleResendEmail = async (appId: string, type: "status" | "confirmation", customTargetEmail?: string) => {
    try {
      const res = await fetch(`/api/registrations/${encodeURIComponent(appId)}/resend-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          targetEmail: customTargetEmail,
          sendToCollege: true,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.registration) {
          setRegistrations((prev) => prev.map((r) => (r.appId === appId ? data.registration : r)));
          if (selectedReg?.appId === appId) {
            setSelectedReg(data.registration);
          }
        }
        fetchNotificationLogs();
        alert(`✉️ ${data.message || "ส่งสำเนาใบสมัครและอีเมลแจ้งเตือนเรียบร้อยแล้ว"}`);
      } else {
        alert(`❌ ไม่สามารถส่งอีเมลได้: ${data.error || "เกิดข้อผิดพลาด"}`);
      }
    } catch (err: any) {
      alert("❌ เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    }
  };

  // Add Admin User
  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!newAdmin.email || !newAdmin.name) {
      setAdminError("กรุณากรอกอีเมลและชื่อจริงของผู้ดูแล");
      return;
    }
    try {
      const response = await fetch("/api/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newAdmin),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "เกิดข้อผิดพลาดในการแต่งตั้งผู้ดูแล");
      
      if (data && Array.isArray(data.admins)) {
        setAdminList(data.admins);
      } else if (Array.isArray(data)) {
        setAdminList(data);
      } else {
        loadAdminData();
      }
      setNewAdmin({ email: "", role: "งานแนะแนว", name: "" });
    } catch (err: any) {
      setAdminError(err.message || "ไม่สามารถแต่งตั้งผู้ดูแลระบบได้");
    }
  };

  // Toggle Admin User Status
  const handleToggleAdminActive = async (email: string, currentActive: boolean) => {
    try {
      const response = await fetch(`/api/admins/${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !currentActive }),
      });
      const data = await response.json();
      if (response.ok && data.admins) {
        setAdminList(data.admins);
      } else {
        loadAdminData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Delete Admin User
  const handleDeleteAdmin = async (email: string) => {
    if (email === currentUser?.email) {
      alert("ไม่สามารถลบบัญชีผู้ใช้ของตนเองที่กำลังใช้งานอยู่ได้");
      return;
    }
    if (!window.confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบบัญชีผู้ดูแล ${email} ออกจากระบบ?`)) return;
    try {
      const response = await fetch(`/api/admins/${encodeURIComponent(email)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (response.ok && data.admins) {
        setAdminList(data.admins);
      } else {
        loadAdminData();
      }
    } catch (e) {
      console.error("Error deleting admin:", e);
    }
  };

  // Add Department
  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptError(null);
    if (!newDept.code || !newDept.name) {
      setDeptError("กรุณากรอกรหัสสาขาและชื่อวิชา");
      return;
    }
    try {
      const response = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newDept),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "เกิดข้อผิดพลาด");
      
      onRefreshConfig(); // refresh globally
      setNewDept({ level: "ปวช.", code: "", name: "", active: true });
    } catch (err: any) {
      setDeptError(err.message);
    }
  };

  // Toggle Department Active
  const handleToggleDept = async (index: number) => {
    const updated = editedDepts.map((d, idx) => idx === index ? { ...d, active: !d.active } : d);
    try {
      const response = await fetch("/api/departments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
      if (response.ok) {
        onRefreshConfig();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Add Custom Field
  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    if (!newField.label) {
      setFieldError("กรุณากรอกชื่อหัวข้อคำถาม");
      return;
    }
    const options = newField.optionsStr
      ? newField.optionsStr.split(",").map((o) => o.trim()).filter(Boolean)
      : [];

    try {
      const response = await fetch("/api/custom-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newField.label,
          type: newField.type,
          required: newField.required,
          options,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "เกิดข้อผิดพลาด");
      
      onRefreshConfig();
      setNewField({ label: "", type: "text", required: false, optionsStr: "" });
    } catch (err: any) {
      setFieldError(err.message);
    }
  };

  // Delete Custom Field
  const handleDeleteCustomField = async (id: string) => {
    if (!confirm("คุณแน่ใจว่าต้องการลบคำถามนี้ออกจากฟอร์มสมัครเรียน?")) return;
    try {
      const response = await fetch(`/api/custom-fields/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        onRefreshConfig();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Export registrations as CSV (supports Thai Excel encoding perfectly!)
  const handleExportCSV = () => {
    if (filteredRegs.length === 0) return;

    const headers = [
      "เลขที่ใบสมัคร", "ปีการศึกษา", "รอบ", "ระดับชั้น", "สาขาวิชาที่สมัคร", "ช่องทางการสมัคร", "วันที่สมัคร",
      "คำนำหน้า", "ชื่อ", "นามสกุล", "เบอร์โทรศัพท์", "เกรดเฉลี่ย GPA", "สถานะ", "หมายเหตุ"
    ];

    const rows = filteredRegs.map((r) => [
      r.appId, r.academicYear, r.round, r.level, r.department, r.channel || "Web Direct", r.createdAt ? new Date(r.createdAt).toLocaleDateString("th-TH") : "",
      r.title, r.firstName, r.lastName, r.phone, r.gpa, r.status, r.notes || ""
    ]);

    let csvContent = "\ufeff"; // BOM for Thai Excel
    csvContent += headers.join(",") + "\n";
    rows.forEach((row) => {
      csvContent += row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(",") + "\n";
    });

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `รายงานผู้สมัคร_ตากสินระยอง_2570.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download complete system backup file (JSON)
  const handleDownloadBackup = async () => {
    setBackupLoading(true);
    setBackupMessage(null);
    try {
      const response = await fetch("/api/backup");
      if (!response.ok) throw new Error("ไม่สามารถดาวน์โหลดไฟล์สำรองข้อมูลได้");
      const result = await response.json();
      
      if (result.success && result.data) {
        // Download the database part
        const backupDataStr = JSON.stringify(result.data, null, 2);
        const blob = new Blob([backupDataStr], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        
        const now = new Date();
        const dateStr = now.toISOString().split("T")[0];
        const timeStr = now.toTimeString().split(" ")[0].replace(/:/g, "-").slice(0, 5);
        
        link.setAttribute("href", url);
        link.setAttribute("download", `TRCT_Admission_Backup_${dateStr}_${timeStr}.json`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        setBackupMessage({
          text: "สำรองข้อมูลทั้งหมดเรียบร้อยแล้ว! ไฟล์สำรองข้อมูลดาวน์โหลดไปยังเครื่องของท่านสำเร็จ",
          type: "success"
        });
      } else {
        throw new Error(result.error || "เกิดข้อผิดพลาดในการรับข้อมูลแบ็กอัป");
      }
    } catch (e: any) {
      console.error(e);
      setBackupMessage({
        text: "ล้มเหลว: " + e.message,
        type: "error"
      });
    } finally {
      setBackupLoading(false);
    }
  };

  // Restore system from uploaded backup file
  const handleUploadRestore = async (file: File) => {
    if (!file) return;
    
    const confirmRestore = window.confirm(
      "⚠️ คำเตือนสำคัญ!\n\nคุณต้องการกู้คืนระบบทั้งหมดใช่หรือไม่? การกู้คืนจะเขียนทับข้อมูลผู้สมัครทุกคน สาขาวิชาทั้งหมด บัญชีผู้ดูแล และฟิลด์พิเศษในปัจจุบันทันที การดำเนินการนี้ไม่สามารถย้อนกลับได้"
    );
    if (!confirmRestore) return;

    setRestoreLoading(true);
    setBackupMessage(null);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        let parsed = JSON.parse(text);
        
        // Support both wrapped backup structure or raw DB structure
        let dataToRestore = parsed;
        if (parsed.data && parsed.success) {
          dataToRestore = parsed.data;
        }

        // Validate basic structure
        if (!dataToRestore.registrations || !dataToRestore.departments || !dataToRestore.admins || !dataToRestore.customFields) {
          throw new Error("ไฟล์ไม่ใช่โครงสร้างสำรองข้อมูลที่ถูกต้อง (ขาดข้อมูลผู้สมัคร, สาขาวิชา, สิทธิ์, หรือฟิลด์พิเศษ)");
        }

        const response = await fetch("/api/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: dataToRestore }),
        });

        const result = await response.json();
        if (result.success) {
          setBackupMessage({
            text: "🎉 กู้คืนข้อมูลระบบสำเร็จ! ระบบและฐานข้อมูลทั้งหมดได้รับการอัปเดตแล้ว",
            type: "success"
          });
          // Refresh configuration & load updated lists
          onRefreshConfig();
          loadAdminData();
          setActiveTab("dashboard");
        } else {
          throw new Error(result.error || "ไม่สามารถอัปโหลดข้อมูลสำหรับกู้คืนได้");
        }
      } catch (err: any) {
        console.error(err);
        setBackupMessage({
          text: "การกู้คืนล้มเหลว: " + err.message,
          type: "error"
        });
      } finally {
        setRestoreLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleResetDb = async (mode: "clear-registrations" | "factory-reset") => {
    const confirmMsg = mode === "clear-registrations"
      ? "⚠️ คำเตือนสำคัญ!\n\nคุณแน่ใจว่าต้องการล้างข้อมูลนักเรียนสมัครเรียนและประวัติแชททั้งหมดใช่หรือไม่? (การลบนี้จะทำให้ข้อมูลผู้สมัครกลายเป็น 0 คนทันทีเพื่อเปิดรับสมัครรอบใหม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้)"
      : "⚠️ คำเตือนสำคัญ!\n\nคุณแน่ใจว่าต้องการรีเซ็ตระบบทั้งหมดเป็นค่าเริ่มต้น (มีข้อมูลสาธิตตัวอย่าง 5 คน) ใช่หรือไม่? ข้อมูลผู้สมัครและการตั้งค่าปัจจุบันทั้งหมดจะถูกเขียนทับทันที";

    if (!window.confirm(confirmMsg)) return;

    setRestoreLoading(true);
    setBackupMessage(null);

    try {
      const response = await fetch("/api/reset-db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });

      const result = await response.json();
      if (result.success) {
        setBackupMessage({
          text: `🎉 ${result.message}`,
          type: "success"
        });
        onRefreshConfig();
        loadAdminData();
        setActiveTab("dashboard");
      } else {
        throw new Error(result.error || "ไม่สามารถรีเซ็ตข้อมูลได้");
      }
    } catch (err: any) {
      console.error(err);
      setBackupMessage({
        text: "การรีเซ็ตฐานข้อมูลล้มเหลว: " + err.message,
        type: "error"
      });
    } finally {
      setRestoreLoading(false);
    }
  };

  // Filters application logic
  const filteredRegs = registrations.filter((r) => {
    if (filters.round && !r.round.includes(filters.round)) return false;
    if (filters.level && r.level !== filters.level) return false;
    if (filters.dept && r.department !== filters.dept) return false;
    if (filters.status && r.status !== filters.status) return false;
    if (filters.channel && (r.channel || "Web Direct") !== filters.channel) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const matchName = `${r.title}${r.firstName} ${r.lastName}`.toLowerCase().includes(q);
      const matchId = r.appId.toLowerCase().includes(q);
      const matchPhone = r.phone.includes(q);
      const matchCard = r.idCard.includes(q);
      if (!matchName && !matchId && !matchPhone && !matchCard) return false;
    }
    return true;
  });

  // Render Login Gate
  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto px-4 py-12" id="login_gate">
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden space-y-0">
          {/* Main Header */}
          <div className="bg-slate-950 text-white p-6 sm:p-8 text-center space-y-3 border-b border-amber-500/20 relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-red-600/10 rounded-full blur-3xl pointer-events-none"></div>
            <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 rounded-2xl flex items-center justify-center mx-auto shadow-lg">
              <ShieldCheck className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl sm:text-2xl font-black tracking-tight text-amber-400">
                วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง
              </h3>
              <h4 className="text-sm font-bold text-slate-200">
                ระบบเข้าสู่ระบบสำหรับบุคลากรและแอดมิน
              </h4>
              <p className="text-[11px] text-slate-400 font-mono">
                Taksin Rayong College Admin Auth Portal
              </p>
            </div>
          </div>

          {/* Manual Login Form */}
          <div className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1 pb-3 border-b border-slate-100">
              <h4 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-red-600" />
                กรอก Username หรือ Email และ Password
              </h4>
              <p className="text-xs text-slate-500">
                กรุณาระบุชื่อผู้ใช้หรืออีเมล และรหัสผ่านเพื่อยืนยันตัวตน
              </p>
            </div>

            {loginError && (
              <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl text-xs sm:text-sm font-bold flex items-start gap-2.5 shadow-sm">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleManualLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">
                  ชื่อผู้ใช้ หรือ อีเมล (Username / Email)
                </label>
                <input
                  type="text"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="เช่น admin หรือ admin@trct.ac.th"
                  className="w-full rounded-2xl border border-slate-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-mono transition"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">รหัสผ่าน (Password)</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านเข้าใช้งาน"
                  className="w-full rounded-2xl border border-slate-300 p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 font-mono transition"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loadingLogin || !loginEmail || !loginPassword}
                className="w-full py-3.5 bg-slate-950 hover:bg-slate-900 disabled:bg-slate-300 text-white font-extrabold text-sm rounded-2xl tracking-wide transition cursor-pointer flex items-center justify-center gap-2 shadow-lg hover:shadow-xl"
              >
                {loadingLogin ? <RefreshCw className="w-4 h-4 animate-spin" /> : "เข้าสู่ระบบบุคลากร"}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 text-center">
              <p className="text-[11px] text-slate-400">
                🔒 ระบบมีการตรวจสอบและบันทึกสิทธิ์การเข้าใช้งานเพื่อความปลอดภัย
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const registrationsBySchool = registrations.reduce((acc, r) => {
    const school = r.prevSchool || "ไม่ระบุสถานศึกษาเดิม";
    if (!acc[school]) acc[school] = [];
    acc[school].push(r);
    return acc;
  }, {} as Record<string, Registration[]>);

  const registrationsByDept = registrations.reduce((acc, r) => {
    const deptKey = `${r.level || ""} - ${r.department || "ไม่ระบุสาขา"}`;
    if (!acc[deptKey]) acc[deptKey] = [];
    acc[deptKey].push(r);
    return acc;
  }, {} as Record<string, Registration[]>);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 print:hidden" id="admin_workspace">
      {/* Workspace Header */}
      <div className="bg-slate-950 text-white rounded-2xl p-6 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-red-600 text-white text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full">
              {currentUser.role}
            </span>
            <span className="text-slate-500 text-xs font-mono">{currentUser.email}</span>
            <span className="bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[10px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1.5 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Google Cloud Firestore ถาวร 100%
            </span>
          </div>
          <h4 className="text-lg sm:text-xl font-black tracking-tight">{currentUser.name}</h4>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto">
          <button
            onClick={handleSyncFirestore}
            disabled={syncingFirestore}
            className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-md shadow-amber-500/20 disabled:opacity-50"
            title="ซิงค์ข้อมูลทั้งหมดไปยัง Google Cloud Firestore เพื่อความปลอดภัยถาวร"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingFirestore ? "animate-spin" : ""}`} />
            {syncingFirestore ? "กำลังซิงค์..." : "ซิงค์ Cloud Firestore"}
          </button>

          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer justify-center"
          >
            <LogOut className="w-4 h-4" /> ออกจากระบบ
          </button>
        </div>
      </div>

      {/* Main Grid: Sidebar + Tabs Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Navigation Sidebar */}
        <div className="lg:col-span-1 bg-white rounded-2xl border border-slate-100 p-4 space-y-1.5 shadow-sm h-fit">
          <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest px-3 py-1 block mb-2">เมนูการทำงาน</span>
          {(() => {
            const r = currentUser.role || "";
            const isSuperAdmin = r === "แอดมินหลัก" || r === "ผู้อำนวยการ" || r === "รองผู้อำนวยการ";
            const isAcademic = isSuperAdmin || r.includes("วิชาการ");
            const isGuidance = isSuperAdmin || r.includes("แนะแนว") || r.includes("นักเรียน");
            const isPlanning = isSuperAdmin || r.includes("แผนงาน") || r.includes("กลยุทธ์");

            const tabs = [
              { id: "dashboard", label: "📊 แผงควบคุม (Dashboard)", icon: LayoutDashboard, allow: true },
              { id: "list", label: "🎓 ใบสมัครนักเรียน (ปวช./ปวส.)", icon: Clipboard, allow: true },
              { id: "teachers", label: "💼 ผู้สมัครครู & บุคลากร (HR)", icon: Briefcase, allow: true },
              { id: "reports", label: "🖨️ ออกรายงานและ PDF", icon: FileText, allow: true },
              { id: "rounds", label: "⏰ จัดการรอบรับสมัคร (Rounds)", icon: Calendar, allow: isAcademic || isSuperAdmin },
              { id: "departments", label: "🎓 จัดการสาขาวิชา", icon: BookOpen, allow: isAcademic },
              { id: "fields", label: "⚙️ จัดการฟิลด์คำถาม", icon: Settings, allow: isAcademic },
              { id: "chats", label: "💬 ระบบดูแลแชท (Chat AI)", icon: MessageSquare, allow: isGuidance },
              { 
                id: "callbacks", 
                label: "📞 คิวงานติดต่อกลับ (Leads Queue)", 
                icon: PhoneCall, 
                allow: isGuidance || isAcademic || isSuperAdmin,
                badge: pendingCallbacksCount 
              },
              { id: "share", label: "🔗 ลิงค์ & QR Code รับสมัคร", icon: QrCode, allow: true },
              { id: "telegram", label: "🤖 จัดการ Telegram Bot (แทน Rich Menu)", icon: Bot, allow: true },
              { id: "admins", label: "👥 จัดการสิทธิ์ผู้ดูแลระบบ", icon: Users, allow: isSuperAdmin },
              { id: "smtp", label: "✉️ ตั้งค่าอีเมล (SMTP Config)", icon: Send, allow: isSuperAdmin },
              { id: "backup", label: "💾 สำรอง/รีเซ็ตระบบ (Backup)", icon: Database, allow: isSuperAdmin || isPlanning },
            ];

            return tabs.map((tab) => {
              if (!tab.allow) return null;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full text-left px-4 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-between gap-3 transition cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-red-50 text-red-700 font-extrabold"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </div>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="ml-2 shrink-0 bg-red-600 text-white font-black text-[10px] px-2 py-0.5 rounded-full animate-pulse shadow-sm">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            });
          })()}
        </div>

        {/* Dynamic Workspace Panel */}
        <div className="lg:col-span-3 space-y-6">
          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-6" id="panel_dashboard">
              {/* Active Admission Round Status Banner */}
              <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white rounded-2xl p-5 shadow-sm border border-emerald-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-black text-xl shrink-0">
                    🟢
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-extrabold text-sm sm:text-base text-white">
                        สถานะระบบ: เปิดรับสมัครรอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70)
                      </h4>
                      <span className="text-[10px] font-black px-2 py-0.5 bg-emerald-500 text-slate-950 rounded-full">
                        ACTIVE
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      🔒 รอบโควตา: ปิดรับสมัครชั่วคราว | เปิดรับสมัครนักเรียน-นักศึกษาใหม่ รอบทั่วไป ปีการศึกษา 2570 ทุกสาขาวิชา
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("rounds")}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-sm transition shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" /> ⏰ จัดการรอบรับสมัคร
                </button>
              </div>

              {/* Stat Boxes */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-100 rounded-2xl p-5 shadow-sm space-y-2">
                  <div className="text-slate-400 text-xs font-bold">ผู้สมัครสะสมทั้งหมด</div>
                  <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {registrations.length || dashboardData.total}
                  </div>
                  <div className="text-[11px] text-slate-500 font-semibold">
                    (ผู้สมัครไม่ซ้ำเลขบัตร {new Set(registrations.map((r) => String(r.idCard || "").trim()).filter(Boolean)).size} คน)
                  </div>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-5 shadow-sm space-y-2 text-emerald-800">
                  <div className="text-emerald-700/80 text-xs font-bold">มอบตัว / ผ่านการคัดเลือก</div>
                  <div className="text-2xl sm:text-3xl font-black tracking-tight">
                    {(dashboardData.byStatus?.["มอบตัวแล้ว"] || 0) + (dashboardData.byStatus?.["ผ่านการตรวจสอบ"] || 0) + (dashboardData.byStatus?.["ผู้มีสิทธิ์สอบสัมภาษณ์"] || 0) + (dashboardData.byStatus?.["มีสิทธิ์รายงานตัว/มอบตัว"] || 0)}
                  </div>
                  <div className="text-[11px] text-emerald-700/80 font-semibold">
                    มอบตัวแล้ว {dashboardData.byStatus?.["มอบตัวแล้ว"] || 0} · ผ่านเกณฑ์ {(dashboardData.byStatus?.["ผ่านการตรวจสอบ"] || 0) + (dashboardData.byStatus?.["ผู้มีสิทธิ์สอบสัมภาษณ์"] || 0)}
                  </div>
                </div>
                <div className="bg-amber-50 border border-amber-100 rounded-2xl p-5 shadow-sm space-y-2 text-amber-800">
                  <div className="text-amber-700/80 text-xs font-bold">รอตรวจสอบ / รอเอกสาร</div>
                  <div className="text-2xl sm:text-3xl font-black tracking-tight">
                    {(dashboardData.byStatus?.["รอตรวจสอบ"] || 0) + (dashboardData.byStatus?.["รอเอกสาร"] || 0)}
                  </div>
                  <div className="text-[11px] text-amber-700/80 font-semibold">
                    รอตรวจ {dashboardData.byStatus?.["รอตรวจสอบ"] || 0} · รอเอกสาร {dashboardData.byStatus?.["รอเอกสาร"] || 0}
                  </div>
                </div>
                <div className="bg-blue-50 border border-blue-100 rounded-2xl p-5 shadow-sm space-y-2 text-blue-800">
                  <div className="text-blue-700/80 text-xs font-bold">เกรดเฉลี่ยสะสมเฉลี่ย (GPAX)</div>
                  <div className="text-2xl sm:text-3xl font-black tracking-tight">{dashboardData.avgGpa}</div>
                  <div className="text-[11px] text-blue-700/80 font-semibold">
                    ปวช. {dashboardData.byLevel?.["ปวช."] || 0} ใบ · ปวส. {dashboardData.byLevel?.["ปวส."] || 0} ใบ
                  </div>
                </div>
              </div>

              {/* Graphic Indicators (Custom SVG renders for maximum safety and compatibility in React 19) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
                  <h5 className="font-extrabold text-slate-900 text-sm">📈 สัดส่วนผู้สมัครรายสาขาวิชา (ปวช. / ปวส.)</h5>
                  <div className="space-y-3">
                    {Object.entries(dashboardData.byDept || {}).map(([dept, count]: any) => {
                      const percentage = dashboardData.total ? Math.round((count / dashboardData.total) * 100) : 0;
                      return (
                        <div key={dept} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold text-slate-600">
                            <span>{dept}</span>
                            <span>{count} คน ({percentage}%)</span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div className="bg-red-600 h-full rounded-full" style={{ width: `${percentage}%` }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <h5 className="font-extrabold text-slate-900 text-sm">📊 การกระจายเกรดเฉลี่ยสะสมสะสม (GPAX)</h5>
                    <p className="text-xs text-slate-400">จำนวนแบ่งตามเกรดเฉลี่ย ปพ.1</p>
                  </div>
                  <div className="space-y-3 pt-4">
                    {Object.entries(dashboardData.gpaRanges || {}).map(([range, count]: any) => {
                      const percentage = dashboardData.total ? Math.round((count / dashboardData.total) * 100) : 0;
                      return (
                        <div key={range} className="flex items-center gap-4 text-xs font-semibold">
                          <span className="w-20 text-slate-500 font-mono">{range}</span>
                          <div className="flex-grow bg-slate-100 h-2.5 rounded-full overflow-hidden">
                            <div className="bg-blue-600 h-full rounded-full" style={{ width: `${percentage}%` }}></div>
                          </div>
                          <span className="w-12 text-right text-slate-800 font-bold">{count} คน</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Recent Applicants */}
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-4">
                <div className="flex justify-between items-center pb-2 border-b">
                  <h5 className="font-extrabold text-slate-900 text-sm">📝 ผู้สมัครล่าสุด 10 รายการ</h5>
                  <button
                    onClick={() => setActiveTab("list")}
                    className="text-xs text-red-600 font-bold hover:underline"
                  >
                    ดูทั้งหมด
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b text-slate-400 font-bold">
                        <th className="py-2.5">เลขใบสมัคร</th>
                        <th className="py-2.5">ชื่อ-นามสกุล</th>
                        <th className="py-2.5">หลักสูตร</th>
                        <th className="py-2.5">วันที่สมัคร</th>
                        <th className="py-2.5">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {dashboardData.recent?.map((item: any) => (
                        <tr key={item.appId} className="text-slate-600">
                          <td className="py-2.5 font-bold font-mono text-slate-900">{item.appId}</td>
                          <td className="py-2.5 font-semibold">{item.name}</td>
                          <td className="py-2.5">{item.level} {item.dept}</td>
                          <td className="py-2.5">{new Date(item.date).toLocaleDateString("th-TH")}</td>
                          <td className="py-2.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              item.status === "มอบตัวแล้ว" ? "bg-emerald-100 text-emerald-800" :
                              item.status === "รอตรวจสอบ" ? "bg-amber-100 text-amber-800" :
                              item.status === "ไม่ผ่านการพิจารณา" ? "bg-red-100 text-red-800" :
                              "bg-blue-100 text-blue-800"
                            }`}>
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* คู่มือการใช้งานระบบและการเข้าจัดการข้อมูล (แสดงเฉพาะที่นี่เพื่อให้ปลอดภัยและรู้เฉพาะแอดมิน) */}
              <div className="bg-slate-900 text-white p-6 sm:p-8 rounded-2xl border border-slate-800 shadow-xl space-y-6">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-amber-500 text-slate-950 rounded-xl">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg font-extrabold text-amber-400">คู่มือการใช้งานระบบและการเข้าจัดการข้อมูล</h4>
                    <p className="text-xs text-slate-400">ทำตามขั้นตอนง่ายๆ ดังนี้เพื่อเริ่มใช้งาน หรือแบ่งปันให้บุคคลอื่น</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                  
                  {/* Steps for Users */}
                  <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 space-y-3">
                    <span className="text-[10px] text-red-400 font-extrabold uppercase tracking-wider block">🎓 สำหรับนักเรียน / ผู้สมัคร</span>
                    <ul className="space-y-2.5 text-slate-300">
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-red-600/20 text-red-400 border border-red-500/30 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">1</span>
                        <span>เลือกสาขาวิชาด้านล่าง หรือกดปุ่ม <strong>"สมัครเรียนออนไลน์เลย"</strong> เพื่อกรอกใบสมัคร</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-red-600/20 text-red-400 border border-red-500/30 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">2</span>
                        <span>กรอกข้อมูลพร้อมอัปโหลดรูปถ่าย และกดบันทึกเพื่อรับเลขใบสมัคร</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-red-600/20 text-red-400 border border-red-500/30 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">3</span>
                        <span>พิมพ์ใบสมัครเป็นกระดาษหรือเซฟเป็นไฟล์ PDF เพื่อนำมายื่นในวันรายงานตัว</span>
                      </li>
                    </ul>
                  </div>

                  {/* Steps for Admins */}
                  <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800 space-y-3">
                    <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider block">🔐 สำหรับครู / ผู้บริหาร (แอดมิน)</span>
                    <ul className="space-y-2.5 text-slate-300">
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">1</span>
                        <span>กดปุ่ม <strong>"ระบบแอดมิน"</strong> หรือปุ่ม 🔐 ด้านบนสุดของหน้าเว็บ</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">2</span>
                        <span>เลือกบัญชีแอดมินทดลอง (เช่น ผู้อำนวยการ, เจ้าหน้าที่ทะเบียน) เพื่อเข้าระบบอย่างรวดเร็ว</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="w-5 h-5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">3</span>
                        <span>ตรวจรายชื่อใบสมัคร, อัปเดตสถานะ (ผ่าน/ไม่ผ่าน), เพิ่มฟิลด์คำถาม และ<strong>ส่งออก Excel ในคลิกเดียว</strong></span>
                      </li>
                    </ul>
                  </div>

                </div>

                {/* How to share and Where is data block */}
                <div className="border-t border-slate-800 pt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    <span className="flex items-center gap-1 text-amber-400 font-bold text-xs"><Share2 className="w-4 h-4 text-amber-400" /> วิธีแชร์ระบบไปใช้งาน</span>
                    <p className="text-slate-300 leading-relaxed">
                      แชร์ลิงก์นี้ให้กับนักเรียนหรือคณะครูของคุณได้ทันทีเพื่อเปิดรับสมัครออนไลน์จริง:
                    </p>
                    <div className="bg-slate-950 px-3 py-2 rounded-lg border border-slate-800 flex items-center justify-between gap-1.5 font-mono select-all">
                      <span className="text-[10px] text-amber-400 truncate">{window.location.origin}</span>
                      <span className="text-[9px] bg-amber-500 text-slate-950 font-extrabold px-1.5 py-0.5 rounded">URL</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="flex items-center gap-1 text-amber-400 font-bold text-xs"><Database className="w-4 h-4 text-amber-400" /> ข้อมูลทั้งหมดจัดเก็บอยู่ที่ใด?</span>
                    <p className="text-slate-300 leading-relaxed">
                      ข้อมูลถูกบันทึกบนฐานข้อมูลฝั่งเซิร์ฟเวอร์อย่างปลอดภัย สามารถเรียกดู ค้นหา และแก้ไขได้ทันทีในระบบ และมีฟังก์ชันให้แอดมินคลิก <strong>"ส่งออก Excel"</strong> ได้ทันทีทุกเวลา
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: APPLICANT LIST */}
          {activeTab === "list" && (
            <div className="space-y-6" id="panel_list">
              {/* Filter Bar */}
              <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <h5 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                    <Filter className="w-4 h-4 text-slate-400" /> ตัวกรองข้อมูลใบสมัคร
                  </h5>
                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowQuickAddModal(true)}
                      className="flex-1 md:flex-none px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-md shadow-amber-500/10"
                    >
                      <Plus className="w-3.5 h-3.5" /> เพิ่ม/กู้คืนรายชื่อผู้สมัครด่วน
                    </button>
                    <button
                      onClick={handleExportCSV}
                      disabled={filteredRegs.length === 0}
                      className="flex-1 md:flex-none px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-md shadow-emerald-600/10"
                    >
                      <Download className="w-3.5 h-3.5" /> ส่งออก Excel (.XLSX/.CSV)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    type="text"
                    placeholder="🔍 ค้นหา (ชื่อ, เบอร์, เลขบัตร, เลขที่สมัคร)"
                    value={filters.search}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500"
                  />

                  <select
                    value={filters.round}
                    onChange={(e) => setFilters({ ...filters, round: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500 font-semibold"
                  >
                    <option value="">-- ทุกรอบการสมัคร --</option>
                    <option value="ทั่วไป">🟢 รอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70)</option>
                    <option value="โควตา">🔒 รอบโควตา (ปิดรับสมัครชั่วคราว)</option>
                  </select>

                  <select
                    value={filters.level}
                    onChange={(e) => setFilters({ ...filters, level: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500"
                  >
                    <option value="">-- ระดับการศึกษาทั้งหมด --</option>
                    <option value="ปวช.">ปวช.</option>
                    <option value="ปวส.">ปวส.</option>
                  </select>

                  <select
                    value={filters.dept}
                    onChange={(e) => setFilters({ ...filters, dept: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500"
                  >
                    <option value="">-- สาขาวิชาทั้งหมด --</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.name}>
                        {d.level} {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={filters.status}
                    onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500"
                  >
                    <option value="">-- สถานะใบสมัครทั้งหมด --</option>
                    <option value="รอตรวจสอบ">รอตรวจสอบ</option>
                    <option value="รอเอกสาร">รอเอกสาร (ยังส่งไม่ครบ)</option>
                    <option value="ผ่านการตรวจสอบ">ผ่านการตรวจสอบ</option>
                    <option value="ผู้มีสิทธิ์สอบสัมภาษณ์">ผู้มีสิทธิ์สอบสัมภาษณ์</option>
                    <option value="มีสิทธิ์รายงานตัว/มอบตัว">มีสิทธิ์รายงานตัว/มอบตัว</option>
                    <option value="มอบตัวแล้ว">มอบตัวแล้ว</option>
                    <option value="ไม่ผ่านการพิจารณา">ไม่ผ่านการพิจารณา</option>
                  </select>

                  <select
                    value={filters.channel}
                    onChange={(e) => setFilters({ ...filters, channel: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none focus:border-red-500 font-semibold"
                  >
                    <option value="">-- ทุกช่องทางสมัคร --</option>
                    <option value="LINE OA">💬 LINE OA</option>
                    <option value="Facebook Messenger">📘 Facebook Messenger</option>
                    <option value="Web Direct">🌐 เว็บไซต์โดยตรง</option>
                  </select>
                </div>
              </div>

              {/* Data Table */}
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b bg-slate-50 text-slate-500 font-extrabold">
                        <th className="p-4">รูปถ่าย</th>
                        <th className="p-4">เลขใบสมัคร</th>
                        <th className="p-4">ชื่อ-นามสกุล</th>
                        <th className="p-4">หลักสูตร</th>
                        <th className="p-4">ช่องทาง</th>
                        <th className="p-4 text-center">เกรด (GPAX)</th>
                        <th className="p-4">เบอร์ติดต่อ</th>
                        <th className="p-4">สถานะ</th>
                        <th className="p-4 text-right">การจัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRegs.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="p-10 text-center text-slate-400 font-semibold">
                            ไม่มีข้อมูลใบสมัครตามเงื่อนไขที่เลือกสมัคร
                          </td>
                        </tr>
                      ) : (
                        filteredRegs.map((r) => (
                          <tr key={r.appId} className="hover:bg-slate-50/50 transition-colors text-slate-600">
                            <td className="p-4">
                              <div 
                                onClick={(e) => {
                                  if (r.photoUrl) {
                                    e.stopPropagation();
                                    handleOpenDocPreview(
                                      r.photoUrl,
                                      "รูปถ่ายหน้าตรงผู้สมัคร",
                                      `${r.title}${r.firstName} ${r.lastName}`,
                                      r.appId,
                                      "photoUrl",
                                      `${r.appId}-photo`
                                    );
                                  }
                                }}
                                className={`w-8 h-10 bg-slate-100 rounded border overflow-hidden flex items-center justify-center shadow-xs transition ${r.photoUrl ? "cursor-pointer hover:ring-2 hover:ring-red-500 hover:scale-105" : ""}`}
                                title={r.photoUrl ? "คลิกเพื่อดูรูปภาพขนาดใหญ่และดาวน์โหลด" : "ไม่มีรูปถ่าย"}
                              >
                                {r.photoUrl ? (
                                  <img src={r.photoUrl} alt="Thumbnail" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-[8px] text-slate-400 font-bold">N/A</span>
                                )}
                              </div>
                            </td>
                            <td className="p-4 font-bold font-mono text-slate-900">{r.appId}</td>
                            <td className="p-4 font-bold">{r.title}{r.firstName} {r.lastName}</td>
                            <td className="p-4">{r.level} {r.department}</td>
                            <td className="p-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                                r.channel === "LINE OA" ? "bg-emerald-100 text-emerald-800 border border-emerald-300" :
                                r.channel === "Facebook Messenger" ? "bg-blue-100 text-blue-800 border border-blue-300" :
                                "bg-slate-100 text-slate-700"
                              }`}>
                                {r.channel === "LINE OA" ? "💬 LINE OA" :
                                 r.channel === "Facebook Messenger" ? "📘 Messenger" :
                                 "🌐 เว็บไซต์"}
                              </span>
                            </td>
                            <td className="p-4 text-center font-black text-slate-700">{r.gpa}</td>
                            <td className="p-4 font-mono">{r.phone}</td>
                            <td className="p-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                r.status === "มอบตัวแล้ว" ? "bg-emerald-100 text-emerald-800" :
                                r.status === "รอเอกสาร" ? "bg-amber-100 text-amber-900 border border-amber-300" :
                                r.status === "รอตรวจสอบ" ? "bg-amber-50 text-amber-800" :
                                r.status === "ไม่ผ่านการพิจารณา" ? "bg-red-100 text-red-800" :
                                "bg-blue-100 text-blue-800"
                              }`}>
                                {r.status}
                              </span>
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={() => setSelectedReg(r)}
                                  className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-lg transition"
                                  title="ตรวจสอบและคัดกรองใบสมัคร"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => onNavigate("print", { appId: r.appId })}
                                  className="p-1.5 hover:bg-slate-100 text-red-600 rounded-lg transition"
                                  title="พิมพ์ใบสมัคร"
                                >
                                  <FileText className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteRegistration(r.appId)}
                                  className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition"
                                  title="ลบข้อมูลใบสมัครนี้"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: TEACHERS & STAFF RECRUITMENT MANAGEMENT */}
          {activeTab === "teachers" && (
            <div className="space-y-6" id="panel_teachers">
              {/* Header Card */}
              <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 bg-amber-100 text-amber-800 rounded-xl">
                      <Briefcase className="w-5 h-5" />
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      ระบบบริหารจัดการใบสมัครครูและบุคลากรทางการศึกษา (HR Portal)
                    </h4>
                  </div>
                  <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                    ตรวจสอบใบสมัคร คัดกรองคุณสมบัติ และปรับสถานะผู้สมัครครู/เจ้าหน้าที่ ประจำปีการศึกษา 2570
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => fetchTeacherApplications()}
                    disabled={loadingTeacherApps}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingTeacherApps ? "animate-spin" : ""}`} />
                    รีเฟรช
                  </button>
                  <button
                    onClick={() => onNavigate("teacher")}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-md shadow-amber-500/20"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> เปิดหน้ารับสมัครครู
                  </button>
                </div>
              </div>

              {/* Teacher Recruitment Status Alert & Toggle Banner */}
              <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition shadow-xs ${
                admissionConfig?.teacherRecruitment?.isOpen
                  ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                  : "bg-amber-50/90 border-amber-300 text-amber-950"
              }`}>
                <div className="flex items-start sm:items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xl shrink-0 shadow-sm ${
                    admissionConfig?.teacherRecruitment?.isOpen ? "bg-emerald-600 text-white" : "bg-amber-500 text-slate-950"
                  }`}>
                    {admissionConfig?.teacherRecruitment?.isOpen ? "🟢" : "🔒"}
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        admissionConfig?.teacherRecruitment?.isOpen ? "bg-emerald-200 text-emerald-900" : "bg-amber-200 text-amber-900"
                      }`}>
                        สถานะระบบรับสมัครปัจจุบัน
                      </span>
                      <span className="font-extrabold text-xs sm:text-sm">
                        {admissionConfig?.teacherRecruitment?.isOpen ? "เปิดรับสมัครออนไลน์ (ACTIVE)" : "🔒 ปิดรับสมัครชั่วคราว (CLOSED)"}
                      </span>
                    </div>
                    <p className="text-xs opacity-80 leading-relaxed">
                      {admissionConfig?.teacherRecruitment?.isOpen
                        ? "ผู้สนใจสามารถยื่นใบสมัครครูและบุคลากรผ่านทางหน้าเว็บไซต์ได้ตามปกติ"
                        : "ระบบบล็อกการยื่นใบสมัครใหม่ชั่วคราว จนกว่าจะมีคำสั่งเปิดรอบใหม่ (ผู้สมัครเดิมยังคงตรวจสอบผลและพิมพ์เอกสารได้)"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleTeacherRecruitment(!admissionConfig?.teacherRecruitment?.isOpen)}
                    className={`px-4 py-2 font-black text-xs rounded-xl shadow transition cursor-pointer flex items-center justify-center gap-1.5 ${
                      admissionConfig?.teacherRecruitment?.isOpen
                        ? "bg-amber-500 hover:bg-amber-600 text-slate-950"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                    }`}
                  >
                    {admissionConfig?.teacherRecruitment?.isOpen ? (
                      <>🔒 สั่งปิดรับสมัครชั่วคราว</>
                    ) : (
                      <>🟢 สั่งเปิดรับสมัคร</>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("rounds")}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
                  >
                    ⚙️ จัดการรอบ
                  </button>
                </div>
              </div>

              {/* Filter and Search Bar */}
              <div className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row gap-3">
                <div className="relative flex-grow">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={teacherSearchQuery}
                    onChange={(e) => setTeacherSearchQuery(e.target.value)}
                    placeholder="ค้นหาชื่อผู้สมัคร, รหัสใบสมัคร, เบอร์โทร, เลขบัตรประชาชน..."
                    className="w-full text-xs font-medium pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                  />
                </div>

                <select
                  value={teacherStatusFilter}
                  onChange={(e) => setTeacherStatusFilter(e.target.value)}
                  className="text-xs font-bold px-3 py-2.5 border border-slate-200 rounded-xl bg-white focus:border-red-500 focus:outline-none shrink-0"
                >
                  <option value="">-- ทุกสถานะการคัดเลือก --</option>
                  <option value="รอตรวจสอบเอกสาร">รอตรวจสอบเอกสาร</option>
                  <option value="ผ่านการคัดกรองคุณสมบัติ">ผ่านการคัดกรองคุณสมบัติ</option>
                  <option value="มีสิทธิ์สอบข้อเขียน/สอนสาธิต">มีสิทธิ์สอบข้อเขียน/สอนสาธิต</option>
                  <option value="มีสิทธิ์สอบสัมภาษณ์">มีสิทธิ์สอบสัมภาษณ์</option>
                  <option value="ผ่านการคัดเลือก (ตัวจริง)">ผ่านการคัดเลือก (ตัวจริง)</option>
                  <option value="สำรอง">สำรอง</option>
                  <option value="ไม่ผ่านการพิจารณา">ไม่ผ่านการพิจารณา</option>
                </select>
              </div>

              {/* Applications List Table */}
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                        <th className="p-4">รหัสใบสมัคร</th>
                        <th className="p-4">ชื่อ-นามสกุล</th>
                        <th className="p-4">ตำแหน่งที่สมัคร</th>
                        <th className="p-4">วุฒิ / สาขาวิชา</th>
                        <th className="p-4">ช่องทาง</th>
                        <th className="p-4">เบอร์โทร</th>
                        <th className="p-4">สถานะการคัดเลือก</th>
                        <th className="p-4 text-right">จัดการ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const filtered = teacherApplications.filter((a) => {
                          if (teacherStatusFilter && a.status !== teacherStatusFilter) return false;
                          if (teacherSearchQuery) {
                            const q = teacherSearchQuery.toLowerCase();
                            const matchName = `${a.title || ""}${a.firstName} ${a.lastName}`.toLowerCase().includes(q);
                            const matchAppId = a.appId.toLowerCase().includes(q);
                            const matchPhone = a.phone.includes(q);
                            const matchIdCard = a.idCard.includes(q);
                            const matchPos = a.positionTitle.toLowerCase().includes(q);
                            if (!matchName && !matchAppId && !matchPhone && !matchIdCard && !matchPos) return false;
                          }
                          return true;
                        });

                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan={8} className="p-10 text-center text-slate-400 font-bold">
                                {teacherApplications.length === 0
                                  ? "ยังไม่มีข้อมูลผู้สมัครครูและบุคลากรในระบบ"
                                  : "ไม่พบข้อมูลใบสมัครตามเงื่อนไขที่ค้นหา"}
                              </td>
                            </tr>
                          );
                        }

                        return filtered.map((a) => (
                          <tr key={a.appId} className="hover:bg-slate-50/50 transition">
                            <td className="p-4 font-mono font-bold text-red-700">{a.appId}</td>
                            <td className="p-4 font-bold text-slate-900">{a.title || ""}{a.firstName} {a.lastName}</td>
                            <td className="p-4 text-slate-700 font-medium">{a.positionTitle}</td>
                            <td className="p-4 text-slate-600">
                              <div>{a.educationLevel} {a.major}</div>
                              <span className="text-[10px] text-slate-400">{a.university}</span>
                            </td>
                            <td className="p-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                                a.channel === "LINE OA" ? "bg-emerald-100 text-emerald-800 border border-emerald-300" :
                                a.channel === "Facebook Messenger" ? "bg-blue-100 text-blue-800 border border-blue-300" :
                                "bg-slate-100 text-slate-700"
                              }`}>
                                {a.channel === "LINE OA" ? "💬 LINE OA" :
                                 a.channel === "Facebook Messenger" ? "📘 Messenger" :
                                 "🌐 เว็บไซต์"}
                              </span>
                            </td>
                            <td className="p-4 font-mono">{a.phone}</td>
                            <td className="p-4">
                              <select
                                value={a.status}
                                onChange={(e) => handleUpdateTeacherStatus(a.appId, e.target.value)}
                                className={`text-[11px] font-bold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer ${
                                  a.status === "ผ่านการคัดเลือก (ตัวจริง)" ? "bg-emerald-50 text-emerald-800 border-emerald-300" :
                                  a.status === "มีสิทธิ์สอบสัมภาษณ์" ? "bg-blue-50 text-blue-800 border-blue-300" :
                                  a.status === "ไม่ผ่านการพิจารณา" ? "bg-red-50 text-red-800 border-red-300" :
                                  "bg-amber-50 text-amber-800 border-amber-300"
                                }`}
                              >
                                <option value="รอตรวจสอบเอกสาร">รอตรวจสอบเอกสาร</option>
                                <option value="ผ่านการคัดกรองคุณสมบัติ">ผ่านการคัดกรองคุณสมบัติ</option>
                                <option value="มีสิทธิ์สอบข้อเขียน/สอนสาธิต">มีสิทธิ์สอบข้อเขียน/สอนสาธิต</option>
                                <option value="มีสิทธิ์สอบสัมภาษณ์">มีสิทธิ์สอบสัมภาษณ์</option>
                                <option value="ผ่านการคัดเลือก (ตัวจริง)">ผ่านการคัดเลือก (ตัวจริง)</option>
                                <option value="สำรอง">สำรอง</option>
                                <option value="ไม่ผ่านการพิจารณา">ไม่ผ่านการพิจารณา</option>
                              </select>
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={() => setSelectedTeacherApp(a)}
                                  className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded-lg transition"
                                  title="ดูรายละเอียดใบสมัคร"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTeacherApp(a.appId)}
                                  className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition"
                                  title="ลบใบสมัครนี้"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Details for Selected Teacher Application */}
              {selectedTeacherApp && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
                    <div className="flex justify-between items-start border-b border-slate-100 pb-4">
                      <div>
                        <span className="text-[10px] bg-red-600 text-white font-mono font-bold px-2.5 py-0.5 rounded-full">
                          {selectedTeacherApp.appId}
                        </span>
                        <h3 className="text-xl font-black text-slate-900 mt-1">
                          {selectedTeacherApp.title || ""}{selectedTeacherApp.firstName} {selectedTeacherApp.lastName}
                        </h3>
                        <p className="text-xs text-slate-500 font-bold mt-0.5">
                          {selectedTeacherApp.positionTitle}
                        </p>
                      </div>
                      <button
                        onClick={() => setSelectedTeacherApp(null)}
                        className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-slate-400 block font-bold">เลขประจำตัวประชาชน</span>
                        <span className="text-slate-800 font-mono font-bold">{selectedTeacherApp.idCard}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">เบอร์โทรศัพท์</span>
                        <span className="text-slate-800 font-mono font-bold">{selectedTeacherApp.phone}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">อีเมล</span>
                        <span className="text-slate-800 font-medium">{selectedTeacherApp.email}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">LINE ID</span>
                        <span className="text-slate-800 font-medium">{selectedTeacherApp.lineId || "-"}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 block font-bold">วุฒิการศึกษา</span>
                        <span className="text-slate-800 font-bold">
                          {selectedTeacherApp.educationLevel} สาขา {selectedTeacherApp.major} ({selectedTeacherApp.university}) GPA: {selectedTeacherApp.gpa}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">ใบอนุญาตประกอบวิชาชีพครู</span>
                        <span className="text-slate-800 font-bold">
                          {selectedTeacherApp.hasTeacherLicense ? `มี (เลขที่: ${selectedTeacherApp.teacherLicenseNo || "ไม่ได้ระบุ"})` : "ไม่มี"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-bold">ช่องทางที่สมัคร</span>
                        <span className="text-slate-800 font-bold">{selectedTeacherApp.channel || "Web Direct"}</span>
                      </div>
                      {selectedTeacherApp.experienceDetail && (
                        <div className="col-span-2">
                          <span className="text-slate-400 block font-bold">ประสบการณ์ทำงาน / ผลงาน</span>
                          <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 mt-1 whitespace-pre-line">
                            {selectedTeacherApp.experienceDetail}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Teacher Attached Documents Section */}
                    <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-red-600" /> เอกสารแนบของผู้สมัครครู/บุคลากร
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">คลิกดูรูป/เอกสาร หรือดาวน์โหลดได้ทันที (ไม่ติดจอขาว)</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {/* 1. Photo */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <ImageIcon className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">รูปถ่ายหน้าตรง</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.photoUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.photoUrl!,
                                    "รูปถ่ายหน้าตรงผู้สมัคร",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "photoUrl",
                                    `${selectedTeacherApp.appId}-photo`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูรูปขนาดใหญ่"
                                >
                                  <Eye className="w-3 h-3" /> ดูรูป
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.photoUrl!,
                                    `${selectedTeacherApp.appId}-photo`,
                                    selectedTeacherApp.appId,
                                    "photoUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>

                        {/* 2. Resume */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">เรซูเม่ / ประวัติส่วนตัว</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.resumeUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.resumeUrl!,
                                    "เรซูเม่ / ประวัติส่วนตัว",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "resumeUrl",
                                    selectedTeacherApp.resumeName || `${selectedTeacherApp.appId}-resume`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูเอกสาร"
                                >
                                  <Eye className="w-3 h-3" /> ดู
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.resumeUrl!,
                                    selectedTeacherApp.resumeName || `${selectedTeacherApp.appId}-resume`,
                                    selectedTeacherApp.appId,
                                    "resumeUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocInNewTab(selectedTeacherApp.resumeUrl!, selectedTeacherApp.appId, "resumeUrl", true)}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="เปิดแท็บใหม่"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>

                        {/* 3. Transcript */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">ใบรายงานผล (Transcript)</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.transcriptUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.transcriptUrl!,
                                    "ใบรายงานผลการศึกษา (Transcript)",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "transcriptUrl",
                                    selectedTeacherApp.transcriptName || `${selectedTeacherApp.appId}-transcript`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูเอกสาร"
                                >
                                  <Eye className="w-3 h-3" /> ดู
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.transcriptUrl!,
                                    selectedTeacherApp.transcriptName || `${selectedTeacherApp.appId}-transcript`,
                                    selectedTeacherApp.appId,
                                    "transcriptUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocInNewTab(selectedTeacherApp.transcriptUrl!, selectedTeacherApp.appId, "transcriptUrl", true)}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="เปิดแท็บใหม่"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>

                        {/* 4. ID Card */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">สำเนาบัตรประชาชน</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.idCardDocUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.idCardDocUrl!,
                                    "สำเนาบัตรประชาชน",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "idCardDocUrl",
                                    selectedTeacherApp.idCardDocName || `${selectedTeacherApp.appId}-idcard`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูเอกสาร"
                                >
                                  <Eye className="w-3 h-3" /> ดู
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.idCardDocUrl!,
                                    selectedTeacherApp.idCardDocName || `${selectedTeacherApp.appId}-idcard`,
                                    selectedTeacherApp.appId,
                                    "idCardDocUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocInNewTab(selectedTeacherApp.idCardDocUrl!, selectedTeacherApp.appId, "idCardDocUrl", true)}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="เปิดแท็บใหม่"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>

                        {/* 5. Teacher License */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">ใบประกอบวิชาชีพครู</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.teacherLicenseDocUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.teacherLicenseDocUrl!,
                                    "ใบอนุญาตประกอบวิชาชีพครู",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "teacherLicenseDocUrl",
                                    selectedTeacherApp.teacherLicenseDocName || `${selectedTeacherApp.appId}-license`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูเอกสาร"
                                >
                                  <Eye className="w-3 h-3" /> ดู
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.teacherLicenseDocUrl!,
                                    selectedTeacherApp.teacherLicenseDocName || `${selectedTeacherApp.appId}-license`,
                                    selectedTeacherApp.appId,
                                    "teacherLicenseDocUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocInNewTab(selectedTeacherApp.teacherLicenseDocUrl!, selectedTeacherApp.appId, "teacherLicenseDocUrl", true)}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="เปิดแท็บใหม่"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>

                        {/* 6. Portfolio */}
                        <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <FileText className="w-4 h-4 text-red-600 shrink-0" />
                            <span className="font-bold text-slate-800 truncate">แฟ้มสะสมผลงาน (Portfolio)</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedTeacherApp.portfolioUrl ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocPreview(
                                    selectedTeacherApp.portfolioUrl!,
                                    "แฟ้มสะสมผลงาน (Portfolio)",
                                    `${selectedTeacherApp.title || ""}${selectedTeacherApp.firstName} ${selectedTeacherApp.lastName}`,
                                    selectedTeacherApp.appId,
                                    "portfolioUrl",
                                    selectedTeacherApp.portfolioName || `${selectedTeacherApp.appId}-portfolio`,
                                    true
                                  )}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-0.5"
                                  title="เปิดดูเอกสาร"
                                >
                                  <Eye className="w-3 h-3" /> ดู
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDoc(
                                    selectedTeacherApp.portfolioUrl!,
                                    selectedTeacherApp.portfolioName || `${selectedTeacherApp.appId}-portfolio`,
                                    selectedTeacherApp.appId,
                                    "portfolioUrl",
                                    true
                                  )}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="ดาวน์โหลด"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDocInNewTab(selectedTeacherApp.portfolioUrl!, selectedTeacherApp.appId, "portfolioUrl", true)}
                                  className="p-1 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[10px] transition cursor-pointer"
                                  title="เปิดแท็บใหม่"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">ไม่มีไฟล์</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-600">ปรับสถานะ:</span>
                        <select
                          value={selectedTeacherApp.status}
                          onChange={(e) => handleUpdateTeacherStatus(selectedTeacherApp.appId, e.target.value)}
                          className="text-xs font-bold px-3 py-1.5 border border-slate-200 rounded-xl focus:border-red-500 focus:outline-none"
                        >
                          <option value="รอตรวจสอบเอกสาร">รอตรวจสอบเอกสาร</option>
                          <option value="ผ่านการคัดกรองคุณสมบัติ">ผ่านการคัดกรองคุณสมบัติ</option>
                          <option value="มีสิทธิ์สอบข้อเขียน/สอนสาธิต">มีสิทธิ์สอบข้อเขียน/สอนสาธิต</option>
                          <option value="มีสิทธิ์สอบสัมภาษณ์">มีสิทธิ์สอบสัมภาษณ์</option>
                          <option value="ผ่านการคัดเลือก (ตัวจริง)">ผ่านการคัดเลือก (ตัวจริง)</option>
                          <option value="สำรอง">สำรอง</option>
                          <option value="ไม่ผ่านการพิจารณา">ไม่ผ่านการพิจารณา</option>
                        </select>
                      </div>

                      <button
                        onClick={() => setSelectedTeacherApp(null)}
                        className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        ปิดหน้าต่างนี้
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: ROUNDS MANAGEMENT */}
          {activeTab === "rounds" && (
            <div className="space-y-6" id="panel_rounds">
              {/* Header Card */}
              <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                      <Calendar className="w-5 h-5" />
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900">
                      จัดการรอบการรับสมัครเรียน ปีการศึกษา 2570
                    </h4>
                  </div>
                  <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                    กำหนดสถานะเปิด/ปิดรับสมัครแต่ละรอบการศึกษา และช่วงเวลารับสมัครเพื่อแสดงบนหน้าแรกและฟอร์มรับสมัครเรียนออนไลน์ โดยข้อมูลจะซิงค์กับ Cloud Firestore แบบเรียลไทม์
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fetchAdmissionConfig}
                  disabled={loadingAdmissionConfig}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmissionConfig ? "animate-spin" : ""}`} /> รีเฟรชข้อมูล
                </button>
              </div>

              {admissionConfigSavedMsg && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{admissionConfigSavedMsg}</span>
                </div>
              )}

              {admissionConfig ? (
                <form onSubmit={handleSaveAdmissionConfig} className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* General Round Card (รอบทั่วไป) */}
                    <div className={`bg-white rounded-2xl border-2 p-6 shadow-sm space-y-5 transition-all ${admissionConfig.generalRound?.isOpen ? "border-emerald-500 ring-2 ring-emerald-100" : "border-slate-200"}`}>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                            🟢
                          </span>
                          <div>
                            <h5 className="font-extrabold text-slate-900 text-sm">รอบทั่วไป (General Round)</h5>
                            <span className="text-[11px] text-slate-400 font-semibold">เปิดรับสมัครทุกสาขาวิชา ทั้ง ปวช. และ ปวส.</span>
                          </div>
                        </div>
                        <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${admissionConfig.generalRound?.isOpen ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                          {admissionConfig.generalRound?.isOpen ? "🟢 เปิดรับสมัคร" : "🔒 ปิดรับสมัคร"}
                        </span>
                      </div>

                      <div className="space-y-4 text-xs">
                        <div className="space-y-1.5">
                          <label className="font-bold text-slate-700">สถานะเปิดรับสมัครรอบทั่วไป</label>
                          <select
                            value={String(admissionConfig.generalRound?.isOpen)}
                            onChange={(e) => {
                              const isOpen = e.target.value === "true";
                              setAdmissionConfig({
                                ...admissionConfig,
                                generalRound: {
                                  ...admissionConfig.generalRound,
                                  isOpen,
                                  status: isOpen ? "open" : "closed",
                                  statusNotice: isOpen ? "กำลังเปิดรับสมัครออนไลน์ (2 พ.ย. 69 – 28 ก.พ. 70)" : "ปิดรับสมัครชั่วคราว",
                                },
                              });
                            }}
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:border-emerald-500 focus:outline-none"
                          >
                            <option value="true">🟢 เปิดรับสมัคร (ACTIVE - รับสมัครออนไลน์ได้)</option>
                            <option value="false">🔒 ปิดรับสมัคร (CLOSED)</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">วันที่เริ่มต้นรับสมัคร</label>
                            <input
                              type="text"
                              value={admissionConfig.generalRound?.startDate || "2569-11-02"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  generalRound: { ...admissionConfig.generalRound, startDate: e.target.value },
                                })
                              }
                              placeholder="เช่น 2569-11-02"
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">วันที่สิ้นสุดรับสมัคร</label>
                            <input
                              type="text"
                              value={admissionConfig.generalRound?.endDate || "2570-02-28"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  generalRound: { ...admissionConfig.generalRound, endDate: e.target.value },
                                })
                              }
                              placeholder="เช่น 2570-02-28"
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-600">ข้อความช่วงเวลาแสดงผล (Display Text)</label>
                          <input
                            type="text"
                            value={admissionConfig.generalRound?.dateDisplay || "2 พ.ย. 69 – 28 ก.พ. 70"}
                            onChange={(e) =>
                              setAdmissionConfig({
                                ...admissionConfig,
                                generalRound: { ...admissionConfig.generalRound, dateDisplay: e.target.value },
                              })
                            }
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-bold text-emerald-800 bg-emerald-50/30"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-600">คำอธิบายรายละเอียดรอบทั่วไป</label>
                          <textarea
                            rows={2}
                            value={admissionConfig.generalRound?.description || ""}
                            onChange={(e) =>
                              setAdmissionConfig({
                                ...admissionConfig,
                                generalRound: { ...admissionConfig.generalRound, description: e.target.value },
                              })
                            }
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-medium"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Quota Round Card (รอบโควตา) */}
                    <div className={`bg-white rounded-2xl border-2 p-6 shadow-sm space-y-5 transition-all ${!admissionConfig.quotaRound?.isOpen ? "border-amber-300 bg-slate-50/50" : "border-slate-200"}`}>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                            🔒
                          </span>
                          <div>
                            <h5 className="font-extrabold text-slate-900 text-sm">รอบโควตา (Quota Round)</h5>
                            <span className="text-[11px] text-slate-400 font-semibold">กลุ่มโรงเรียนเครือข่ายและโรงเรียนทั่วไป</span>
                          </div>
                        </div>
                        <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${!admissionConfig.quotaRound?.isOpen ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {!admissionConfig.quotaRound?.isOpen ? "🔒 ปิดรับสมัครชั่วคราว" : "🟢 เปิดรับสมัคร"}
                        </span>
                      </div>

                      <div className="space-y-4 text-xs">
                        <div className="space-y-1.5">
                          <label className="font-bold text-slate-700">สถานะเปิดรับสมัครรอบโควตา</label>
                          <select
                            value={String(admissionConfig.quotaRound?.isOpen)}
                            onChange={(e) => {
                              const isOpen = e.target.value === "true";
                              setAdmissionConfig({
                                ...admissionConfig,
                                quotaRound: {
                                  ...admissionConfig.quotaRound,
                                  isOpen,
                                  status: isOpen ? "open" : "closed",
                                  statusNotice: isOpen ? "กำลังเปิดรับสมัครรอบโควตา" : "ปิดรับสมัครชั่วคราว (สิ้นสุดรับสมัครเมื่อ 2 ต.ค. 69)",
                                },
                              });
                            }}
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:border-amber-500 focus:outline-none"
                          >
                            <option value="false">🔒 ปิดรับสมัครชั่วคราว (CLOSED - ปิดรอบโควตาแล้ว)</option>
                            <option value="true">🟢 เปิดรับสมัคร (ACTIVE)</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">วันที่เริ่มต้นรับสมัครโควตา</label>
                            <input
                              type="text"
                              value={admissionConfig.quotaRound?.startDate || "2569-08-03"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  quotaRound: { ...admissionConfig.quotaRound, startDate: e.target.value },
                                })
                              }
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">วันที่สิ้นสุดรับสมัครโควตา</label>
                            <input
                              type="text"
                              value={admissionConfig.quotaRound?.endDate || "2569-10-02"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  quotaRound: { ...admissionConfig.quotaRound, endDate: e.target.value },
                                })
                              }
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-600">ข้อความช่วงเวลาแสดงผล (Display Text)</label>
                          <input
                            type="text"
                            value={admissionConfig.quotaRound?.dateDisplay || "3 ส.ค. – 2 ต.ค. 69"}
                            onChange={(e) =>
                              setAdmissionConfig({
                                ...admissionConfig,
                                quotaRound: { ...admissionConfig.quotaRound, dateDisplay: e.target.value },
                              })
                            }
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-bold text-slate-700 bg-slate-100"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-600">คำอธิบายรายละเอียดรอบโควตา</label>
                          <textarea
                            rows={2}
                            value={admissionConfig.quotaRound?.description || ""}
                            onChange={(e) =>
                              setAdmissionConfig({
                                ...admissionConfig,
                                quotaRound: { ...admissionConfig.quotaRound, description: e.target.value },
                              })
                            }
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-medium"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Teacher Recruitment Card (รับสมัครครูและบุคลากร) */}
                    <div className={`bg-white rounded-2xl border-2 p-6 shadow-sm space-y-5 transition-all lg:col-span-2 ${admissionConfig.teacherRecruitment?.isOpen ? "border-emerald-500 ring-2 ring-emerald-100" : "border-amber-400 bg-amber-50/20"}`}>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-red-800 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                            💼
                          </span>
                          <div>
                            <h5 className="font-extrabold text-slate-900 text-sm">ระบบรับสมัครครูและบุคลากรทางการศึกษา (HR & Teacher Recruitment)</h5>
                            <span className="text-[11px] text-slate-400 font-semibold">จ้างเหมาบริการ ตามระเบียบพัสดุ การจัดซื้อจัดจ้างฯ ประจำปีการศึกษา 2570</span>
                          </div>
                        </div>
                        <span className={`text-xs font-extrabold px-3 py-1 rounded-full ${admissionConfig.teacherRecruitment?.isOpen ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800 border border-amber-300"}`}>
                          {admissionConfig.teacherRecruitment?.isOpen ? "🟢 เปิดรับสมัคร" : "🔒 ปิดรับสมัครชั่วคราว"}
                        </span>
                      </div>

                      <div className="space-y-4 text-xs">
                        <div className="space-y-1.5">
                          <label className="font-bold text-slate-700">สถานะเปิดรับสมัครครูและบุคลากร</label>
                          <select
                            value={String(admissionConfig.teacherRecruitment?.isOpen ?? false)}
                            onChange={(e) => {
                              const isOpen = e.target.value === "true";
                              setAdmissionConfig({
                                ...admissionConfig,
                                teacherRecruitment: {
                                  ...(admissionConfig.teacherRecruitment || {}),
                                  isOpen,
                                  status: isOpen ? "open" : "closed",
                                  closedNoticeTitle: "ปิดระบบรับสมัครครูและบุคลากรทางการศึกษาชั่วคราว",
                                  closedNoticeDetails: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ได้ปิดรับการส่งใบสมัครใหม่ชั่วคราว จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ ผู้ที่ยื่นใบสมัครไว้แล้วสามารถตรวจสอบผลการพิจารณาหรือพิมพ์เอกสารได้ตามปกติ",
                                  updatedAt: new Date().toISOString()
                                },
                              });
                            }}
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-bold focus:border-red-500 focus:outline-none"
                          >
                            <option value="false">🔒 ปิดรับสมัครชั่วคราว (CLOSED - ปิดระบบรับสมัครจนกว่าจะแจ้งเปิดรอบใหม่)</option>
                            <option value="true">🟢 เปิดรับสมัคร (ACTIVE - เปิดรับสมัครออนไลน์)</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">หัวข้อประกาศแจ้งเตือนเมื่อปิดรับสมัคร</label>
                            <input
                              type="text"
                              value={admissionConfig.teacherRecruitment?.closedNoticeTitle || "ปิดระบบรับสมัครครูและบุคลากรทางการศึกษาชั่วคราว"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  teacherRecruitment: {
                                    ...(admissionConfig.teacherRecruitment || {}),
                                    closedNoticeTitle: e.target.value
                                  }
                                })
                              }
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold text-amber-800"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="font-bold text-slate-600">เบอร์โทรและช่องทางติดต่อสอบถาม</label>
                            <input
                              type="text"
                              value={admissionConfig.teacherRecruitment?.contactInfo || "โทร. 038-026-722, LINE OA: @269upyoc"}
                              onChange={(e) =>
                                setAdmissionConfig({
                                  ...admissionConfig,
                                  teacherRecruitment: {
                                    ...(admissionConfig.teacherRecruitment || {}),
                                    contactInfo: e.target.value
                                  }
                                })
                              }
                              className="w-full p-2.5 rounded-xl border border-slate-200 font-semibold"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-slate-600">รายละเอียดประกาศเมื่อปิดรับสมัคร (แสดงบนแบนเนอร์และหน้ากรอกใบสมัคร)</label>
                          <textarea
                            rows={2}
                            value={admissionConfig.teacherRecruitment?.closedNoticeDetails || ""}
                            onChange={(e) =>
                              setAdmissionConfig({
                                ...admissionConfig,
                                teacherRecruitment: {
                                  ...(admissionConfig.teacherRecruitment || {}),
                                  closedNoticeDetails: e.target.value
                                }
                              })
                            }
                            className="w-full p-2.5 rounded-xl border border-slate-200 font-medium"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Announcement Banner Settings */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h5 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      📢 ตั้งค่าแถบประกาศสำคัญหน้าเว็บไซต์
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div className="space-y-1">
                        <label className="font-bold text-slate-600">ป้ายกำกับ (Badge)</label>
                        <input
                          type="text"
                          value={admissionConfig.announcementBanner?.badge || "📢 ประกาศระบบรับสมัคร"}
                          onChange={(e) =>
                            setAdmissionConfig({
                              ...admissionConfig,
                              announcementBanner: {
                                ...admissionConfig.announcementBanner,
                                badge: e.target.value,
                              },
                            })
                          }
                          className="w-full p-2.5 rounded-xl border border-slate-200 font-bold"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-bold text-slate-600">หัวข้อประกาศ (Title)</label>
                        <input
                          type="text"
                          value={admissionConfig.announcementBanner?.title || "ปิดระบบรอบโควตาชั่วคราว และเปิดรับสมัคร 'รอบทั่วไป' (2 พ.ย. 69 – 28 ก.พ. 70)"}
                          onChange={(e) =>
                            setAdmissionConfig({
                              ...admissionConfig,
                              announcementBanner: {
                                ...admissionConfig.announcementBanner,
                                title: e.target.value,
                              },
                            })
                          }
                          className="w-full p-2.5 rounded-xl border border-slate-200 font-bold text-emerald-800"
                        />
                      </div>
                    </div>
                    <div className="space-y-1 text-xs">
                      <label className="font-bold text-slate-600">รายละเอียดประกาศ (Details)</label>
                      <textarea
                        rows={2}
                        value={admissionConfig.announcementBanner?.details || ""}
                        onChange={(e) =>
                          setAdmissionConfig({
                            ...admissionConfig,
                            announcementBanner: {
                              ...admissionConfig.announcementBanner,
                              details: e.target.value,
                            },
                          })
                        }
                        className="w-full p-2.5 rounded-xl border border-slate-200 font-medium text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={savingAdmissionConfig}
                      className="px-8 py-3 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-extrabold text-sm rounded-xl shadow-lg shadow-red-600/20 transition cursor-pointer flex items-center gap-2"
                    >
                      {savingAdmissionConfig ? (
                        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>💾 บันทึกการตั้งค่ารอบรับสมัคร (ซิงค์สู่ Firestore)</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-8 text-center text-slate-400 bg-white rounded-2xl border border-slate-100 font-bold">
                  กำลังโหลดข้อมูลการตั้งค่ารอบรับสมัคร...
                </div>
              )}
            </div>
          )}

          {/* TAB 3: DEPARTMENTS MANAGEMENT */}
          {activeTab === "departments" && (
            <div className="space-y-6" id="panel_departments">
              {/* Add department form */}
              <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
                <h5 className="font-extrabold text-slate-900 text-sm">🆕 เพิ่มสาขาวิชาเปิดรับสมัครใหม่</h5>
                {deptError && <p className="text-xs text-red-600 font-bold">{deptError}</p>}
                <form onSubmit={handleAddDept} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">ระดับชั้นหลักสูตร</label>
                    <select
                      value={newDept.level}
                      onChange={(e: any) => setNewDept({ ...newDept, level: e.target.value })}
                      className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                    >
                      <option value="ปวช.">ปวช. (หลักสูตร 3 ปี)</option>
                      <option value="ปวส.">ปวส. (หลักสูตร 2 ปี)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">รหัสย่อสาขา (e.g. ML, MC)</label>
                    <input
                      type="text"
                      maxLength={3}
                      placeholder="เช่น ML"
                      value={newDept.code}
                      onChange={(e) => setNewDept({ ...newDept, code: e.target.value })}
                      className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600">ชื่อเต็มภาษาไทยของสาขาวิชา</label>
                    <input
                      type="text"
                      placeholder="เช่น เมคคาทรอนิกส์และหุ่นยนต์"
                      value={newDept.name}
                      onChange={(e) => setNewDept({ ...newDept, name: e.target.value })}
                      className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Plus className="w-4 h-4" /> บันทึกสาขาวิชา
                  </button>
                </form>
              </div>

              {/* Department Table List */}
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-500 font-extrabold">
                      <th className="p-4">ระดับ</th>
                      <th className="p-4">รหัสสาขา</th>
                      <th className="p-4">ชื่อสาขาวิชา</th>
                      <th className="p-4">สถานะการเปิดรับสมัคร</th>
                      <th className="p-4 text-right">เปิด/ปิด รับสมัคร</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-600">
                    {editedDepts.map((d, index) => (
                      <tr key={`${d.level}-${d.code}`} className="hover:bg-slate-50/50">
                        <td className="p-4 font-bold">{d.level}</td>
                        <td className="p-4 font-mono font-bold text-slate-800">{d.code}</td>
                        <td className="p-4 font-semibold text-slate-700">{d.name}</td>
                        <td className="p-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            d.active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                          }`}>
                            {d.active ? "เปิดรับสมัครออนไลน์" : "ปิดรับสมัครออนไลน์แล้ว"}
                          </span>
                        </td>
                        <td className="p-4 text-right">
                          <label className="inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={d.active}
                              onChange={() => handleToggleDept(index)}
                              className="sr-only peer"
                            />
                            <div className="relative w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: CUSTOM FIELDS */}
          {activeTab === "fields" && (
            <div className="space-y-6" id="panel_fields">
              {/* Add Custom Field Form */}
              <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
                <h5 className="font-extrabold text-slate-900 text-sm">⚙️ เพิ่มหัวข้อคำถามพิเศษเพิ่มเติมในใบสมัคร</h5>
                {fieldError && <p className="text-xs text-red-600 font-bold">{fieldError}</p>}
                <form onSubmit={handleAddCustomField} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-600">หัวข้อคำถามในฟอร์มสมัครเรียน</label>
                      <input
                        type="text"
                        placeholder="เช่น ไซส์เสื้อชมรม หรือ ของสะสม"
                        value={newField.label}
                        onChange={(e) => setNewField({ ...newField, label: e.target.value })}
                        className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-600">ประเภทข้อมูลรับคำตอบ</label>
                      <select
                        value={newField.type}
                        onChange={(e: any) => setNewField({ ...newField, type: e.target.value })}
                        className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                      >
                        <option value="text">ข้อความธรรมดา (Text)</option>
                        <option value="number">เฉพาะตัวเลข (Number)</option>
                        <option value="select">ตัวเลือกเมนูย่อย (Select / Dropdown)</option>
                        <option value="checkbox">กดยอมรับ / ติ๊กถูก (Checkbox)</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-600">จำเป็นต้องกรอกหรือไม่</label>
                      <select
                        value={String(newField.required)}
                        onChange={(e) => setNewField({ ...newField, required: e.target.value === "true" })}
                        className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                      >
                        <option value="false">ไม่บังคับกรอก (Optional)</option>
                        <option value="true">บังคับกรอกข้อมูล (Required * )</option>
                      </select>
                    </div>
                  </div>

                  {newField.type === "select" && (
                    <div className="space-y-1 bg-amber-50/50 p-4 rounded-xl border border-amber-100">
                      <label className="text-xs font-bold text-amber-900">กำหนดรายการตัวเลือก (คั่นคำตอบด้วยเครื่องหมายคอมม่า , )</label>
                      <input
                        type="text"
                        placeholder="เช่น S, M, L, XL, XXL"
                        value={newField.optionsStr}
                        onChange={(e) => setNewField({ ...newField, optionsStr: e.target.value })}
                        className="w-full text-xs rounded-xl border border-slate-200 bg-white p-2.5 focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="py-2.5 px-6 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Plus className="w-4 h-4" /> เพิ่มคำถามลงฟอร์มสมัครเรียน
                  </button>
                </form>
              </div>

              {/* Custom fields list */}
              <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-500 font-extrabold">
                      <th className="p-4">หัวข้อคำถามในฟอร์ม</th>
                      <th className="p-4">ประเภทของคำตอบ</th>
                      <th className="p-4 text-center">จำเป็น</th>
                      <th className="p-4">รายการตัวเลือก (ถ้ามี)</th>
                      <th className="p-4 text-right">การจัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-600">
                    {customFields.map((cf) => (
                      <tr key={cf.id} className="hover:bg-slate-50/50">
                        <td className="p-4 font-bold text-slate-800">{cf.label}</td>
                        <td className="p-4 font-mono font-semibold">{cf.type}</td>
                        <td className="p-4 text-center">
                          {cf.required ? (
                            <span className="text-red-600 font-extrabold">บังคับ *</span>
                          ) : (
                            <span className="text-slate-400">ไม่บังคับ</span>
                          )}
                        </td>
                        <td className="p-4 text-slate-500 max-w-xs truncate">
                          {cf.options ? cf.options.join(", ") : "-"}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => handleDeleteCustomField(cf.id)}
                            className="p-1.5 hover:bg-red-50 text-red-500 hover:text-red-700 rounded-lg transition"
                            title="ลบคำถามออกจากระบบ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: ADMINS MANAGEMENT */}
          {activeTab === "admins" && (
            <div className="space-y-6" id="panel_admins">
              {currentUser.role.includes("แอดมิน") || currentUser.role.includes("ผู้อำนวยการ") || currentUser.role.includes("รอง") ? (
                <>
                  {/* Add Admin Form */}
                  <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
                    <h5 className="font-extrabold text-slate-900 text-sm">👥 แต่งตั้งและอนุมัติสิทธิ์ผู้ดูแลระบบเพิ่ม</h5>
                    {adminError && <p className="text-xs text-red-600 font-bold">{adminError}</p>}
                    <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-600">ที่อยู่อีเมลเข้าสู่ระบบ (e.g. name@trct.ac.th)</label>
                        <input
                          type="email"
                          placeholder="e.g. some@trct.ac.th"
                          value={newAdmin.email}
                          onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                          className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-600">ชื่อจริงและนามสกุล</label>
                        <input
                          type="text"
                          placeholder="เช่น นางวิภาดา มารุ่ง"
                          value={newAdmin.name}
                          onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
                          className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-600">บทบาทความรับผิดชอบ</label>
                        <select
                          value={newAdmin.role}
                          onChange={(e: any) => setNewAdmin({ ...newAdmin, role: e.target.value })}
                          className="w-full text-xs rounded-xl border border-slate-200 p-2.5 focus:outline-none"
                        >
                          <option value="งานแนะแนว">งานแนะแนว</option>
                          <option value="งานทะเบียน">งานทะเบียน</option>
                          <option value="งานการเงิน">งานการเงิน</option>
                          <option value="กลุ่มงานวิชาการ">กลุ่มงานวิชาการ</option>
                          <option value="กลุ่มงานพัฒนานักเรียน นักศึกษา">กลุ่มงานพัฒนานักเรียน นักศึกษา</option>
                          <option value="กลุ่มงานบริหารทรัพยากร">กลุ่มงานบริหารทรัพยากร</option>
                          <option value="กลุ่มงานแผนงานและงบประมาณ">กลุ่มงานแผนงานและงบประมาณ</option>
                          <option value="กลุ่มงานกลยุทธ์และความร่วมมือ">กลุ่มงานกลยุทธ์และความร่วมมือ</option>
                          <option value="รองผู้อำนวยการ">รองผู้อำนวยการ</option>
                          <option value="ผู้อำนวยการ">ผู้อำนวยการ</option>
                          <option value="แอดมินหลัก">แอดมินหลัก</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                      >
                        <Plus className="w-4 h-4" /> แต่งตั้งผู้ดูแล
                      </button>
                    </form>
                  </div>

                  {/* Admin list table */}
                  <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                    <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                      <span className="font-extrabold text-slate-800 text-xs">รายชื่อผู้ดูแลระบบในปัจจุบัน ({adminList.length} บัญชี)</span>
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b bg-slate-50 text-slate-500 font-extrabold">
                          <th className="p-4">ผู้ดูแล</th>
                          <th className="p-4">อีเมล</th>
                          <th className="p-4">บทบาทที่ได้รับมอบ</th>
                          <th className="p-4">สถานะสิทธิ์</th>
                          <th className="p-4 text-center">เปิด/ระงับ สิทธิ์</th>
                          <th className="p-4 text-right">การจัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-600">
                        {(Array.isArray(adminList) ? adminList : []).map((a) => (
                          <tr key={a.email} className="hover:bg-slate-50/50">
                            <td className="p-4 font-bold text-slate-700">{a.name}</td>
                            <td className="p-4 font-mono">{a.email}</td>
                            <td className="p-4 font-bold">
                              <span className="bg-slate-100 px-2.5 py-0.5 rounded text-slate-800">
                                {a.role}
                              </span>
                            </td>
                            <td className="p-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                a.active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                              }`}>
                                {a.active ? "สิทธิ์เข้าใช้งานได้ปกติ" : "ระงับการเข้าใช้ชั่วคราว"}
                              </span>
                            </td>
                            <td className="p-4 text-center">
                              <label className="inline-flex items-center cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={a.active}
                                  onChange={() => handleToggleAdminActive(a.email, a.active)}
                                  disabled={a.email === currentUser?.email}
                                  className="sr-only peer"
                                />
                                <div className="relative w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                              </label>
                            </td>
                            <td className="p-4 text-right">
                              {a.email !== currentUser?.email ? (
                                <button
                                  onClick={() => handleDeleteAdmin(a.email)}
                                  className="p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition cursor-pointer"
                                  title="ลบบัญชีผู้ดูแลนี้"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">บัญชีปัจจุบัน</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="bg-white border border-slate-100 rounded-2xl p-8 shadow-sm text-center space-y-4">
                  <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-slate-900 text-base">จำกัดการเข้าถึงส่วนจัดการผู้ดูแลระบบ</h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                      เฉพาะตำแหน่งผู้บริหาร (ผู้อำนวยการ / รองผู้อำนวยการ) และแอดมินหลักเท่านั้น จึงจะมีสิทธิ์อนุมัติ เพิ่ม หรือแก้ไขสิทธิ์ของผู้ดูแลระบบท่านอื่น
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab("dashboard")}
                    className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl transition cursor-pointer"
                  >
                    กลับสู่หน้าแผงควบคุม (Dashboard)
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: BACKUP & RESTORE */}
          {activeTab === "backup" && (
            <div className="space-y-6" id="panel_backup">
              {backupMessage && (
                <div className={`p-4 rounded-xl border flex items-start gap-3 text-xs sm:text-sm font-semibold animate-fade-in ${
                  backupMessage.type === "success" 
                    ? "bg-emerald-50 border-emerald-100 text-emerald-800" 
                    : "bg-red-50 border-red-100 text-red-800"
                }`}>
                  {backupMessage.type === "success" ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <p>{backupMessage.text}</p>
                    <button 
                      onClick={() => setBackupMessage(null)} 
                      className="text-[11px] underline font-bold text-slate-500 hover:text-slate-800"
                    >
                      ปิดการแจ้งเตือน
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* BACKUP PART */}
                <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-6">
                  <div className="space-y-3">
                    <div className="p-3 bg-red-50 text-red-700 rounded-xl w-12 h-12 flex items-center justify-center">
                      <Database className="w-6 h-6" />
                    </div>
                    <h5 className="font-extrabold text-slate-900 text-base">💾 สำรองข้อมูลฐานข้อมูลและค่าระบบ</h5>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      การสำรองข้อมูลจะช่วยเก็บรักษาความปลอดภัยของระบบ ข้อมูลที่ถูกส่งออกจะประกอบด้วย:
                    </p>
                    <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 font-semibold">
                      <li>ข้อมูลการลงทะเบียนและประวัติของนักเรียนทั้งหมด ({registrations.length} รายการ)</li>
                      <li>🖼️📄 รูปถ่ายผู้สมัคร และไฟล์ PDF เอกสารแนบทั้งหมด (ปพ.1, ทะเบียนบ้าน, บัตรประชาชน ฯลฯ)</li>
                      <li>โครงสร้างและรายละเอียดสาขาวิชาเรียนทั้งหมด ({departments.length} แผนก)</li>
                      <li>รายละเอียดฟิลด์คำถามพิเศษเพิ่ม ({customFields.length} คำถาม)</li>
                      <li>รายชื่อผู้ดูแลระบบที่มีสิทธิ์ทั้งหมด ({adminList.length} บัญชี)</li>
                    </ul>
                  </div>

                  <button
                    onClick={handleDownloadBackup}
                    disabled={backupLoading}
                    className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs sm:text-sm rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-md shadow-red-600/15 disabled:bg-slate-300 disabled:shadow-none"
                  >
                    {backupLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        กำลังจัดเตรียมไฟล์สำรองข้อมูล...
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4" />
                        ดาวน์โหลดไฟล์สำรองข้อมูล (.JSON)
                      </>
                    )}
                  </button>
                </div>

                {/* RESTORE PART */}
                <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-6">
                  <div className="space-y-3">
                    <div className="p-3 bg-amber-50 text-amber-700 rounded-xl w-12 h-12 flex items-center justify-center">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <h5 className="font-extrabold text-slate-900 text-base">🔄 กู้คืนฐานข้อมูลจากไฟล์สำรอง</h5>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      อัปโหลดไฟล์สำรองข้อมูลสกุล <span className="font-bold text-slate-800">.json</span> ที่เคยสำรองไว้จากปุ่มทางซ้ายมือ เพื่อกู้คืนฐานข้อมูลทั้งหมดกลับมายังจุดบันทึกนั้นทันที
                    </p>
                    <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl flex gap-2 text-[11px] text-amber-800 font-semibold leading-relaxed">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                      <span>
                        คำเตือน: การกู้คืนจะเขียนทับข้อมูลในระบบทั้งหมด (ข้อมูลผู้สมัคร, รายชื่อบัญชี, สาขาวิชา) และไม่สามารถย้อนคืนได้
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-600">เลือกไฟล์สำรองเพื่อกู้คืน (.json)</label>
                    <input
                      type="file"
                      accept=".json"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleUploadRestore(file);
                        }
                      }}
                      disabled={restoreLoading}
                      className="w-full text-xs font-semibold text-slate-500 border border-slate-200 rounded-xl p-2.5 focus:outline-none file:mr-3 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-black file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200 file:cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* SYSTEM RESET PART */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-inner space-y-4">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-red-100 text-red-700 rounded-xl shrink-0">
                    <Trash2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h5 className="font-extrabold text-slate-900 text-base">🧹 ล้างข้อมูลและรีเซ็ตระบบ (System Reset)</h5>
                    <p className="text-xs text-slate-500 leading-relaxed font-semibold">
                      ใช้สำหรับการจัดเตรียมระบบใหม่เมื่อเริ่มปีการศึกษาใหม่ หรือใช้รีเซ็ตระบบเพื่อทดสอบการใช้งานใหม่
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <h6 className="font-bold text-slate-800 text-sm">1. ล้างข้อมูลผู้สมัครทั้งหมด (Clear Applications Only)</h6>
                      <p className="text-xs text-slate-500">
                        ลบเฉพาะข้อมูลผู้สมัครเรียน (เหลือ 0 รายการ) และประวัติห้องแชททั้งหมด แต่ยังคงรักษาการตั้งค่าระบบ แผนกวิชา ฟิลด์คำถามพิเศษ และรายชื่อแอดมินไว้ตามเดิม
                      </p>
                    </div>
                    <button
                      onClick={() => handleResetDb("clear-registrations")}
                      disabled={restoreLoading}
                      className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs rounded-lg transition cursor-pointer disabled:bg-slate-300"
                    >
                      {restoreLoading ? "กำลังดำเนินการ..." : "ลบข้อมูลผู้สมัครทั้งหมด (เริ่มรับสมัครใหม่)"}
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <h6 className="font-bold text-slate-800 text-sm">2. รีเซ็ตระบบทั้งหมดเป็นค่าเริ่มต้น (Reset to Demo Defaults)</h6>
                      <p className="text-xs text-slate-500">
                        รีเซ็ตระบบเขียนทับข้อมูลทั้งหมด โดยระบบจะติดตั้งนักเรียนสาธิตจำลอง 5 รายการ และคืนค่าเริ่มต้นของวิทยาลัยตากสินระยองทั้งหมด (แผนกวิชา, SMTP, สิทธิ์แอดมิน)
                      </p>
                    </div>
                    <button
                      onClick={() => handleResetDb("factory-reset")}
                      disabled={restoreLoading}
                      className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-lg transition cursor-pointer disabled:bg-slate-300"
                    >
                      {restoreLoading ? "กำลังดำเนินการ..." : "รีเซ็ตทั้งระบบกลับเป็นค่าเริ่มต้นตัวอย่าง"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: SHARE LINK & QR CODE */}
          {activeTab === "share" && (
            <div className="space-y-6" id="panel_share">
              {/* Banner Header */}
              <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                      แชร์ช่องทางสมัครเรียน
                    </span>
                    <span className="text-blue-200 text-xs">วิทยาลัยเทคโนโลยีตากสินระยอง</span>
                  </div>
                  <h4 className="text-xl font-black tracking-tight flex items-center gap-2">
                    <QrCode className="w-6 h-6 text-amber-400" />
                    ลิงค์รับสมัครแยก & QR Code สำหรับฝากวางเว็บวิทยาลัย
                  </h4>
                  <p className="text-xs text-blue-200/80 max-w-2xl leading-relaxed">
                    สามารถคัดลอกลิงค์ตรง หรือนำโค้ด HTML ไปฝากวางไว้ที่หน้าเว็บหลักของวิทยาลัยฯ พร้อมทั้งใช้โปสเตอร์ QR Code ประชาสัมพันธ์แจกให้นักเรียนสแกนสมัครได้ทันที
                  </p>
                </div>

                <button
                  onClick={handlePrintPoster}
                  className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg shadow-amber-400/20 shrink-0"
                >
                  <Printer className="w-4 h-4" /> พิมพ์โปสเตอร์ QR Code
                </button>
              </div>

              {/* Subtab Navigation for Share & Social Hub */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                  type="button"
                  onClick={() => setShareSubTab("general")}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer ${
                    shareSubTab === "general"
                      ? "bg-slate-900 text-white shadow-md shadow-slate-900/10"
                      : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                  }`}
                >
                  <QrCode className="w-4 h-4 text-amber-400" />
                  <span>1. ลิงก์ตรง & โค้ดฝังเว็บ & โปสเตอร์</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShareSubTab("line")}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer ${
                    shareSubTab === "line"
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                      : "bg-white text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200"
                  }`}
                >
                  <span className="text-base leading-none">🟢</span>
                  <span>2. รับสมัครผ่าน LINE OA & Rich Menu</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShareSubTab("facebook")}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer ${
                    shareSubTab === "facebook"
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/20"
                      : "bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-700 border border-slate-200"
                  }`}
                >
                  <span className="text-base leading-none">📘</span>
                  <span>3. รับสมัครผ่าน Facebook Messenger</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShareSubTab("simulator")}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer ${
                    shareSubTab === "simulator"
                      ? "bg-sky-600 text-white shadow-md shadow-sky-600/20"
                      : "bg-white text-slate-600 hover:bg-sky-50 hover:text-sky-700 border border-slate-200"
                  }`}
                >
                  <Bot className="w-4 h-4 text-sky-300" />
                  <span>4. 🤖 Telegram Bot & เมนูลัด (ฟรี ไม่มีโควต้า)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShareSubTab("analytics")}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition cursor-pointer ${
                    shareSubTab === "analytics"
                      ? "bg-amber-600 text-white shadow-md shadow-amber-600/20"
                      : "bg-white text-slate-600 hover:bg-amber-50 hover:text-amber-700 border border-slate-200"
                  }`}
                >
                  <span className="text-base leading-none">📊</span>
                  <span>5. สถิติผู้สมัครแยกช่องทาง</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("telegram")}
                  className="px-4 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-700 text-white shadow-md shadow-sky-600/25 hover:brightness-110 transition cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-sky-200" />
                  <span>🤖 จัดการ Telegram Bot & แป้นพิมพ์เมนูลัด (ทดแทน Rich Menu ฟรี)</span>
                </button>
              </div>

              {socialSavedMsg && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-2xl text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{socialSavedMsg}</span>
                </div>
              )}

              {/* SUBTAB 1: GENERAL LINK & EMBED & POSTER */}
              {shareSubTab === "general" && (
                <div className="space-y-6">
                  {/* Section 1: Link & HTML Embed Code */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Direct Link Card */}
                    <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                          <ExternalLink className="w-4 h-4 text-blue-600" />
                          1. ลิงก์สำหรับแชร์และประชาสัมพันธ์ (Short & Full URL)
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          เลือกลิงก์ที่ต้องการเพื่อนำไปโพสต์ใน Facebook, LINE, แคปชั่น หรือแชท โดยแนะนำใช้ <strong>ลิงก์สั้น</strong> เพื่อความกระชับและจำง่าย
                        </p>

                        {/* Short Link (Recommended) */}
                        <div className="space-y-1.5 bg-red-50/60 border border-red-200/80 p-3 rounded-2xl">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-black text-red-700 flex items-center gap-1">
                              <span>✂️ ลิงก์สั้น (แนะนำสำหรับโพสต์ Social / แคปชั่น)</span>
                            </span>
                            <span className="text-[9px] bg-red-600 text-white font-black px-1.5 py-0.5 rounded">สั้น กระชับ</span>
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              readOnly
                              value="https://tinyurl.com/27pcym8w"
                              className="w-full text-xs font-mono font-black bg-white border border-red-300 rounded-xl p-2.5 text-red-900 focus:outline-none"
                            />
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText("https://tinyurl.com/27pcym8w");
                                setCopiedShortLink(true);
                                setTimeout(() => setCopiedShortLink(false), 2500);
                              }}
                              className={`px-3.5 py-2 font-black text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                                copiedShortLink
                                  ? "bg-emerald-600 text-white"
                                  : "bg-red-600 hover:bg-red-700 text-white shadow-sm"
                              }`}
                            >
                              {copiedShortLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                              {copiedShortLink ? "คัดลอกแล้ว!" : "คัดลอกลิงก์สั้น"}
                            </button>
                          </div>
                        </div>

                        {/* Full URL */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-500 block">ลิงก์เต็มทางการ (Full URL)</label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              readOnly
                              value={getPersistentAppUrl()}
                              className="w-full text-[11px] font-mono font-semibold bg-slate-50 border border-slate-200 rounded-xl p-2 text-slate-700 focus:outline-none"
                            />
                            <button
                              onClick={() => {
                                const url = getPersistentAppUrl();
                                navigator.clipboard.writeText(url);
                                setCopiedLink(true);
                                setTimeout(() => setCopiedLink(false), 2500);
                              }}
                              className={`px-3 py-2 font-bold text-xs rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0 ${
                                copiedLink
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-800 hover:bg-slate-900 text-white"
                              }`}
                            >
                              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedLink ? "คัดลอกแล้ว" : "คัดลอก"}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> ลิงก์ถาวร พร้อมใช้งาน 24 ชั่วโมง
                        </span>
                        <a
                          href="https://tinyurl.com/27pcym8w"
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-extrabold text-blue-600 hover:underline flex items-center gap-1"
                        >
                          ทดสอบเปิดลิงก์ <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    {/* HTML Embed Code Card */}
                    <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                          <Code className="w-4 h-4 text-purple-600" />
                          2. โค้ด HTML สำหรับฝากวางบนเว็บไซต์วิทยาลัยฯ
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          คัดลอกชุดโค้ด HTML ด้านล่างนี้ไปให้แอดมินหรือเจ้าหน้าที่ผู้ดูแลเว็บหลักของวิทยาลัย นำไปใส่ในหน้าหลักของเว็บเพื่อเปิดปุ่มสมัครเรียน
                        </p>

                        <div className="space-y-2">
                          <textarea
                            readOnly
                            rows={3}
                            value={`<!-- ปุ่มรับสมัครเรียนออนไลน์ วิทยาลัยเทคโนโลยีตากสินระยอง -->\n<a href="${getPersistentAppUrl()}" target="_blank" style="display:inline-block; background-color:#dc2626; color:#ffffff; font-weight:bold; padding:12px 24px; border-radius:12px; text-decoration:none; box-shadow:0 4px 12px rgba(220,38,38,0.3); font-family:sans-serif;">\n  🎓 สมัครเรียนออนไลน์ ปีการศึกษา 2570 (ปวช./ปวส.) วิทยาลัยเทคโนโลยีตากสินระยอง\n</a>`}
                            className="w-full text-[11px] font-mono bg-slate-900 text-slate-200 border border-slate-800 rounded-xl p-3 focus:outline-none resize-none leading-relaxed"
                          />
                          <button
                            onClick={() => {
                              const code = `<!-- ปุ่มรับสมัครเรียนออนไลน์ วิทยาลัยเทคโนโลยีตากสินระยอง -->\n<a href="${getPersistentAppUrl()}" target="_blank" style="display:inline-block; background-color:#dc2626; color:#ffffff; font-weight:bold; padding:12px 24px; border-radius:12px; text-decoration:none; box-shadow:0 4px 12px rgba(220,38,38,0.3); font-family:sans-serif;">\n  🎓 สมัครเรียนออนไลน์ ปีการศึกษา 2570 (ปวช./ปวส.) วิทยาลัยเทคโนโลยีตากสินระยอง\n</a>`;
                              navigator.clipboard.writeText(code);
                              setCopiedCode(true);
                              setTimeout(() => setCopiedCode(false), 2500);
                            }}
                            className={`w-full py-2.5 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                              copiedCode
                                ? "bg-emerald-600 text-white"
                                : "bg-purple-700 hover:bg-purple-800 text-white"
                            }`}
                          >
                            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            {copiedCode ? "คัดลอกโค้ด HTML เรียบร้อยแล้ว!" : "คัดลอกโค้ด HTML ฝากวางเว็บวิทยาลัย"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Promotional Text & Official QR Poster Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Social Media Text */}
                    <div className="lg:col-span-1 bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4 flex flex-col justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
                          <Share2 className="w-4 h-4 text-amber-600" />
                          3. ข้อความประชาสัมพันธ์ทั่วไป
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          ข้อความเชิญชวนสำเร็จรูป สำหรับส่งในกลุ่ม Line ห้องเรียน หรือโพสต์ลงเพจเฟซบุ๊กวิทยาลัยฯ
                        </p>

                        <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-xl space-y-2 text-xs text-slate-700 leading-relaxed font-medium">
                          <p className="font-extrabold text-slate-900">
                            📢 ประชาสัมพันธ์การรับสมัครนักเรียน นักศึกษาใหม่
                          </p>
                          <p>
                            🏛️ <strong>วิทยาลัยเทคโนโลยีตากสินระยอง</strong><br />
                            เปิดรับสมัครเข้าเรียน ปีการศึกษา 2570 (ระดับ ปวช. และ ปวส.)
                          </p>
                          <p className="text-amber-900 font-bold">
                            ✨ "เกิดระยอง เรียนระยอง ทำงานระยอง"
                          </p>
                          <p>
                            👉 สมัครเรียนออนไลน์ได้ง่ายๆ ตลอด 24 ชม. ที่:<br />
                            <code className="text-blue-700 font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-200">
                              {getPersistentAppUrl()}
                            </code>
                          </p>
                          <p className="text-[11px] text-slate-500">
                            📲 หรือสแกน QR Code จากโปสเตอร์ประชาสัมพันธ์เพื่อเข้าสู่ฟอร์มสมัครเรียนได้ทันที (สมัครฟรี รู้ผลอนุมัติรวดเร็ว)
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          const shareUrl = getPersistentAppUrl();
                          const text = `📢 ประชาสัมพันธ์การรับสมัครนักเรียน นักศึกษาใหม่\n🏛️ วิทยาลัยเทคโนโลยีตากสินระยอง\nเปิดรับสมัครเข้าเรียน ปีการศึกษา 2570 (ระดับ ปวช. และ ปวส.)\n\n✨ "เกิดระยอง เรียนระยอง ทำงานระยอง"\n\n👉 สมัครเรียนออนไลน์ได้ง่ายๆ ตลอด 24 ชม. ที่:\n🔗 ${shareUrl}\n\n📲 หรือสแกน QR Code เพื่อเข้าสู่ระบบสมัครเรียนทันที (สมัครฟรี ไม่มีค่าธรรมเนียม)`;
                          navigator.clipboard.writeText(text);
                          setCopiedMsg(true);
                          setTimeout(() => setCopiedMsg(false), 2500);
                        }}
                        className={`w-full py-2.5 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          copiedMsg
                            ? "bg-emerald-600 text-white"
                            : "bg-amber-600 hover:bg-amber-700 text-white"
                        }`}
                      >
                        {copiedMsg ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedMsg ? "คัดลอกข้อความประชาสัมพันธ์แล้ว!" : "คัดลอกข้อความส่ง Line / FB"}
                      </button>
                    </div>

                    {/* QR Code Poster Preview Box */}
                    <div className="lg:col-span-2 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 text-white border border-slate-800 rounded-2xl p-6 shadow-lg space-y-6 flex flex-col justify-between">
                      <div className="space-y-4">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                          <div className="flex items-center gap-2">
                            <QrCode className="w-5 h-5 text-amber-400" />
                            <span className="font-extrabold text-sm text-white">4. โปสเตอร์ QR Code รับสมัครเรียนอย่างเป็นทางการ</span>
                          </div>
                          <span className="text-[10px] bg-amber-400/20 text-amber-300 font-extrabold px-2.5 py-0.5 rounded-full border border-amber-400/30">
                            สแกนแล้วเปิดหน้าสมัครทันที
                          </span>
                        </div>

                        <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 max-w-lg mx-auto shadow-2xl text-center space-y-5 border-4 border-amber-400">
                          <div className="flex justify-center items-center gap-3">
                            <img src={PAO_LOGO_URL} alt="อบจ.ระยอง" className="h-12 w-auto object-contain" />
                            <img src={COLLEGE_LOGO_URL} alt="วิทยาลัยตากสินระยอง" className="h-12 w-auto object-contain" />
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs font-bold text-blue-900 uppercase tracking-widest">วิทยาลัยเทคโนโลยีตากสินระยอง</p>
                            <h5 className="text-lg sm:text-xl font-black text-red-600 tracking-tight leading-snug">
                              📢 เปิดรับสมัครนักเรียน นักศึกษาใหม่
                            </h5>
                            <p className="text-xs font-extrabold text-slate-700">ปีการศึกษา 2570 (ระดับ ปวช. และ ปวส.)</p>
                            <p className="text-[11px] text-amber-600 font-bold bg-amber-50 py-1 px-3 rounded-full inline-block mt-1">
                              ✨ เกิดระยอง เรียนระยอง ทำงานระยอง ✨
                            </p>
                          </div>

                          {/* QR CODE DISPLAY */}
                          <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-4 inline-block shadow-inner">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
                                getPersistentAppUrl()
                              )}`}
                              alt="QR Code รับสมัครเรียน"
                              className="w-48 h-48 sm:w-56 sm:h-56 mx-auto rounded-xl shadow-md border border-white"
                            />
                            <p className="text-[11px] font-black text-red-600 mt-2 flex items-center justify-center gap-1">
                              👉 สแกน QR Code เพื่อสมัครเรียนออนไลน์
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 mt-0.5 font-bold">
                              {getPersistentAppUrl()}
                            </p>
                          </div>

                          <div className="text-[11px] text-slate-500 font-semibold leading-relaxed border-t border-slate-100 pt-3">
                            ศูนย์รับสมัคร งานแนะแนว วิทยาลัยเทคโนโลยีตากสินระยอง โทร. 038-011244
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap gap-3 pt-2">
                        <button
                          onClick={() => {
                            const url = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encodeURIComponent(
                              getPersistentAppUrl()
                            )}`;
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = "trct_admission_qrcode.png";
                            a.target = "_blank";
                            a.click();
                          }}
                          className="w-full sm:w-1/2 py-3 bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 border border-slate-700 transition cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-amber-400" /> ดาวน์โหลดเฉพาะรูป QR Code
                        </button>

                        <button
                          onClick={handlePrintPoster}
                          className="w-full sm:w-1/2 py-3 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition cursor-pointer"
                        >
                          <Printer className="w-4 h-4" /> พิมพ์โปสเตอร์เต็มแผ่น (A4)
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB 2: LINE OFFICIAL ACCOUNT (LINE OA) & RICH MENU */}
              {shareSubTab === "line" && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white p-6 rounded-2xl border border-emerald-500/30 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                          LINE OA INTEGRATION
                        </span>
                        <span className="text-emerald-300 text-xs font-bold">ช่องทางรับสมัครผ่าน LINE Official Account</span>
                      </div>
                      <h4 className="text-xl font-black tracking-tight flex items-center gap-2">
                        <span className="text-2xl">💬</span>
                        ตั้งค่า & คู่มือการเชื่อมต่อ LINE Official Account
                      </h4>
                      <p className="text-xs text-emerald-150 text-slate-300 max-w-2xl leading-relaxed">
                        เปิดให้นักเรียนสมัครเรียน ตรวจสอบผล และสอบถามข้อมูลผ่าน LINE OA ของวิทยาลัยได้ง่ายๆ ตลอด 24 ชม. ด้วย Rich Menu และระบบ Tracking ช่องทางอัตโนมัติ
                      </p>
                    </div>

                    <a
                      href={socialChannels?.lineOa?.addFriendUrl || "https://line.me/R/ti/p/@269upyoc"}
                      target="_blank"
                      rel="noreferrer"
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg shadow-emerald-500/20 shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" /> ทดสอบเปิด LINE Add Friend
                    </a>
                  </div>

                  {/* Quota Notice & Switch to Telegram recommendation */}
                  <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="font-extrabold text-amber-900">
                          ข้อจำกัดโควต้าฟรีของ LINE Official Account (300-500 ข้อความ/เดือน)
                        </p>
                        <p className="text-amber-800 text-[11px] leading-relaxed">
                          เนื่องจาก LINE OA บัญชีฟรีจำกัดจำนวนส่งข้อความ หากเต็มโควต้า แนะนำให้เปิดใช้งาน <strong>Telegram Bot รับสมัครเรียน</strong> ซึ่งใช้งานฟรี 100% ไม่มีลิมิตข้อความ และมีเมนูลัด 6 ปุ่มเหมือน Rich Menu ทุกประการ
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("telegram")}
                      className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs rounded-xl shadow transition shrink-0 cursor-pointer flex items-center gap-1.5 active:scale-95"
                    >
                      <Bot className="w-4 h-4" />
                      <span>เปิดระบบ Telegram Bot</span>
                    </button>
                  </div>

                  {/* Settings Form for LINE OA */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h5 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                        ⚙️ กำหนดค่า LINE Official Account ของวิทยาลัยฯ
                      </h5>
                      <span className="text-[11px] font-bold text-slate-400">แก้ไขข้อมูลเพื่อให้ลิงก์ตรงกับบัญชีจริงของโรงเรียน</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">LINE ID (ขึ้นต้นด้วย @)</label>
                        <input
                          type="text"
                          value={socialChannels?.lineOa?.lineId || "@269upyoc"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            lineOa: {
                              ...(socialChannels?.lineOa || { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" }),
                              lineId: e.target.value
                            }
                          })}
                          placeholder="เช่น @trct.admission หรือ @269upyoc"
                          className="w-full text-xs font-semibold p-3 border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">URL เพิ่มเพื่อน (LINE Add Friend Link)</label>
                        <input
                          type="text"
                          value={socialChannels?.lineOa?.addFriendUrl || "https://line.me/R/ti/p/@269upyoc"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            lineOa: {
                              ...(socialChannels?.lineOa || { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" }),
                              addFriendUrl: e.target.value
                            }
                          })}
                          placeholder="เช่น https://line.me/R/ti/p/@269upyoc หรือ https://page.line.me/..."
                          className="w-full text-xs font-semibold p-3 border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-2 space-y-1">
                        <label className="text-xs font-bold text-slate-700">ข้อความต้อนรับเมื่อแอด LINE (Greeting Message Template)</label>
                        <textarea
                          rows={3}
                          value={socialChannels?.lineOa?.welcomeMessage || "สวัสดีครับ/ค่ะ ยินดีต้อนรับสู่ LINE Official Account วิทยาลัยเทคโนโลยีตากสินระยอง 🎓 ข้อมูลการรับสมัครรอบทั่วไป ปีการศึกษา 2570 เปิดรับสมัครแล้วตั้งแต่วันนี้ถึง 28 ก.พ. 70 ไม่กำหนดเกรดขั้นต่ำ"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            lineOa: {
                              ...(socialChannels?.lineOa || { enabled: true, lineId: "@269upyoc", addFriendUrl: "https://line.me/R/ti/p/@269upyoc", title: "", description: "", welcomeMessage: "" }),
                              welcomeMessage: e.target.value
                            }
                          })}
                          className="w-full text-xs font-medium p-3 border border-slate-200 rounded-xl focus:border-emerald-500 focus:outline-none leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleSaveSocialChannels()}
                        disabled={savingSocialChannels}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-md shadow-emerald-600/20 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        {savingSocialChannels ? "กำลังบันทึก..." : "บันทึกการตั้งค่า LINE OA"}
                      </button>
                    </div>
                  </div>

                  {/* Action URLs for Rich Menu (Copy-paste ready) */}
                  <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-md space-y-4 border border-slate-800">
                    <div>
                      <h5 className="font-extrabold text-base text-emerald-400 flex items-center gap-2">
                        📋 ลิงก์ตรงสำหรับใส่ในปุ่ม Rich Menu (มีระบบตรวจจับช่องทาง LINE อัตโนมัติ)
                      </h5>
                      <p className="text-xs text-slate-400 mt-1">
                        นำ URL เหล่านี้ไปใส่ใน Action Type = "Link (ลิงก์)" ในระบบ LINE Official Account Manager
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {/* Button 1 URL */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-amber-400">ปุ่มที่ 1: สมัครเรียนรอบทั่วไป 2570 (แนะนำให้เด่นที่สุด)</span>
                          <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">URI LINK</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}?channel=line`}
                          className="w-full text-[11px] font-mono bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-emerald-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${getPersistentAppUrl()}?channel=line`);
                            setCopiedLineLink(true);
                            setTimeout(() => setCopiedLineLink(false), 2000);
                          }}
                          className="w-full py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          {copiedLineLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedLineLink ? "คัดลอกลิงก์สมัครผ่าน LINE แล้ว!" : "คัดลอกลิงก์ปุ่มสมัคร (LINE Tracking)"}
                        </button>
                      </div>

                      {/* Button 2 URL */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-amber-400">ปุ่มที่ 2: ตรวจสอบสถานะ & พิมพ์ใบสมัคร</span>
                          <span className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-bold">URI LINK</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}?page=print`}
                          className="w-full text-[11px] font-mono bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-blue-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${getPersistentAppUrl()}?page=print`);
                            alert("คัดลอกลิงก์ตรวจสอบสถานะเรียบร้อยแล้ว");
                          }}
                          className="w-full py-1.5 bg-blue-700 hover:bg-blue-600 text-white font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์ตรวจสอบสถานะ
                        </button>
                      </div>

                      {/* Button 3 URL */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-amber-400">ปุ่มที่ 3: แผนกวิชา & สิทธิ์เรียนฟรี</span>
                          <span className="text-[10px] bg-purple-600 text-white px-2 py-0.5 rounded-full font-bold">URI LINK</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}#departments`}
                          className="w-full text-[11px] font-mono bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-purple-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${getPersistentAppUrl()}#departments`);
                            alert("คัดลอกลิงก์แผนกวิชาเรียบร้อยแล้ว");
                          }}
                          className="w-full py-1.5 bg-purple-700 hover:bg-purple-600 text-white font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์แผนกวิชา
                        </button>
                      </div>

                      {/* Button 4 Action */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-amber-400">ปุ่มที่ 4: คุยกับอาจารย์แนะแนว</span>
                          <span className="text-[10px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full font-bold">TEXT ACTION</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value="ติดต่ออาจารย์ฝ่ายรับสมัครและแนะแนว โทร 038-026722"
                          className="w-full text-[11px] font-sans bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-amber-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText("ติดต่ออาจารย์ฝ่ายรับสมัครและแนะแนว โทร 038-026722");
                            alert("คัดลอกข้อความแชทเรียบร้อยแล้ว");
                          }}
                          className="w-full py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> คัดลอกข้อความ Action
                        </button>
                      </div>

                      {/* Button 5 URL: Teacher Recruitment */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-amber-500/30 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-amber-300">ปุ่มที่ 5: 💼 รับสมัครครูและบุคลากร (HR)</span>
                          <span className="text-[10px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full font-black">URI LINK</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}?page=teacher&channel=line`}
                          className="w-full text-[11px] font-mono bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-amber-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${getPersistentAppUrl()}?page=teacher&channel=line`);
                            alert("คัดลอกลิงก์รับสมัครครู (LINE Tracking) เรียบร้อยแล้ว");
                          }}
                          className="w-full py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์สมัครครู & บุคลากร
                        </button>
                      </div>

                      {/* Button 6 URL: Check Teacher Application Status */}
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="font-extrabold text-slate-300">ปุ่มที่ 6: 🔍 ตรวจสอบผลสมัครครู/บุคลากร</span>
                          <span className="text-[10px] bg-slate-700 text-white px-2 py-0.5 rounded-full font-bold">URI LINK</span>
                        </div>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}?page=teacher&tab=check`}
                          className="w-full text-[11px] font-mono bg-slate-900 p-2.5 rounded-lg border border-slate-800 text-slate-300 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(`${getPersistentAppUrl()}?page=teacher&tab=check`);
                            alert("คัดลอกลิงก์ตรวจสอบผลสมัครครูเรียบร้อยแล้ว");
                          }}
                          className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์ตรวจสอบผลสมัครครู
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Step-by-Step Practical Setup Guide for LINE Official Account */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                    <div>
                      <h5 className="font-black text-slate-900 text-base flex items-center gap-2">
                        📖 ขั้นตอนการตั้งค่าบนระบบ LINE Official Account Manager (ทำตามได้ทันที)
                      </h5>
                      <p className="text-xs text-slate-500 mt-1">
                        คำแนะนำทีละขั้นตอนสำหรับแอดมินหรืออาจารย์ผู้ดูแล LINE Official Account ของวิทยาลัย
                      </p>
                    </div>

                    <div className="space-y-4 text-xs text-slate-700">
                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">1</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">เข้าสู่ระบบ LINE OA Manager</h6>
                          <p className="text-slate-600 leading-relaxed">
                            เปิดเว็บไซต์ <a href="https://manager.line.biz" target="_blank" rel="noreferrer" className="text-emerald-700 font-extrabold underline">manager.line.biz</a> ล็อกอินด้วยบัญชี LINE ของท่าน แล้วเลือกบัญชีทางการของวิทยาลัยเทคโนโลยีตากสินระยอง
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">2</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">สร้างเมนูลัดด้านล่างหน้าจอ (Rich Menus)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            ไปที่เมนูด้านซ้าย <strong>"การเพิ่มผู้ติดตามและแชท" &gt; "ริชเมนู (Rich Menus)"</strong> &gt; กดปุ่ม <strong>"สร้างริชเมนู (Create New)"</strong> ตั้งชื่อเมนูว่า <em>"รับสมัครเรียน 2570"</em> และกำหนดช่วงเวลาแสดงผลตลอดปีการศึกษา
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">3</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">เลือกเทมเพลตและกำหนดการทำงานของแต่ละปุ่ม (Actions)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            เลือกเทมเพลตแบบ 6 ช่อง (ขนาดใหญ่) หรือ 4 ช่อง จากนั้นในช่อง Action ให้เลือกประเภท <strong>"ลิงก์ (Link)"</strong> แล้วคัดลอก URL สำหรับสมัครผ่าน LINE จากตารางด้านบนไปใส่ เมื่อนักเรียนแตะปุ่มใน LINE ระบบจะเปิดหน้าสมัครเรียนพร้อมแท็ก <strong>LINE OA</strong> ให้อัตโนมัติ
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">4</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">ตั้งค่าข้อความทักทายเพื่อนใหม่ (Greeting Message)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            ไปที่เมนู <strong>"ข้อความตอบกลับอัตโนมัติ" &gt; "ข้อความทักทายเพื่อนใหม่"</strong> นำข้อความต้อนรับด้านล่างไปวาง เพื่อให้นักเรียนที่เพิ่งกดแอด LINE ได้รับข้อความเชิญชวนสมัครเรียนพร้อมลิงก์ทันที
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-emerald-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">5</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">ตั้งค่าข้อความตอบกลับคีย์เวิร์ด (Auto-Response Keywords)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            ตั้งคีย์เวิร์ดเช่น <em>"สมัครเรียน", "รอบทั่วไป", "ค่าเทอม", "เอกสาร"</em> เมื่อนักเรียนพิมพ์คำเหล่านี้ในแชท บอทจะตอบกลับข้อมูลพร้อมปุ่มลิงก์รับสมัครให้อัตโนมัติแม้เจ้าหน้าที่จะอยู่นอกเวลาทำการ
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB 3: FACEBOOK MESSENGER & PAGE INTEGRATION */}
              {shareSubTab === "facebook" && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  <div className="bg-gradient-to-r from-blue-950 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl border border-blue-500/30 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="bg-blue-500 text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                          MESSENGER INTEGRATION
                        </span>
                        <span className="text-blue-300 text-xs font-bold">ช่องทางรับสมัครผ่าน Facebook Messenger & Page</span>
                      </div>
                      <h4 className="text-xl font-black tracking-tight flex items-center gap-2">
                        <span className="text-2xl">📘</span>
                        ตั้งค่า & คู่มือการเชื่อมต่อ Facebook Messenger
                      </h4>
                      <p className="text-xs text-blue-150 text-slate-300 max-w-2xl leading-relaxed">
                        เปลี่ยนผู้ติดตามแฟนเพจเฟซบุ๊กวิทยาลัยฯ ให้เป็นนักเรียนใหม่ทันที ด้วยปุ่ม Action Button "สมัครเรียน" และระบบแชทตอบคำถามอัตโนมัติบน Meta Business Suite
                      </p>
                    </div>

                    <a
                      href={socialChannels?.facebook?.messengerUrl || "https://m.me/361443227708329"}
                      target="_blank"
                      rel="noreferrer"
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-lg shadow-blue-600/30 shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" /> ทดสอบเปิดแชท Messenger (m.me)
                    </a>
                  </div>

                  {/* Settings Form for Facebook */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h5 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                        ⚙️ กำหนดค่า Facebook Page & Messenger ของวิทยาลัยฯ
                      </h5>
                      <span className="text-[11px] font-bold text-slate-400">แก้ไขข้อมูลเพื่อให้ปุ่มชี้ไปยังเพจจริงของวิทยาลัย</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">ชื่อเพจ Facebook ทางการ</label>
                        <input
                          type="text"
                          value={socialChannels?.facebook?.pageName || "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "", addFriendUrl: "", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            facebook: {
                              ...(socialChannels?.facebook || { enabled: true, pageName: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }),
                              pageName: e.target.value
                            }
                          })}
                          placeholder="วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง"
                          className="w-full text-xs font-semibold p-3 border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">ลิงก์แฟนเพจ Facebook (Page URL)</label>
                        <input
                          type="text"
                          value={socialChannels?.facebook?.pageUrl || "https://www.facebook.com/361443227708329"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "", addFriendUrl: "", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "https://www.facebook.com/361443227708329", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            facebook: {
                              ...(socialChannels?.facebook || { enabled: true, pageName: "", pageUrl: "https://www.facebook.com/361443227708329", messengerUrl: "", title: "", description: "", welcomeMessage: "" }),
                              pageUrl: e.target.value
                            }
                          })}
                          placeholder="https://www.facebook.com/361443227708329"
                          className="w-full text-xs font-semibold p-3 border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">ลิงก์ส่งข้อความด่วน Messenger (m.me Link)</label>
                        <input
                          type="text"
                          value={socialChannels?.facebook?.messengerUrl || "https://m.me/361443227708329"}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "", addFriendUrl: "", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "", messengerUrl: "https://m.me/361443227708329", title: "", description: "", welcomeMessage: "" }
                            }),
                            facebook: {
                              ...(socialChannels?.facebook || { enabled: true, pageName: "", pageUrl: "", messengerUrl: "https://m.me/361443227708329", title: "", description: "", welcomeMessage: "" }),
                              messengerUrl: e.target.value
                            }
                          })}
                          placeholder="https://m.me/361443227708329"
                          className="w-full text-xs font-semibold p-3 border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none"
                        />
                      </div>

                      {/* 1. Student Admission Link */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <span>🎓 ลิงก์สมัครเรียน (นักเรียน ปวช./ปวส.) ใส่ในปุ่ม Facebook Page</span>
                          <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-mono">?channel=facebook</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            value={`${getPersistentAppUrl()}?channel=facebook`}
                            className="w-full text-xs font-mono font-bold bg-slate-50 border border-slate-200 p-2.5 rounded-xl focus:outline-none text-blue-700"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`${getPersistentAppUrl()}?channel=facebook`);
                              setCopiedFbLink(true);
                              setTimeout(() => setCopiedFbLink(false), 2000);
                            }}
                            className="px-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0"
                          >
                            {copiedFbLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedFbLink ? "คัดลอกแล้ว" : "คัดลอก"}
                          </button>
                        </div>
                      </div>

                      {/* 2. Teacher Recruitment Link */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <span>💼 ลิงก์สมัครงานครู & บุคลากร (ฝ่ายบุคคล HR) ใส่ใน Facebook</span>
                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-mono">?page=teacher&channel=facebook</span>
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            readOnly
                            value={`${getPersistentAppUrl()}?page=teacher&channel=facebook`}
                            className="w-full text-xs font-mono font-bold bg-slate-50 border border-slate-200 p-2.5 rounded-xl focus:outline-none text-amber-700"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(`${getPersistentAppUrl()}?page=teacher&channel=facebook`);
                              setCopiedFbTeacherLink(true);
                              setTimeout(() => setCopiedFbTeacherLink(false), 2000);
                            }}
                            className="px-3.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl flex items-center gap-1 transition cursor-pointer shrink-0"
                          >
                            {copiedFbTeacherLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedFbTeacherLink ? "คัดลอกแล้ว" : "คัดลอก"}
                          </button>
                        </div>
                      </div>

                      {/* 3. Check Status Link */}
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700">🔍 ลิงก์ตรวจสอบสถานะ & พิมพ์ใบสมัคร</label>
                        <input
                          type="text"
                          readOnly
                          value={`${getPersistentAppUrl()}?page=print`}
                          className="w-full text-xs font-mono bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-slate-600 focus:outline-none"
                        />
                      </div>

                      {/* Instant Reply Template (Both Student & Teacher) */}
                      <div className="md:col-span-2 space-y-1.5">
                        <div className="flex justify-between items-center">
                          <label className="text-xs font-bold text-slate-700">ข้อความตอบกลับทันทีในกล่องข้อความ (Instant Reply Template)</label>
                          <button
                            type="button"
                            onClick={() => {
                              const msg = socialChannels?.facebook?.welcomeMessage || `ยินดีต้อนรับสู่วิทยาลัยเทคโนโลยีตากสินระยอง 🎓\nเปิดรับสมัครออนไลน์ 2570 แล้ววันนี้!\n\n🎓 สมัครเรียน ปวช./ปวส. (เรียนฟรี อบจ.)\n👉 ${getPersistentAppUrl()}?channel=facebook\n\n💼 สมัครงานครู/บุคลากร (จ้างเหมาบริการ)\n👉 ${getPersistentAppUrl()}?page=teacher&channel=facebook\n\n📞 สอบถามเพิ่มเติม โทร 038-026722`;
                              navigator.clipboard.writeText(msg);
                              setCopiedGreetingMsg(true);
                              setTimeout(() => setCopiedGreetingMsg(false), 2000);
                            }}
                            className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedGreetingMsg ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedGreetingMsg ? "คัดลอกข้อความแล้ว!" : "คัดลอกข้อความตอบกลับ"}
                          </button>
                        </div>
                        <textarea
                          rows={4}
                          value={socialChannels?.facebook?.welcomeMessage || `ยินดีต้อนรับสู่วิทยาลัยเทคโนโลยีตากสินระยอง 🎓\nเปิดรับสมัครออนไลน์ 2570 แล้ววันนี้!\n\n🎓 สมัครเรียน ปวช./ปวส. (เรียนฟรี อบจ.)\n👉 ${getPersistentAppUrl()}?channel=facebook\n\n💼 สมัครงานครู/บุคลากร (จ้างเหมาบริการ)\n👉 ${getPersistentAppUrl()}?page=teacher&channel=facebook\n\n📞 สอบถามเพิ่มเติม โทร 038-026722`}
                          onChange={(e) => setSocialChannels({
                            ...(socialChannels || {
                              lineOa: { enabled: true, lineId: "", addFriendUrl: "", title: "", description: "", welcomeMessage: "" },
                              facebook: { enabled: true, pageName: "", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }
                            }),
                            facebook: {
                              ...(socialChannels?.facebook || { enabled: true, pageName: "", pageUrl: "", messengerUrl: "", title: "", description: "", welcomeMessage: "" }),
                              welcomeMessage: e.target.value
                            }
                          })}
                          className="w-full text-xs font-medium p-3 border border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none leading-relaxed"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleSaveSocialChannels()}
                        disabled={savingSocialChannels}
                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl flex items-center gap-2 transition cursor-pointer shadow-md shadow-blue-600/20 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4" />
                        {savingSocialChannels ? "กำลังบันทึก..." : "บันทึกการตั้งค่า Facebook"}
                      </button>
                    </div>
                  </div>

                  {/* Step-by-Step Practical Setup Guide for Facebook Page */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                    <div>
                      <h5 className="font-black text-slate-900 text-base flex items-center gap-2">
                        📖 ขั้นตอนการตั้งค่าบน Facebook Page & Meta Business Suite (4 ขั้นตอน)
                      </h5>
                      <p className="text-xs text-slate-500 mt-1">
                        ขั้นตอนการผูกปุ่มรับสมัครบนเพจ และตั้งค่าแชทตอบกลับอัตโนมัติของฝ่ายรับสมัคร
                      </p>
                    </div>

                    <div className="space-y-4 text-xs text-slate-700">
                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">1</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">เปลี่ยนปุ่มหลักบน Facebook Page (Action Button)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            เข้าหน้าแฟนเพจวิทยาลัยฯ คลิกที่ปุ่ม <strong>"แก้ไขปุ่มดำเนินการ (Edit Action Button)"</strong> ด้านล่างรูปภาพหน้าปก &gt; เลือกปุ่ม <strong>"สมัครเลย (Sign Up)"</strong> หรือ <strong>"ใช้แอป (Use App)"</strong> แล้ววาง URL: <code className="bg-blue-100 text-blue-900 px-1 py-0.5 rounded font-mono font-bold">{getPersistentAppUrl()}?channel=facebook</code>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">2</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">ตั้งค่าข้อความตอบกลับทันที (Instant Reply)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            เข้าสู่ <strong>Meta Business Suite (business.facebook.com)</strong> &gt; ไปที่เมนู <strong>"กล่องข้อความ (Inbox)" &gt; "การทำงานอัตโนมัติ (Automations)"</strong> &gt; เปิดใช้งาน <strong>"Instant Reply"</strong> และคัดลอกข้อความต้อนรับด้านบนไปวาง เพื่อให้ระบบส่งลิงก์สมัครทันทีที่นักเรียนทักแชทเข้ามา
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">3</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">ตั้งค่าคำถามที่พบบ่อย (Frequently Asked Questions - FAQ)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            ในหน้า Automations คลิกที่ <strong>"คำถามที่พบบ่อย (FAQs)"</strong> สร้างคำถามปุ่มกด 3 ข้อ เช่น:
                            <br />• <em>"สนใจสมัครเรียนรอบทั่วไป 2570 มีสาขาวิชาใดบ้าง?"</em>
                            <br />• <em>"ตรวจสอบสถานะใบสมัครที่ส่งไปแล้ว"</em>
                            <br />• <em>"ต้องการปรึกษาอาจารย์ฝ่ายรับสมัคร"</em>
                            พร้อมแนบปุ่มลิงก์ระบบรับสมัครลงในคำตอบ
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3.5 p-4 bg-slate-50 rounded-xl border border-slate-200">
                        <span className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center font-black shrink-0 text-xs">4</span>
                        <div className="space-y-1">
                          <h6 className="font-bold text-slate-900 text-sm">โพสต์ประชาสัมพันธ์พร้อมปุ่มส่งข้อความ (Send Message Post)</h6>
                          <p className="text-slate-600 leading-relaxed">
                            เมื่อโพสต์ภาพประชาสัมพันธ์รับสมัครรอบทั่วไป ให้เลือกประเภทโพสต์ที่มีปุ่ม <strong>"ส่งข้อความ (Send Message)"</strong> เพื่อให้นักเรียนที่เห็นโพสต์ในฟีด สามารถกดส่งข้อความทักเข้า Messenger และรับลิงก์สมัครได้ทันที
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUBTAB 4: TELEGRAM BOT & INTERACTIVE MENU SIMULATOR */}
              {shareSubTab === "simulator" && (
                <div className="space-y-6">
                  <TelegramBotManager onNavigate={onNavigate} />
                </div>
              )}

              {/* SUBTAB 5: CHANNEL ANALYTICS */}
              {shareSubTab === "analytics" && (
                <div className="space-y-6">
                  {/* Status Banner */}
                  <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-slate-950 text-white p-6 rounded-2xl border border-amber-500/30 shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-1">
                      <span className="bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                        APPLICATION CHANNELS
                      </span>
                      <h4 className="text-xl font-black tracking-tight flex items-center gap-2">
                        📊 สถิติผู้สมัครจำแนกตามช่องทาง (Channel Analytics)
                      </h4>
                      <p className="text-xs text-amber-200/80 max-w-2xl leading-relaxed">
                        วิเคราะห์ประสิทธิภาพของแต่ละช่องทางประชาสัมพันธ์ ทั้ง LINE OA, Facebook Messenger และหน้าเว็บหลัก
                      </p>
                    </div>
                  </div>

                  {/* Channel Cards Grid */}
                  {(() => {
                    const total = registrations.length || 1;
                    const lineCount = registrations.filter((r) => r.channel?.includes("LINE")).length;
                    const fbCount = registrations.filter((r) => r.channel?.includes("Facebook") || r.channel?.includes("Messenger")).length;
                    const teleCount = registrations.filter((r) => r.channel?.includes("Telegram")).length;
                    const webCount = registrations.filter((r) => !r.channel || r.channel === "Web Direct").length;

                    const linePercent = Math.round((lineCount / total) * 100);
                    const fbPercent = Math.round((fbCount / total) * 100);
                    const telePercent = Math.round((teleCount / total) * 100);
                    const webPercent = Math.round((webCount / total) * 100);

                    return (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          {/* Telegram Card */}
                          <div className="bg-white border-2 border-sky-500/50 rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-sky-800 bg-sky-100 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                                <span>✈️</span> Telegram Bot
                              </span>
                              <span className="text-xs font-mono font-bold text-slate-400">{telePercent}%</span>
                            </div>
                            <div className="text-2xl font-black text-slate-900">{teleCount} <span className="text-xs font-bold text-slate-400">คน</span></div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div className="bg-sky-500 h-full rounded-full transition-all duration-500" style={{ width: `${telePercent}%` }}></div>
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium">สมัครผ่าน Telegram Bot (ฟรี ไม่มีโควต้าข้อความ)</p>
                          </div>

                          {/* LINE Card */}
                          <div className="bg-white border-2 border-emerald-500/40 rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                                <span>💬</span> LINE OA
                              </span>
                              <span className="text-xs font-mono font-bold text-slate-400">{linePercent}%</span>
                            </div>
                            <div className="text-2xl font-black text-slate-900">{lineCount} <span className="text-xs font-bold text-slate-400">คน</span></div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${linePercent}%` }}></div>
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium">สมัครผ่านลิงก์จากห้องแชท LINE OA</p>
                          </div>

                          {/* Facebook Card */}
                          <div className="bg-white border-2 border-blue-500/40 rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-blue-800 bg-blue-100 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                                <span>📘</span> Messenger
                              </span>
                              <span className="text-xs font-mono font-bold text-slate-400">{fbPercent}%</span>
                            </div>
                            <div className="text-2xl font-black text-slate-900">{fbCount} <span className="text-xs font-bold text-slate-400">คน</span></div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div className="bg-blue-600 h-full rounded-full transition-all duration-500" style={{ width: `${fbPercent}%` }}></div>
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium">สมัครผ่านปุ่มบนหน้าแฟนเพจ หรือแชท Messenger</p>
                          </div>

                          {/* Web Direct Card */}
                          <div className="bg-white border-2 border-slate-300 rounded-2xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                                <span>🌐</span> เว็บไซต์ / สแกน
                              </span>
                              <span className="text-xs font-mono font-bold text-slate-400">{webPercent}%</span>
                            </div>
                            <div className="text-2xl font-black text-slate-900">{webCount} <span className="text-xs font-bold text-slate-400">คน</span></div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div className="bg-slate-700 h-full rounded-full transition-all duration-500" style={{ width: `${webPercent}%` }}></div>
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium">เข้าทางเว็บตรง หรือสแกนโปสเตอร์</p>
                          </div>
                        </div>

                        {/* Quick filter shortcut button */}
                        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                          <span className="font-bold text-slate-700">ต้องการดูรายชื่อผู้สมัครที่เข้ามาจากแต่ละช่องทางโดยเฉพาะ?</span>
                          <button
                            type="button"
                            onClick={() => setActiveTab("list")}
                            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <span>เปิดดูในตารางรายชื่อทั้งหมด</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* TAB: TELEGRAM BOT & PERSISTENT MENU MANAGER (REPLACES LINE RICH MENU) */}
          {(activeTab === "telegram" || activeTab === "richmenu") && (
            <div id="panel_telegram">
              <TelegramBotManager onNavigate={onNavigate} />
            </div>
          )}

          {/* TAB 7: CHAT SESSIONS & AI MANAGEMENT */}
          {activeTab === "chats" && (
            <div className="space-y-4">
              {pendingCallbacksCount > 0 && (
                <div className="bg-gradient-to-r from-amber-500 via-red-600 to-red-700 text-white p-4 rounded-2xl flex items-center justify-between shadow-lg animate-fade-in border border-amber-300/30">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                      <PhoneCall className="w-5 h-5 animate-bounce" />
                    </div>
                    <div>
                      <h6 className="font-black text-xs sm:text-sm flex items-center gap-2">
                        <span>🚨 มีผู้ใช้ฝากข้อมูลรอให้ติดต่อกลับ {pendingCallbacksCount} รายการ!</span>
                        <span className="bg-white text-red-700 text-[10px] font-black px-2 py-0.5 rounded-full">ด่วน</span>
                      </h6>
                      <p className="text-[11px] text-amber-100 mt-0.5">
                        ผู้สมัครหรือผู้สนใจได้ฝากเบอร์โทรศัพท์ผ่านระบบ AI TRCT เพื่อขอข้อมูลหรือตรวจสอบใบสมัคร
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("callbacks")}
                    className="bg-white text-red-700 hover:bg-amber-50 font-black text-xs px-4 py-2 rounded-xl shadow transition cursor-pointer shrink-0 active:scale-95 flex items-center gap-1.5"
                  >
                    <span>เปิดคิวงานติดต่อกลับ</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-3 h-[600px]" id="panel_chats">
              {/* Left Sidebar: Active Sessions */}
              <div className="md:col-span-1 border-r border-slate-100 flex flex-col h-full bg-slate-50/40">
                <div className="p-4 border-b border-slate-100 bg-white">
                  <h6 className="font-extrabold text-sm text-slate-800 flex items-center gap-1.5">
                    💬 รายการห้องแชทล่าสุด
                    <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2 py-0.5 rounded-full">
                      {chats.length}
                    </span>
                  </h6>
                  <p className="text-[10px] text-slate-400 mt-0.5">คลิกเลือกห้องเพื่อดูแลและคุยกับผู้สมัครเรียน</p>
                </div>

                <div className="flex-grow overflow-y-auto p-2 space-y-1">
                  {chats.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs font-medium space-y-2">
                      <MessageSquare className="w-8 h-8 mx-auto text-slate-300 stroke-[1.5]" />
                      <p>ยังไม่มีประวัติการพูดคุยในระบบ</p>
                    </div>
                  ) : (
                    chats.map((chat) => {
                      const isSelected = selectedChatId === chat.id;
                      const lastMsg = chat.messages?.[chat.messages.length - 1];
                      return (
                        <div
                          key={chat.id}
                          className={`p-3 rounded-xl transition-all cursor-pointer border ${
                            isSelected
                              ? "bg-red-50 border-red-200/60 shadow-sm"
                              : "bg-white hover:bg-slate-50 border-slate-100"
                          }`}
                          onClick={() => setSelectedChatId(chat.id)}
                        >
                          <div className="flex justify-between items-start gap-1">
                            <div className="min-w-0">
                              <h6 className="font-extrabold text-xs text-slate-800 truncate">
                                {chat.userName || "ผู้ใช้ทั่วไป"}
                              </h6>
                              <p className="text-[9px] text-slate-400 font-mono truncate">{chat.id}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[8px] font-black px-1.5 py-0.5 rounded-full ${
                                  chat.autoReply !== false
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                                    : "bg-amber-50 text-amber-700 border border-amber-100"
                                }`}
                                title={chat.autoReply !== false ? "โหมดตอบกลับอัตโนมัติ (AI)" : "โหมดตอบกลับด้วยตนเอง (Live)"}
                              >
                                {chat.autoReply !== false ? "AI" : "แอดมิน"}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteChat(chat.id);
                                }}
                                className="p-1 rounded text-slate-300 hover:text-red-600 hover:bg-red-50 transition"
                                title="ลบห้องแชท"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {lastMsg && (
                            <p className="text-xs text-slate-500 truncate mt-1.5 font-medium">
                              <span className="font-bold text-slate-600">
                                {lastMsg.sender === "user" ? "ลูกค้า: " : lastMsg.sender === "admin" ? "แอดมิน: " : "AI: "}
                              </span>
                              {lastMsg.text}
                            </p>
                          )}

                          <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                            <span>{new Date(chat.updatedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleAutoReply(chat.id);
                              }}
                              className="text-slate-500 hover:text-red-700 font-bold transition flex items-center gap-1 cursor-pointer"
                            >
                              <span>{chat.autoReply !== false ? "🤖 เปิด AI" : "👤 แอดมินตอบ"}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Panel: Chat Workspace */}
              <div className="md:col-span-2 flex flex-col h-full bg-white">
                {selectedChatId && selectedChat ? (
                  <div className="flex flex-col h-full">
                    {/* Active Chat Header */}
                    <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/30">
                      <div>
                        <h6 className="font-extrabold text-sm text-slate-800">
                          {selectedChat.userName || "ผู้ใช้ทั่วไป"}
                        </h6>
                        <p className="text-[10px] text-slate-400 font-mono">รหัสแชท: {selectedChat.id}</p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                          <Bot className="w-4 h-4 text-slate-500" />
                          <span className="text-xs font-bold text-slate-600">บอท AI ช่วยตอบอัตโนมัติ:</span>
                          <button
                            onClick={() => handleToggleAutoReply(selectedChat.id)}
                            className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer transition ${
                              selectedChat.autoReply !== false
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {selectedChat.autoReply !== false ? "เปิดอยู่" : "ปิดอยู่"}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Messages Body */}
                    <div className="flex-grow overflow-y-auto p-4 space-y-3 bg-slate-50/25">
                      {selectedChat.messages?.map((m: any) => {
                        const isUser = m.sender === "user";
                        const isAdmin = m.sender === "admin";
                        const isBot = m.sender === "bot";
                        return (
                          <div
                            key={m.id}
                            className={`flex gap-2.5 max-w-[85%] ${
                              isUser ? "mr-auto" : "ml-auto flex-row-reverse"
                            }`}
                          >
                            <div
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 text-xs font-black shadow-sm ${
                                isUser
                                  ? "bg-slate-200 text-slate-700"
                                  : isAdmin
                                  ? "bg-red-600 text-white"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                              title={m.sender}
                            >
                              {isUser ? "U" : isAdmin ? "AD" : "AI"}
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-[9px] text-slate-400 block px-1 font-bold">
                                {isUser ? "ผู้สมัคร" : isAdmin ? "แอดมินคุณ" : "ผู้ช่วยอัจฉริยะ (AI)"} •{" "}
                                {new Date(m.createdAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.
                              </span>
                              <div
                                className={`text-xs sm:text-sm p-3 rounded-2xl shadow-sm leading-relaxed font-semibold ${
                                  isUser
                                    ? "bg-white text-slate-800 rounded-tl-none border border-slate-100"
                                    : isAdmin
                                    ? "bg-red-600 text-white rounded-tr-none"
                                    : "bg-emerald-50 text-emerald-800 border border-emerald-100/60 rounded-tr-none"
                                }`}
                              >
                                {m.text}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Admin Reply Input */}
                    <form onSubmit={handleAdminReply} className="p-3.5 border-t border-slate-100 flex items-center gap-2 bg-white">
                      <input
                        type="text"
                        value={adminReplyInput}
                        onChange={(e) => setAdminReplyInput(e.target.value)}
                        placeholder={
                          selectedChat.autoReply !== false
                            ? "พิมพ์เพื่อตอบสดด้วยตัวเอง... (แนะแนวระบบ AI ยังเปิดทำงานอยู่)"
                            : "พิมพ์ข้อความแอดมินช่วยเหลือสด..."
                        }
                        className="flex-grow rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs sm:text-sm focus:border-red-500 focus:bg-white focus:outline-none transition font-semibold"
                      />
                      <button
                        type="submit"
                        disabled={replying || !adminReplyInput.trim()}
                        className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition shrink-0 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>ส่งข้อความ</span>
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full text-center p-8 text-slate-400 space-y-3">
                    <div className="w-16 h-16 bg-slate-50 text-slate-300 rounded-3xl flex items-center justify-center border border-slate-100 shadow-inner">
                      <Bot className="w-8 h-8" />
                    </div>
                    <div>
                      <h6 className="font-extrabold text-slate-700 text-sm">ยังไม่ได้เลือกห้องสนทนา</h6>
                      <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
                        โปรดคลิกเลือกห้องสนทนาของนักเรียนที่แถบซ้ายมือ เพื่อพูดคุย ให้คำแนะนำ หรือควบคุมดูแลระบบ AI
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </div>
          )}

          {/* TAB: CALLBACKS & LEADS QUEUE */}
          {activeTab === "callbacks" && (
            <div id="panel_callbacks">
              <CallbackQueue
                currentUser={currentUser}
                onOpenChatSession={(sid) => {
                  setActiveTab("chats");
                  setSelectedChatId(sid);
                }}
              />
            </div>
          )}

          {/* TAB: SMTP & NOTIFICATION CONFIGURATION */}
          {activeTab === "smtp" && (
            <div className="space-y-6" id="panel_smtp">
              <div className="bg-white border border-slate-100 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
                  <div className="space-y-1">
                    <h5 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                      ✉️ ระบบแจ้งเตือนและส่งสำเนาใบสมัครอัตโนมัติ (ผู้สมัคร & อีเมลวิทยาลัยฯ)
                    </h5>
                    <p className="text-xs text-slate-500">
                      ตั้งค่าอีเมลของวิทยาลัยฯ เพื่อรับสำเนาใบสมัครใหม่ทุกใบอัตโนมัติ พร้อมส่งสำเนาใบสมัครฉบับเต็มและ QR Code กลับไปยังผู้สมัครเรียน
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTestSmtpEmail}
                    disabled={smtpTesting}
                    className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-sm disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{smtpTesting ? "กำลังส่งทดสอบ..." : "ทดสอบส่งแจ้งเตือน & สำเนาใบสมัครทันที"}</span>
                  </button>
                </div>

                {smtpLoading ? (
                  <div className="py-12 text-center text-slate-500 font-semibold space-y-2 flex flex-col items-center">
                    <RefreshCw className="w-8 h-8 animate-spin text-red-600" />
                    <p className="text-xs">กำลังโหลดข้อมูลการตั้งค่าระบบแจ้งเตือน...</p>
                  </div>
                ) : (
                  <form onSubmit={handleSaveSmtpConfig} className="space-y-6 max-w-3xl">
                    {smtpError && (
                      <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-xs sm:text-sm text-red-700 font-bold flex items-center gap-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{smtpError}</span>
                      </div>
                    )}

                    {smtpSuccessMessage && (
                      <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl text-xs sm:text-sm text-emerald-800 font-bold flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{smtpSuccessMessage}</span>
                      </div>
                    )}

                    {/* College Notification Email Box */}
                    <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-4">
                      <div className="space-y-1">
                        <label className="block text-xs sm:text-sm font-black text-blue-950">
                          🏛️ อีเมลของวิทยาลัยฯ สำหรับรับแจ้งเตือนและสำเนาใบสมัครทุกใบ (ระบุได้หลายอีเมล คั่นด้วยลูกน้ำ ,)
                        </label>
                        <input
                          type="text"
                          value={smtpConfig.collegeEmail}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, collegeEmail: e.target.value })}
                          placeholder="เช่น saraban@trct.ac.th, admission@trct.ac.th"
                          required
                          className="w-full text-xs sm:text-sm font-bold text-slate-900 bg-white border border-blue-300 rounded-xl p-3 focus:border-blue-600 focus:outline-none transition"
                        />
                        <p className="text-[11px] text-slate-600">
                          เมื่อมีนักเรียนกดส่งใบสมัครใหม่ ระบบจะส่ง <strong>แจ้งเตือนผู้สมัครใหม่พร้อมสำเนาใบสมัครฉบับเต็ม</strong> เข้าสู่อีเมลนี้โดยอัตโนมัติทุกครั้ง (แม้ผู้สมัครจะไม่ได้กรอกอีเมลส่วนตัวมาด้วยก็ตาม)
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <label className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-blue-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={smtpConfig.notifyCollegeOnRegister}
                            onChange={(e) => setSmtpConfig({ ...smtpConfig, notifyCollegeOnRegister: e.target.checked })}
                            className="mt-0.5 w-4 h-4 text-blue-600 rounded"
                          />
                          <span className="text-xs font-bold text-slate-800 leading-snug">
                            ส่งแจ้งเตือนและสำเนาใบสมัครเข้าอีเมลของวิทยาลัยฯ อัตโนมัติเมื่อมีผู้สมัครใหม่
                          </span>
                        </label>

                        <label className="flex items-start gap-2.5 bg-white p-3 rounded-xl border border-blue-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={smtpConfig.notifyApplicantOnRegister}
                            onChange={(e) => setSmtpConfig({ ...smtpConfig, notifyApplicantOnRegister: e.target.checked })}
                            className="mt-0.5 w-4 h-4 text-blue-600 rounded"
                          />
                          <span className="text-xs font-bold text-slate-800 leading-snug">
                            ส่งสำเนาใบสมัครฉบับสมบูรณ์และ QR Code กลับไปให้ผู้สมัครเรียนทางอีเมลอัตโนมัติ
                          </span>
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-black text-slate-700">SMTP Host / เซิร์ฟเวอร์ผู้ให้บริการอีเมล</label>
                        <input
                          type="text"
                          value={smtpConfig.host}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, host: e.target.value })}
                          placeholder="เช่น smtp.gmail.com หรือ mail.trct.ac.th"
                          required
                          className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-red-500 focus:outline-none transition"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-black text-slate-700">SMTP Port / พอร์ตเชื่อมต่อ</label>
                        <input
                          type="text"
                          value={smtpConfig.port}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, port: e.target.value })}
                          placeholder="เช่น 587 (TLS) หรือ 465 (SSL)"
                          required
                          className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-red-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-black text-slate-700">SMTP Username / อีเมลบัญชีที่ใช้ส่งออก</label>
                        <input
                          type="email"
                          value={smtpConfig.user}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, user: e.target.value })}
                          placeholder="เช่น user@gmail.com หรือ noreply@trct.ac.th"
                          required
                          className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-red-500 focus:outline-none transition"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-black text-slate-700">SMTP Password / รหัสผ่าน (App Password 16 หลักสำหรับ Gmail)</label>
                        <input
                          type="password"
                          value={smtpConfig.pass}
                          onChange={(e) => setSmtpConfig({ ...smtpConfig, pass: e.target.value })}
                          placeholder="กรอกรหัสผ่านอีเมล หรือ Google App Password"
                          required
                          className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-red-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-black text-slate-700">SMTP From / ชื่อผู้ส่งที่แสดงในกล่องจดหมาย</label>
                      <input
                        type="text"
                        value={smtpConfig.from}
                        onChange={(e) => setSmtpConfig({ ...smtpConfig, from: e.target.value })}
                        placeholder='เช่น "ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>'
                        required
                        className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:bg-white focus:border-red-500 focus:outline-none transition"
                      />
                    </div>

                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 text-slate-500 text-xs leading-relaxed space-y-1.5">
                      <p className="font-extrabold text-slate-700 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        คำแนะนำการเชื่อมต่ออีเมลจริงของวิทยาลัยฯ หรือ Gmail:
                      </p>
                      <ul className="list-disc pl-5 space-y-1">
                        <li><strong>Gmail / Google Workspace:</strong> ตั้งค่า Host เป็น <code>smtp.gmail.com</code> พอร์ต <code>587</code> และสร้าง <strong>App Password (รหัสผ่านแอป 16 หลัก)</strong> จากบัญชี Google มาใส่ในช่อง Password</li>
                        <li><strong>ระบบสำรองอัตโนมัติ (Zero-Fail Relay):</strong> หากยังไม่ได้ใส่ App Password จริง ระบบจะสร้างสำเนาใบสมัครผ่านเซิร์ฟเวอร์อีเมลสำรองพร้อมลิงก์เปิดดูตัวอย่างสำเนาใบสมัครด้านล่างให้อัตโนมัติทุกใบ</li>
                      </ul>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={smtpSaving}
                        className="bg-red-600 hover:bg-red-700 text-white font-black text-xs sm:text-sm px-6 py-3 rounded-xl flex items-center gap-2 transition shadow-lg cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                      >
                        {smtpSaving ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>กำลังบันทึกตั้งค่า...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>บันทึกการตั้งค่าแจ้งเตือน & อีเมล</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Notification & Sent Application Copies Log Table */}
              <div className="bg-white border border-slate-100 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h6 className="font-black text-slate-900 text-sm sm:text-base">
                      📋 ประวัติการแจ้งเตือนและส่งสำเนาใบสมัครล่าสุด ({notificationLogs.length} รายการ)
                    </h6>
                    <p className="text-xs text-slate-500">
                      บันทึกการจัดส่งสำเนาใบสมัครไปยังผู้สมัครเรียนและอีเมลฝ่ายรับสมัครของวิทยาลัยฯ
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchNotificationLogs}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition cursor-pointer"
                  >
                    🔄 รีเฟรชประวัติ
                  </button>
                </div>

                {notificationLogs.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 font-semibold">
                    ยังไม่มีประวัติการส่งอีเมลแจ้งเตือน สามารถกดปุ่ม "ทดสอบส่งแจ้งเตือน & สำเนาใบสมัครทันที" ด้านบนเพื่อทดสอบระบบได้ทันที
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 font-extrabold border-b">
                          <th className="p-3">วัน-เวลา</th>
                          <th className="p-3">เลขใบสมัคร / ผู้สมัคร</th>
                          <th className="p-3">สำเนาถึงผู้สมัคร</th>
                          <th className="p-3">แจ้งเตือน & สำเนาเข้าอีเมลวิทยาลัยฯ</th>
                          <th className="p-3 text-right">ดูสำเนาอีเมล</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {notificationLogs.slice(0, 30).map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/50">
                            <td className="p-3 text-slate-500 whitespace-nowrap">
                              {new Date(log.createdAt).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })}
                            </td>
                            <td className="p-3">
                              <div className="font-mono font-bold text-slate-800">{log.appId}</div>
                              <div className="font-semibold text-slate-600">{log.applicantName} ({log.level} {log.department})</div>
                            </td>
                            <td className="p-3">
                              {log.sentToApplicant ? (
                                <span className="text-emerald-700 font-bold">✓ ส่งแล้ว ({log.applicantEmail})</span>
                              ) : (
                                <span className="text-slate-400">ไม่ได้ระบุอีเมลผู้สมัคร</span>
                              )}
                            </td>
                            <td className="p-3">
                              {log.sentToCollege ? (
                                <span className="text-emerald-700 font-bold">✓ ส่งเข้า {log.collegeEmail}</span>
                              ) : (
                                <span className="text-amber-600 font-bold">-</span>
                              )}
                            </td>
                            <td className="p-3 text-right space-x-2 whitespace-nowrap">
                              {log.collegePreviewUrl && (
                                <a
                                  href={log.collegePreviewUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-extrabold text-[11px] inline-block"
                                >
                                  🏛️ ดูสำเนาฝั่งวิทยาลัยฯ
                                </a>
                              )}
                              {log.applicantPreviewUrl && (
                                <a
                                  href={log.applicantPreviewUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-extrabold text-[11px] inline-block"
                                >
                                  👤 ดูสำเนาฝั่งผู้สมัคร
                                </a>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: REPORTS & PDF GENERATOR */}
          {activeTab === "reports" && (
            <div className="bg-white border border-slate-100 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6" id="panel_reports">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
                <div className="space-y-1">
                  <h5 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                    🖨️ ระบบออกรายงานสารสนเทศและไฟล์ PDF (PDF Reports Generator)
                  </h5>
                  <p className="text-xs text-slate-400 font-medium">
                    ออกรายงานเชิงสรุปแยกตามสถานศึกษาเดิม รายสาขาวิชา และดาวน์โหลดแฟ้มเอกสาร PDF ใบสมัครรายบุคคลพร้อมหลักฐานหนังสือรับรองความประพฤติ
                  </p>
                </div>

                <button
                  onClick={() => window.print()}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-red-600/10 flex items-center gap-2 transition self-start cursor-pointer shrink-0"
                >
                  <Printer className="w-4 h-4" />
                  <span>พิมพ์รายงานสรุป (PDF)</span>
                </button>
              </div>

              {/* Sub tabs selector */}
              <div className="flex border-b border-slate-100 pb-px gap-2">
                {[
                  { id: "school", label: "🏫 แยกตามสถานศึกษาเดิม", count: Object.keys(registrationsBySchool).length },
                  { id: "department", label: "🎓 แยกตามสาขาวิชาหลัก", count: Object.keys(registrationsByDept).length },
                  { id: "individual", label: "👤 พิมพ์ใบสมัครรายบุคคล (PDF)", count: registrations.length }
                ].map((st) => (
                  <button
                    key={st.id}
                    onClick={() => {
                      setReportSubTab(st.id as any);
                      setReportSearchQuery("");
                    }}
                    className={`px-4 py-2 text-xs sm:text-sm font-bold border-b-2 transition ${
                      reportSubTab === st.id
                        ? "border-red-600 text-red-700 font-extrabold"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {st.label} ({st.count})
                  </button>
                ))}
              </div>

              {/* Report Query/Search filter */}
              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={reportSearchQuery}
                    onChange={(e) => setReportSearchQuery(e.target.value)}
                    placeholder={
                      reportSubTab === "school"
                        ? "ค้นหาชื่อสถานศึกษาเดิม..."
                        : reportSubTab === "department"
                        ? "ค้นหาชื่อสาขาวิชา..."
                        : "ค้นหาด้วยเลขที่สมัคร, ชื่อ-นามสกุล หรือ เลขบัตรประชาชน..."
                    }
                    className="w-full text-xs sm:text-sm font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 focus:bg-white focus:border-red-500 focus:outline-none transition"
                  />
                </div>
                {reportSearchQuery && (
                  <button
                    onClick={() => setReportSearchQuery("")}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    ล้างการค้นหา
                  </button>
                )}
              </div>

              {/* TAB DATA CONTAINER */}
              <div className="space-y-6">
                {/* 1. BY SCHOOL */}
                {reportSubTab === "school" && (
                  <div className="space-y-6">
                    {(Object.entries(registrationsBySchool) as [string, Registration[]][])
                      .filter(([school]) => school.toLowerCase().includes(reportSearchQuery.toLowerCase()))
                      .map(([school, regs]) => (
                        <div key={school} className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm bg-white">
                          <div className="bg-slate-50/50 px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                            <div>
                              <h6 className="font-extrabold text-sm sm:text-base text-slate-900">🏫 {school}</h6>
                              <p className="text-[10px] text-slate-400 font-bold">ข้อมูลสรุปจำนวนผู้สมัครจากสถาบันการศึกษาเดิมนี้</p>
                            </div>
                            <span className="px-3 py-1 bg-red-50 text-red-700 rounded-full font-black text-xs">
                              รวม {regs.length} คน
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                                  <th className="p-3 w-12 text-center">ลำดับ</th>
                                  <th className="p-3 w-32">เลขที่ใบสมัคร</th>
                                  <th className="p-3">ชื่อ - นามสกุล</th>
                                  <th className="p-3">ระดับชั้น / สาขาวิชา</th>
                                  <th className="p-3 w-20 text-center">เกรดเฉลี่ย</th>
                                  <th className="p-3 w-24 text-center">สถานะ</th>
                                  <th className="p-3 w-20 text-center">การจัดการ</th>
                                </tr>
                              </thead>
                              <tbody>
                                {regs.map((r, idx) => (
                                  <tr key={r.appId} className="border-b border-slate-50 hover:bg-slate-50/30 transition animate-fade-in">
                                    <td className="p-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                                    <td className="p-3 font-mono font-bold text-slate-800">{r.appId}</td>
                                    <td className="p-3 font-semibold text-slate-950">{r.title}{r.firstName} {r.lastName}</td>
                                    <td className="p-3 font-medium text-slate-600">
                                      <span className="text-slate-400 text-[10px] font-black mr-1">{r.level}</span>
                                      {r.department}
                                    </td>
                                    <td className="p-3 text-center font-black text-red-700">{r.gpa}</td>
                                    <td className="p-3 text-center">
                                      <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                                        r.status === "ผ่านการตรวจสอบ" ? "bg-emerald-50 text-emerald-700" :
                                        r.status === "รอตรวจสอบ" ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"
                                      }`}>
                                        {r.status}
                                      </span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <button
                                        onClick={() => onNavigate("print", { appId: r.appId })}
                                        className="p-1 bg-red-50 hover:bg-red-100 border border-red-100 rounded-lg text-red-700 font-bold text-[10px] cursor-pointer"
                                        title="พิมพ์ใบสมัครเดี่ยว"
                                      >
                                        พิมพ์ (PDF)
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {/* 2. BY DEPARTMENT */}
                {reportSubTab === "department" && (
                  <div className="space-y-6">
                    {(Object.entries(registrationsByDept) as [string, Registration[]][])
                      .filter(([dept]) => dept.toLowerCase().includes(reportSearchQuery.toLowerCase()))
                      .map(([dept, regs]) => (
                        <div key={dept} className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm bg-white">
                          <div className="bg-slate-50/50 px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                            <div>
                              <h6 className="font-extrabold text-sm sm:text-base text-slate-900">🎓 {dept}</h6>
                              <p className="text-[10px] text-slate-400 font-bold">ข้อมูลผู้สมัครในสาขาวิชาและระดับการศึกษานี้</p>
                            </div>
                            <span className="px-3 py-1 bg-red-50 text-red-700 rounded-full font-black text-xs">
                              รวม {regs.length} คน
                            </span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                                  <th className="p-3 w-12 text-center">ลำดับ</th>
                                  <th className="p-3 w-32">เลขที่ใบสมัคร</th>
                                  <th className="p-3">ชื่อ - นามสกุล</th>
                                  <th className="p-3">สถานศึกษาเดิมที่สำเร็จ</th>
                                  <th className="p-3 w-20 text-center">เกรดเฉลี่ย</th>
                                  <th className="p-3 w-28 text-center">เบอร์ติดต่อ</th>
                                  <th className="p-3 w-20 text-center">การจัดการ</th>
                                </tr>
                              </thead>
                              <tbody>
                                {regs.map((r, idx) => (
                                  <tr key={r.appId} className="border-b border-slate-50 hover:bg-slate-50/30 transition animate-fade-in">
                                    <td className="p-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                                    <td className="p-3 font-mono font-bold text-slate-800">{r.appId}</td>
                                    <td className="p-3 font-semibold text-slate-950">{r.title}{r.firstName} {r.lastName}</td>
                                    <td className="p-3 font-medium text-slate-600">{r.prevSchool}</td>
                                    <td className="p-3 text-center font-black text-red-700">{r.gpa}</td>
                                    <td className="p-3 text-center font-mono font-semibold text-slate-500">{r.phone}</td>
                                    <td className="p-3 text-center">
                                      <button
                                        onClick={() => onNavigate("print", { appId: r.appId })}
                                        className="p-1 bg-red-50 hover:bg-red-100 border border-red-100 rounded-lg text-red-700 font-bold text-[10px] cursor-pointer"
                                      >
                                        พิมพ์ (PDF)
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {/* 3. INDIVIDUAL (PDF PRINT SEARCH ENGINE) */}
                {reportSubTab === "individual" && (
                  <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm bg-white">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                            <th className="p-3.5 w-12 text-center">ลำดับ</th>
                            <th className="p-3.5 w-32">เลขที่ใบสมัคร</th>
                            <th className="p-3.5">ชื่อ - นามสกุล</th>
                            <th className="p-3.5">สถาบันเดิม</th>
                            <th className="p-3.5">สาขาวิชาที่เลือกสมัคร</th>
                            <th className="p-3.5 w-24 text-center">ระดับชั้น</th>
                            <th className="p-3.5 w-24 text-center">เกรดเฉลี่ย</th>
                            <th className="p-3.5 w-28 text-center">สั่งพิมพ์ใบสมัคร</th>
                          </tr>
                        </thead>
                        <tbody>
                          {registrations
                            .filter((r) => {
                              const searchVal = reportSearchQuery.toLowerCase();
                              return (
                                r.appId.toLowerCase().includes(searchVal) ||
                                `${r.firstName} ${r.lastName}`.toLowerCase().includes(searchVal) ||
                                r.idCard.toLowerCase().includes(searchVal) ||
                                (r.prevSchool && r.prevSchool.toLowerCase().includes(searchVal))
                              );
                            })
                            .map((r, idx) => (
                              <tr key={r.appId} className="border-b border-slate-50 hover:bg-slate-50/30 transition animate-fade-in">
                                <td className="p-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                                <td className="p-3 font-mono font-bold text-slate-800">{r.appId}</td>
                                <td className="p-3 font-semibold text-slate-950">{r.title}{r.firstName} {r.lastName}</td>
                                <td className="p-3 font-medium text-slate-500">{r.prevSchool || "-"}</td>
                                <td className="p-3 font-bold text-slate-700">{r.department}</td>
                                <td className="p-3 text-center font-black text-slate-600">{r.level}</td>
                                <td className="p-3 text-center font-black text-red-700">{r.gpa}</td>
                                <td className="p-3 text-center">
                                  <button
                                    onClick={() => onNavigate("print", { appId: r.appId })}
                                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-[10px] rounded-lg shadow-md transition flex items-center justify-center gap-1 mx-auto cursor-pointer"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>พิมพ์ใบสมัคร (PDF)</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* DETAIL MODAL (DRAWER) FOR SINGLE REGISTRATION */}
      {selectedReg && (
        <div className="fixed inset-0 bg-slate-900/65 z-50 flex justify-end animate-fade-in" id="reg_detail_drawer">
          <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col justify-between overflow-hidden">
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-6 flex justify-between items-center border-b border-amber-500/20">
              <div className="space-y-0.5">
                <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-widest font-mono">
                  แฟ้มประวัติผู้สมัครสอบสัมภาษณ์
                </span>
                <h5 className="font-extrabold text-base tracking-tight">{selectedReg.appId}</h5>
              </div>
              <button
                onClick={() => setSelectedReg(null)}
                className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-900 transition font-black"
              >
                ✕
              </button>
            </div>

            {/* Modal Scroll Body */}
            <div className="flex-grow overflow-y-auto p-6 sm:p-8 space-y-6">
              {/* Photo Box and Header Name */}
              <div className="flex flex-col sm:flex-row items-start gap-4 pb-6 border-b border-slate-100">
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <div 
                    onClick={() => {
                      if (selectedReg.photoUrl) {
                        handleOpenDocPreview(
                          selectedReg.photoUrl,
                          "รูปถ่ายหน้าตรงผู้สมัคร",
                          `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                          selectedReg.appId,
                          "photoUrl",
                          `${selectedReg.appId}-photo`
                        );
                      }
                    }}
                    className={`w-24 h-30 bg-slate-100 border-2 border-slate-200 rounded-xl overflow-hidden flex items-center justify-center shadow-sm relative group ${selectedReg.photoUrl ? "cursor-pointer hover:border-red-500 hover:ring-2 hover:ring-red-200" : ""}`}
                    title={selectedReg.photoUrl ? "คลิกเพื่อดูรูปภาพขนาดใหญ่และดาวน์โหลด" : "ไม่มีรูปถ่าย"}
                  >
                    {selectedReg.photoUrl ? (
                      <>
                        <img src={selectedReg.photoUrl} alt="Big Avatar" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white gap-1">
                          <Eye className="w-6 h-6 drop-shadow" />
                          <span className="text-[9px] font-black tracking-wide bg-black/60 px-1.5 py-0.5 rounded">คลิกดูรูปใหญ่</span>
                        </div>
                      </>
                    ) : (
                      <div className="text-center p-1">
                        <Users className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                        <span className="text-[9px] text-slate-400 font-bold block">ไม่มีรูปถ่าย</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap gap-1 justify-center">
                    {selectedReg.photoUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenDocPreview(
                            selectedReg.photoUrl!,
                            "รูปถ่ายหน้าตรงผู้สมัคร",
                            `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                            selectedReg.appId,
                            "photoUrl",
                            `${selectedReg.appId}-photo`
                          )}
                          className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded text-[9px] font-extrabold border border-red-200 transition text-center flex items-center gap-0.5"
                          title="ดูรูปภาพขนาดใหญ่"
                        >
                          <Eye className="w-2.5 h-2.5" /> ดูรูป
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(selectedReg.photoUrl!, `${selectedReg.appId}-photo`, selectedReg.appId, "photoUrl")}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[9px] font-bold border border-slate-300 transition text-center flex items-center gap-0.5"
                          title="ดาวน์โหลดรูปถ่ายลงเครื่อง"
                        >
                          <Download className="w-2.5 h-2.5" /> โหลด
                        </button>
                      </>
                    )}
                    <label className="cursor-pointer px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[9px] font-bold border border-slate-300 transition text-center inline-block">
                      {uploadingAttachment === "photoUrl" ? "กำลังบันทึก..." : (selectedReg.photoUrl ? "✏️ เปลี่ยน" : "📸 แนบรูป")}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingAttachment === "photoUrl"}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleAdminUploadAttachment(selectedReg.appId, "photoUrl", file);
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="space-y-1.5 flex-grow">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="bg-red-50 text-red-700 font-extrabold text-[10px] px-2 py-0.5 rounded-full">
                      {selectedReg.level} {selectedReg.department}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      selectedReg.status === "มอบตัวแล้ว" ? "bg-emerald-100 text-emerald-800" :
                      selectedReg.status === "รอตรวจสอบ" ? "bg-amber-100 text-amber-800" :
                      selectedReg.status === "ไม่ผ่านการพิจารณา" ? "bg-red-100 text-red-800" :
                      "bg-blue-100 text-blue-800"
                    }`}>
                      {selectedReg.status}
                    </span>
                  </div>
                  <h4 className="font-black text-slate-900 text-lg sm:text-xl">
                    {selectedReg.title}{selectedReg.firstName} {selectedReg.lastName}
                  </h4>
                  <p className="text-xs text-slate-400 font-medium">
                    เลขบัตรประจำตัวประชาชน: <span className="font-mono">{selectedReg.idCard}</span>
                  </p>
                </div>
              </div>

              {/* Course applied details */}
              <div className="space-y-2">
                <h6 className="font-extrabold text-blue-950 text-xs sm:text-sm border-b pb-1">1. ข้อมูลการสมัครเรียน</h6>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs text-slate-600">
                  <div><span className="font-bold">รอบที่สมัคร:</span> {selectedReg.round}</div>
                  <div><span className="font-bold">ปีการศึกษา:</span> {selectedReg.academicYear}</div>
                  <div><span className="font-bold">ระดับชั้นหลักสูตร:</span> {selectedReg.level}</div>
                  <div><span className="font-bold">สาขาวิชา:</span> {selectedReg.department} (รหัส {selectedReg.deptCode})</div>
                </div>
              </div>

              {/* Personal Info */}
              <div className="space-y-2">
                <h6 className="font-extrabold text-blue-950 text-xs sm:text-sm border-b pb-1">2. ข้อมูลส่วนบุคคลอย่างละเอียด</h6>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs text-slate-600">
                  <div><span className="font-bold">เพศ:</span> {selectedReg.gender}</div>
                  <div><span className="font-bold">วันเกิด / อายุ:</span> {formatThaiBirthDateFull(selectedReg.birthDate)} ({selectedReg.age} ปี)</div>
                  <div><span className="font-bold">สัญชาติ / เชื้อชาติ / ศาสนา:</span> {selectedReg.nationality || "ไทย"} / {selectedReg.ethnicity || "ไทย"} / {selectedReg.religion || "พุทธ"}</div>
                  <div><span className="font-bold">กรุ๊ปเลือด / ส่วนสูง / น้ำหนัก:</span> {selectedReg.bloodGroup || "O"} / {selectedReg.height || "-"} ซม. / {selectedReg.weight || "-"} กก.</div>
                  <div className="col-span-2"><span className="font-bold text-red-700">🩺 โรคประจำตัว (ถ้ามี):</span> {selectedReg.congenitalDisease || "ไม่มี"}</div>
                  <div><span className="font-bold">เบอร์โทรศัพท์ติดต่อ:</span> <span className="font-bold text-red-700 underline">{selectedReg.phone}</span></div>
                  <div><span className="font-bold">LINE ID / อีเมล:</span> {selectedReg.lineId || "-"} / {selectedReg.email || "-"}</div>
                  <div className="col-span-2"><span className="font-bold">ที่อยู่ปัจจุบัน:</span> {selectedReg.addressNo} {selectedReg.moo && `หมู่ ${selectedReg.moo}`} {selectedReg.soi && `ซอย ${selectedReg.soi}`} {selectedReg.road && `ถนน ${selectedReg.road}`} ตำบล{selectedReg.subdistrict} อำเภอ{selectedReg.district} จังหวัด{selectedReg.province} {selectedReg.zipcode}</div>
                  {selectedReg.specialAbility && <div className="col-span-2"><span className="font-bold text-red-700">🌟 ความสามารถพิเศษ:</span> {selectedReg.specialAbility}</div>}
                  {selectedReg.hobby && <div className="col-span-2"><span className="font-bold text-blue-700">🎨 งานอดิเรก:</span> {selectedReg.hobby}</div>}
                </div>
              </div>

              {/* Education history & Attached Documents */}
              <div className="space-y-3">
                <h6 className="font-extrabold text-blue-950 text-xs sm:text-sm border-b pb-1">3. ประวัติการศึกษาและเอกสารหลักฐานแนบ</h6>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs text-slate-600">
                  <div className="col-span-2"><span className="font-bold">โรงเรียนเดิม:</span> {selectedReg.prevSchool} (จ.{selectedReg.prevSchoolProvince || "-"})</div>
                  <div><span className="font-bold">วุฒิที่จบ / ปีการศึกษา:</span> {selectedReg.eduLevel} / {selectedReg.gradYear || "-"}</div>
                  <div><span className="font-bold">เกรดเฉลี่ยสะสม (GPAX):</span> <span className="font-extrabold text-red-700 text-sm">{selectedReg.gpa}</span></div>
                </div>

                {/* Documents List with Quick Upload/Replace Actions */}
                <div className="space-y-2 pt-2">
                  <span className="text-xs font-bold text-slate-700 block">📁 เอกสารประกอบการสมัคร:</span>
                  
                  {/* 1. Transcript (ปพ.1) */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      ระเบียนแสดงผลการเรียน (ปพ.1):
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.transcriptDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.transcriptDocUrl!,
                              "ระเบียนแสดงผลการเรียน (ปพ.1)",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "transcriptDocUrl",
                              selectedReg.transcriptDocName || `${selectedReg.appId}-transcript`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.transcriptDocUrl!,
                              selectedReg.transcriptDocName || `${selectedReg.appId}-transcript`,
                              selectedReg.appId,
                              "transcriptDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.transcriptDocUrl!, selectedReg.appId, "transcriptDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "transcriptDocUrl" ? "กำลังบันทึก..." : (selectedReg.transcriptDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "transcriptDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "transcriptDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 2. ID Card Student */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      สำเนาบัตรประชาชนผู้สมัคร:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.idCardDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.idCardDocUrl!,
                              "สำเนาบัตรประชาชนผู้สมัคร",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "idCardDocUrl",
                              selectedReg.idCardDocName || `${selectedReg.appId}-idcard`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.idCardDocUrl!,
                              selectedReg.idCardDocName || `${selectedReg.appId}-idcard`,
                              selectedReg.appId,
                              "idCardDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.idCardDocUrl!, selectedReg.appId, "idCardDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "idCardDocUrl" ? "กำลังบันทึก..." : (selectedReg.idCardDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "idCardDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "idCardDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 3. House Reg */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      สำเนาทะเบียนบ้าน:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.houseRegDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.houseRegDocUrl!,
                              "สำเนาทะเบียนบ้าน",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "houseRegDocUrl",
                              selectedReg.houseRegDocName || `${selectedReg.appId}-housereg`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.houseRegDocUrl!,
                              selectedReg.houseRegDocName || `${selectedReg.appId}-housereg`,
                              selectedReg.appId,
                              "houseRegDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.houseRegDocUrl!, selectedReg.appId, "houseRegDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "houseRegDocUrl" ? "กำลังบันทึก..." : (selectedReg.houseRegDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "houseRegDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "houseRegDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 4. Parent ID Card */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      สำเนาบัตรประชาชนผู้ปกครอง:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.parentIdCardDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.parentIdCardDocUrl!,
                              "สำเนาบัตรประชาชนผู้ปกครอง",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "parentIdCardDocUrl",
                              selectedReg.parentIdCardDocName || `${selectedReg.appId}-parentidcard`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.parentIdCardDocUrl!,
                              selectedReg.parentIdCardDocName || `${selectedReg.appId}-parentidcard`,
                              selectedReg.appId,
                              "parentIdCardDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.parentIdCardDocUrl!, selectedReg.appId, "parentIdCardDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "parentIdCardDocUrl" ? "กำลังบันทึก..." : (selectedReg.parentIdCardDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "parentIdCardDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "parentIdCardDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 5. Good Conduct */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      หนังสือรับรองความประพฤติ/จริยธรรม:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.goodConductDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.goodConductDocUrl!,
                              "หนังสือรับรองความประพฤติ/จริยธรรม",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "goodConductDocUrl",
                              selectedReg.goodConductDocName || `${selectedReg.appId}-conduct`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.goodConductDocUrl!,
                              selectedReg.goodConductDocName || `${selectedReg.appId}-conduct`,
                              selectedReg.appId,
                              "goodConductDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.goodConductDocUrl!, selectedReg.appId, "goodConductDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "goodConductDocUrl" ? "กำลังบันทึก..." : (selectedReg.goodConductDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "goodConductDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "goodConductDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 6. Sports Doc */}
                  <div className="p-3 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition">
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-2">
                      <FileText className="w-4 h-4 text-red-600 shrink-0" />
                      หลักฐานผลงานด้านกีฬา / ความสามารถพิเศษ:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedReg.sportsDocUrl ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenDocPreview(
                              selectedReg.sportsDocUrl!,
                              "หลักฐานผลงานด้านกีฬา/ความสามารถพิเศษ",
                              `${selectedReg.title}${selectedReg.firstName} ${selectedReg.lastName}`,
                              selectedReg.appId,
                              "sportsDocUrl",
                              selectedReg.sportsDocName || `${selectedReg.appId}-sports`
                            )}
                            className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px] font-black transition cursor-pointer flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3 h-3" /> เปิดดูรูป/เอกสาร
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(
                              selectedReg.sportsDocUrl!,
                              selectedReg.sportsDocName || `${selectedReg.appId}-sports`,
                              selectedReg.appId,
                              "sportsDocUrl"
                            )}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-2xs"
                            title="ดาวน์โหลดไฟล์ลงเครื่อง"
                          >
                            <Download className="w-3 h-3 text-slate-500" /> ดาวน์โหลด
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDocInNewTab(selectedReg.sportsDocUrl!, selectedReg.appId, "sportsDocUrl")}
                            className="p-1.5 hover:bg-slate-200 text-slate-500 rounded-lg text-[10px] transition cursor-pointer"
                            title="เปิดในแท็บใหม่ (ไม่ติดพื้นขาว)"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-bold bg-slate-200/60 px-2 py-0.5 rounded">
                          ยังไม่มีไฟล์แนบ
                        </span>
                      )}
                      <label className="cursor-pointer px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-[10px] font-bold transition flex items-center gap-1">
                        {uploadingAttachment === "sportsDocUrl" ? "กำลังบันทึก..." : (selectedReg.sportsDocUrl ? "✏️ เปลี่ยน" : "+ แนบไฟล์")}
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          disabled={uploadingAttachment === "sportsDocUrl"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAdminUploadAttachment(selectedReg.appId, "sportsDocUrl", file);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Parents info */}
              <div className="space-y-2">
                <h6 className="font-extrabold text-blue-950 text-xs sm:text-sm border-b pb-1">4. ข้อมูลครอบครัวและผู้ปกครอง</h6>
                <div className="grid grid-cols-2 gap-y-1.5 text-xs text-slate-600">
                  <div><span className="font-bold">บิดา:</span> {selectedReg.fatherName || "-"} (โทร {selectedReg.fatherPhone || "-"})</div>
                  <div><span className="font-bold">มารดา:</span> {selectedReg.motherName || "-"} (โทร {selectedReg.motherPhone || "-"})</div>
                  <div><span className="font-bold">สถานภาพครอบครัว:</span> {selectedReg.familyStatus}</div>
                  <div><span className="font-bold">ผู้ปกครอง / ความสัมพันธ์:</span> {selectedReg.guardianName || `${selectedReg.title}${selectedReg.firstName}`} ({selectedReg.guardianRelation || "บิดา"})</div>
                </div>
              </div>

              {/* PDPA Consent Details */}
              <div className="space-y-2 bg-emerald-50/30 p-4 rounded-xl border border-emerald-100">
                <h6 className="font-extrabold text-emerald-950 text-xs sm:text-sm pb-1 border-b border-emerald-200 flex items-center gap-1">
                  ⚖️ 5. รายละเอียดความยินยอมตามมาตรฐาน PDPA
                </h6>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-700 mt-2">
                  <div>
                    <span className="font-bold text-slate-500">เก็บรวบรวมข้อมูลส่วนบุคคล:</span>{" "}
                    <span className="font-extrabold text-emerald-600">✓ ยินยอม (Mandatory)</span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">ถ่ายรูป/วิดีโอประชาสัมพันธ์:</span>{" "}
                    <span className={selectedReg.pdpaConsentMedia ? "font-extrabold text-emerald-600" : "font-extrabold text-red-600"}>
                      {selectedReg.pdpaConsentMedia ? "✓ ยินยอม" : "✗ ไม่ยินยอม"}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">รับข้อมูลข่าวสาร/โควตา:</span>{" "}
                    <span className={selectedReg.pdpaConsentMarketing ? "font-extrabold text-emerald-600" : "font-extrabold text-red-600"}>
                      {selectedReg.pdpaConsentMarketing ? "✓ ยินยอม" : "✗ ไม่ยินยอม"}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">รับทราบคำแนะนำขีดฆ่าเอกสาร:</span>{" "}
                    <span className={selectedReg.pdpaMaskingAcknowledged ? "font-extrabold text-emerald-600" : "font-extrabold text-slate-400"}>
                      {selectedReg.pdpaMaskingAcknowledged ? "✓ รับทราบ" : "✗ ไม่ได้ยืนยัน"}
                    </span>
                  </div>

                  {selectedReg.pdpaStudentSignatureName && (
                    <div className="col-span-1 sm:col-span-2 bg-white/80 p-2 rounded-lg border border-emerald-100/60 mt-1 flex justify-between items-center">
                      <span className="font-bold text-slate-600">✍️ ลายชื่อนักเรียนผู้สมัคร:</span>
                      <span className="font-black text-slate-900 underline decoration-slate-400 font-mono text-xs sm:text-sm">{selectedReg.pdpaStudentSignatureName}</span>
                    </div>
                  )}

                  {selectedReg.pdpaGuardianSignatureName && (
                    <div className="col-span-1 sm:col-span-2 bg-white/80 p-2 rounded-lg border border-emerald-100/60 mt-1 flex justify-between items-center">
                      <span className="font-bold text-slate-600">✍️ ลายชื่อผู้ปกครองร่วมลงนาม:</span>
                      <span className="font-black text-slate-900 underline decoration-slate-400 font-mono text-xs sm:text-sm">{selectedReg.pdpaGuardianSignatureName}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Custom fields values */}
              {selectedReg.customFields && Object.keys(selectedReg.customFields).length > 0 && (
                <div className="space-y-2 bg-slate-50 p-4 rounded-xl border">
                  <h6 className="font-extrabold text-slate-700 text-xs sm:text-sm pb-1 border-b border-slate-200">
                    6. คำตอบฟิลด์เพิ่มเติมพิเศษ
                  </h6>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 mt-2">
                    {Object.entries(selectedReg.customFields).map(([key, val]) => (
                      <div key={key}>
                        <span className="font-bold text-slate-500">{key === "cf_tshirt" ? "ไซส์เสื้อกิจกรรม" : key === "cf_food_allergy" ? "ประวัติการแพ้อาหาร" : key === "cf_pc_spec" ? "ความสนใจพิเศษ" : key}:</span>{" "}
                        <span className="font-semibold">{val === true ? "ใช่" : val === false ? "ไม่ใช่" : String(val)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin decision details */}
              {selectedReg.notes && (
                <div className="bg-red-50 border border-red-200 p-4 rounded-xl text-red-800 text-xs space-y-1">
                  <span className="font-extrabold block">📝 บันทึก/หมายเหตุ โดยผู้อนุมัติ:</span>
                  <p className="font-medium leading-relaxed">{selectedReg.notes}</p>
                </div>
              )}
            </div>

            {/* Modal Action Footer */}
            <div className="bg-slate-50 border-t border-slate-100 p-6 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onNavigate("print", { appId: selectedReg.appId })}
                  className="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  🖨️ พิมพ์ใบสมัคร
                </button>
                <button
                  onClick={() => handleResendEmail(selectedReg.appId, "confirmation")}
                  className="px-3.5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="ส่งสำเนาใบสมัครฉบับสมบูรณ์ให้ผู้สมัครและส่งเข้าอีเมลวิทยาลัยฯ"
                >
                  📨 ส่งสำเนาใบสมัคร (ผู้สมัคร + วิทยาลัยฯ)
                </button>
                <button
                  onClick={() => handleResendEmail(selectedReg.appId, "status")}
                  className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  ✉️ ส่งอีเมลแจ้งผลสถานะ
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedReg(null)}
                  className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 cursor-pointer"
                >
                  ปิดแฟ้ม
                </button>
                <button
                  onClick={() => handleOpenEditReg(selectedReg)}
                  className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  ✏️ แก้ไขข้อมูลใบสมัคร
                </button>
                <button
                  onClick={() => {
                    setNewStatus(selectedReg.status);
                    setStatusNotes(selectedReg.notes || "");
                    setShowStatusModal(true);
                  }}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" /> พิจารณา/ปรับสถานะ ✍️
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT APPLICANT DETAILS DIALOG */}
      {showEditRegModal && selectedReg && (
        <div className="fixed inset-0 bg-slate-950/75 z-60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEditReg}
            className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-100 animate-zoom-in my-auto max-h-[90vh] flex flex-col"
          >
            <div className="bg-slate-950 text-white p-5 border-b border-amber-500/20 flex items-center justify-between shrink-0">
              <div>
                <h5 className="font-black text-sm tracking-tight">✏️ แก้ไขข้อมูลใบสมัครเรียน ({selectedReg.appId})</h5>
                <p className="text-slate-400 text-[11px] mt-0.5">ปรับปรุงข้อมูลผู้สมัครและซิงค์เข้าฐานข้อมูล Cloud Firestore ทันที</p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditRegModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-800 cursor-pointer"
              >
                ✕ ปิด
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ระดับชั้นที่สมัคร</label>
                  <select
                    value={editRegForm.level || "ปวช."}
                    onChange={(e) => setEditRegForm({ ...editRegForm, level: e.target.value as any })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold bg-slate-50"
                  >
                    <option value="ปวช.">ปวช.</option>
                    <option value="ปวส.">ปวส.</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">สาขาวิชา</label>
                  <select
                    value={editRegForm.department || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, department: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold bg-slate-50"
                  >
                    {departments
                      .filter((d) => d.level === (editRegForm.level || "ปวช."))
                      .map((d) => (
                        <option key={`${d.level}-${d.code}`} value={d.name}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">คำนำหน้า</label>
                  <select
                    value={editRegForm.title || "นาย"}
                    onChange={(e) => setEditRegForm({ ...editRegForm, title: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold"
                  >
                    <option value="นาย">นาย</option>
                    <option value="นางสาว">นางสาว</option>
                    <option value="เด็กชาย">เด็กชาย</option>
                    <option value="เด็กหญิง">เด็กหญิง</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ชื่อจริง</label>
                  <input
                    type="text"
                    value={editRegForm.firstName || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, firstName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">นามสกุล</label>
                  <input
                    type="text"
                    value={editRegForm.lastName || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, lastName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">เลขบัตรประชาชน (13 หลัก)</label>
                  <input
                    type="text"
                    value={editRegForm.idCard || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, idCard: e.target.value.replace(/[-\s]/g, "") })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">เบอร์โทรศัพท์</label>
                  <input
                    type="text"
                    value={editRegForm.phone || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">อีเมลผู้สมัคร</label>
                  <input
                    type="email"
                    value={editRegForm.email || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, email: e.target.value })}
                    placeholder="example@gmail.com"
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">โรงเรียนเดิม</label>
                  <input
                    type="text"
                    value={editRegForm.prevSchool || ""}
                    onChange={(e) => setEditRegForm({ ...editRegForm, prevSchool: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-medium"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">เกรดเฉลี่ยสะสม (GPAX)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="4"
                    value={editRegForm.gpa ?? 0}
                    onChange={(e) => setEditRegForm({ ...editRegForm, gpa: parseFloat(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-slate-300 p-2.5 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">รอบการรับสมัคร</label>
                <input
                  type="text"
                  value={editRegForm.round || ""}
                  onChange={(e) => setEditRegForm({ ...editRegForm, round: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 p-2.5 font-medium"
                />
              </div>
            </div>

            <div className="bg-slate-50 border-t border-slate-100 p-5 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowEditRegModal(false)}
                className="px-4 py-2 text-slate-700 font-bold text-xs bg-white rounded-lg border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingEditReg}
                className="px-5 py-2 text-slate-950 font-extrabold text-xs bg-amber-500 rounded-lg hover:bg-amber-600 shadow transition cursor-pointer flex items-center gap-1.5"
              >
                {savingEditReg ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "💾 บันทึกการแก้ไขข้อมูล"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* QUICK STATUS EDIT DIALOG */}
      {showStatusModal && selectedReg && (
        <div className="fixed inset-0 bg-slate-950/70 z-55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-100 animate-zoom-in">
            <div className="bg-slate-950 text-white p-5 border-b border-amber-500/20">
              <h5 className="font-black text-sm tracking-tight">ปรับสถานะผลการพิจารณาใบสมัคร</h5>
              <p className="text-slate-400 text-[10px] font-mono mt-0.5">ใบสมัครเลขที่: {selectedReg.appId} | ผู้สมัคร: {selectedReg.title}{selectedReg.firstName} {selectedReg.lastName}</p>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">สถานะใบสมัครอย่างเป็นทางการ</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-250 p-3 focus:outline-none focus:border-red-500 bg-slate-50 font-bold text-slate-800"
                >
                  <option value="รอตรวจสอบ">รอตรวจสอบ (Default)</option>
                  <option value="รอเอกสาร">⏳ รอเอกสาร / รอส่งเอกสารเพิ่มเติม</option>
                  <option value="ผ่านการตรวจสอบ">ผ่านการตรวจสอบคุณสมบัติเอกสาร</option>
                  <option value="ผู้มีสิทธิ์สอบสัมภาษณ์">ผู้มีสิทธิ์สอบสัมภาษณ์</option>
                  <option value="แจ้งแก้ไขเอกสาร/ขอเอกสารเพิ่ม">แจ้งแก้ไขเอกสาร / ขอเอกสารเพิ่ม</option>
                  <option value="มีสิทธิ์รายงานตัว/มอบตัว">มีสิทธิ์รายงานตัว/มอบตัว</option>
                  <option value="มอบตัวแล้ว">มอบตัวแล้ว / รายงานตัวแล้ว</option>
                  <option value="ไม่ผ่านการพิจารณา">ไม่ผ่านการพิจารณาคัดเลือก (ตกเกณฑ์)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">หมายเหตุ / บันทึกเพิ่มเติม (จะแนบไปในอีเมลแจ้งเตือน)</label>
                <textarea
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  placeholder="เช่น เอกสารผ่านครบถ้วน หรือ เอกสารรูปถ่ายไม่ชัดเจน โปรดแก้ไข..."
                  rows={3}
                  className="w-full text-xs rounded-xl border border-slate-250 p-3 focus:outline-none focus:border-red-500 font-medium"
                />
              </div>

              <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-100/80 flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id="chk_send_email"
                  checked={sendEmailCheck}
                  onChange={(e) => setSendEmailCheck(e.target.checked)}
                  className="w-4 h-4 text-red-600 rounded border-slate-300 focus:ring-red-500"
                />
                <label htmlFor="chk_send_email" className="text-xs text-slate-800 font-bold cursor-pointer leading-tight">
                  ✉️ ส่งอีเมลแจ้งเตือนผลถึงผู้สมัครอัตโนมัติ
                  <span className="block text-[10px] font-medium text-slate-500">
                    ไปยัง: {selectedReg.email || "ไม่ได้ระบุอีเมล"}
                  </span>
                </label>
              </div>
            </div>

            <div className="bg-slate-50 border-t border-slate-100 p-5 flex justify-end gap-2">
              <button
                onClick={() => setShowStatusModal(false)}
                className="px-4 py-2 text-slate-700 font-bold text-xs bg-white rounded-lg border border-slate-200 hover:bg-slate-100 transition cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleUpdateStatus}
                disabled={updatingStatus}
                className="px-5 py-2 text-white font-extrabold text-xs bg-emerald-600 rounded-lg hover:bg-emerald-700 shadow transition cursor-pointer flex items-center gap-1"
              >
                {updatingStatus ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : "บันทึกและแจ้งผลสิทธิ์ 📝"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Printable Summary Report Section (Visible only during print) */}
      <div className="hidden print:block bg-white text-black p-10 font-sans" id="printable_summary_report">
        {/* Logo and official heading */}
        <div className="flex justify-between items-center border-b-2 border-slate-900 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <img
              src={COLLEGE_LOGO_URL}
              alt="college-logo"
              className="w-12 h-12 rounded-full border border-slate-300 object-cover bg-white shrink-0"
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
              <h3 className="text-sm font-black leading-tight">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h3>
              <p className="text-[10px] font-bold text-slate-600">สังกัดองค์การบริหารส่วนจังหวัดระยอง</p>
            </div>
          </div>
          <div className="text-right">
            <h4 className="text-sm font-black">รายงานสรุปข้อมูลระบบรับสมัครเรียนออนไลน์</h4>
            <p className="text-[10px] text-slate-500">ข้อมูล ณ วันที่ {new Date().toLocaleDateString("th-TH")} เวลา {new Date().toLocaleTimeString("th-TH")}</p>
          </div>
        </div>

        {reportSubTab === "school" && (
          <div>
            <h5 className="text-center font-extrabold text-base mb-6 underline">รายงานสรุปผู้สมัครเรียน แยกตามสถานศึกษาเดิม ปีการศึกษา 2569 - 2570</h5>
            {(Object.entries(registrationsBySchool) as [string, Registration[]][]).map(([school, regs]) => (
              <div key={school} className="mb-8 print:break-inside-avoid">
                <h6 className="font-extrabold text-sm text-slate-900 mb-2 border-b border-slate-400 pb-1 flex justify-between">
                  <span>🏫 {school}</span>
                  <span className="text-xs font-bold text-slate-600">จำนวนผู้สมัคร: {regs.length} คน</span>
                </h6>
                <table className="w-full text-left text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-2 text-center w-12 font-bold">ลำดับ</th>
                      <th className="border border-slate-300 p-2 w-32 font-bold">เลขที่ใบสมัคร</th>
                      <th className="border border-slate-300 p-2 font-bold">ชื่อ - นามสกุล</th>
                      <th className="border border-slate-300 p-2 w-24 font-bold">ระดับชั้น</th>
                      <th className="border border-slate-300 p-2 font-bold">สาขาวิชาที่เลือกสมัคร</th>
                      <th className="border border-slate-300 p-2 w-24 text-center font-bold">เกรดเฉลี่ย</th>
                      <th className="border border-slate-300 p-2 w-24 text-center font-bold">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regs.map((r, idx) => (
                      <tr key={r.appId}>
                        <td className="border border-slate-300 p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 p-1.5 font-mono font-bold">{r.appId}</td>
                        <td className="border border-slate-300 p-1.5">{r.title}{r.firstName} {r.lastName}</td>
                        <td className="border border-slate-300 p-1.5 text-center">{r.level}</td>
                        <td className="border border-slate-300 p-1.5">{r.department}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-bold">{r.gpa}</td>
                        <td className="border border-slate-300 p-1.5 text-center text-[10px]">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {reportSubTab === "department" && (
          <div>
            <h5 className="text-center font-extrabold text-base mb-6 underline">รายงานสรุปผู้สมัครเรียน แยกตามหลักสูตรสาขาวิชา ปีการศึกษา 2569 - 2570</h5>
            {(Object.entries(registrationsByDept) as [string, Registration[]][]).map(([dept, regs]) => (
              <div key={dept} className="mb-8 print:break-inside-avoid">
                <h6 className="font-extrabold text-sm text-slate-900 mb-2 border-b border-slate-400 pb-1 flex justify-between">
                  <span>🎓 สาขาวิชา: {dept}</span>
                  <span className="text-xs font-bold text-slate-600">จำนวนรวม: {regs.length} คน</span>
                </h6>
                <table className="w-full text-left text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 p-2 text-center w-12 font-bold">ลำดับ</th>
                      <th className="border border-slate-300 p-2 w-32 font-bold">เลขที่ใบสมัคร</th>
                      <th className="border border-slate-300 p-2 font-bold">ชื่อ - นามสกุล</th>
                      <th className="border border-slate-300 p-2 font-bold">สถานศึกษาเดิม</th>
                      <th className="border border-slate-300 p-2 w-20 text-center font-bold">เกรดเฉลี่ย</th>
                      <th className="border border-slate-300 p-2 w-28 text-center font-bold">เบอร์โทรศัพท์</th>
                      <th className="border border-slate-300 p-2 w-24 text-center font-bold">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {regs.map((r, idx) => (
                      <tr key={r.appId}>
                        <td className="border border-slate-300 p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-300 p-1.5 font-mono font-bold">{r.appId}</td>
                        <td className="border border-slate-300 p-1.5">{r.title}{r.firstName} {r.lastName}</td>
                        <td className="border border-slate-300 p-1.5">{r.prevSchool}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-bold">{r.gpa}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{r.phone}</td>
                        <td className="border border-slate-300 p-1.5 text-center text-[10px]">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {reportSubTab === "individual" && (
          <div>
            <h5 className="text-center font-extrabold text-base mb-6 underline">รายงานรายชื่อผู้สมัครรายบุคคล ปีการศึกษา 2569 - 2570</h5>
            <table className="w-full text-left text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 p-2 text-center w-12 font-bold">ลำดับ</th>
                  <th className="border border-slate-300 p-2 w-32 font-bold">เลขที่ใบสมัคร</th>
                  <th className="border border-slate-300 p-2 font-bold">ชื่อ - นามสกุล</th>
                  <th className="border border-slate-300 p-2 font-bold">สถานศึกษาเดิม</th>
                  <th className="border border-slate-300 p-2 font-bold">สาขาวิชาหลักที่เลือก</th>
                  <th className="border border-slate-300 p-2 w-20 text-center font-bold">เกรดเฉลี่ย</th>
                  <th className="border border-slate-300 p-2 w-24 text-center font-bold">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {registrations.map((r, idx) => (
                  <tr key={r.appId}>
                    <td className="border border-slate-300 p-1.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-300 p-1.5 font-mono font-bold">{r.appId}</td>
                    <td className="border border-slate-300 p-1.5">{r.title}{r.firstName} {r.lastName}</td>
                    <td className="border border-slate-300 p-1.5">{r.prevSchool || "-"}</td>
                    <td className="border border-slate-300 p-1.5">{r.level} {r.department}</td>
                    <td className="border border-slate-300 p-1.5 text-center font-bold">{r.gpa}</td>
                    <td className="border border-slate-300 p-1.5 text-center text-[10px]">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Signatures for formal approval */}
        <div className="mt-12 grid grid-cols-2 gap-8 text-center text-xs print:break-inside-avoid">
          <div className="space-y-12">
            <p>ผู้รายงาน........................................................</p>
            <p>(....................................................................)</p>
            <p>เจ้าหน้าที่ผู้ดูแลระบบงานแนะแนว</p>
          </div>
          <div className="space-y-12">
            <p>ผู้อนุมัติ........................................................</p>
            <p>(....................................................................)</p>
            <p>ผู้อำนวยการวิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</p>
          </div>
        </div>
      </div>

      {/* Quick Add / Restore Applicant Modal (Admin) */}
      {showQuickAddModal && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-amber-600 p-5 text-slate-950 flex justify-between items-center">
              <div>
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  ➕ เพิ่ม / กู้คืนรายชื่อผู้สมัครด่วน
                </h3>
                <p className="text-xs font-semibold text-slate-900/80 mt-0.5">
                  สร้างหรือกู้คืนข้อมูลผู้สมัครเข้าสู่ฐานข้อมูล Google Cloud Firestore ทันที
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickAddModal(false)}
                className="p-1.5 rounded-full bg-black/10 hover:bg-black/20 text-slate-950 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddApplicant} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">เลขประจำตัวประชาชน (13 หลัก) *</label>
                <input
                  type="text"
                  maxLength={13}
                  value={quickAddForm.idCard}
                  onChange={(e) => setQuickAddForm({ ...quickAddForm, idCard: e.target.value.replace(/\D/g, "") })}
                  placeholder="กรอกเลขบัตรประชาชน 13 หลัก"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono font-bold focus:outline-none focus:border-amber-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">คำนำหน้า *</label>
                  <select
                    value={quickAddForm.title}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, title: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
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
                    value={quickAddForm.firstName}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, firstName: e.target.value })}
                    placeholder="ชื่อจริง"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">นามสกุล *</label>
                  <input
                    type="text"
                    value={quickAddForm.lastName}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, lastName: e.target.value })}
                    placeholder="นามสกุล"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">เบอร์โทรศัพท์ติดต่อ *</label>
                  <input
                    type="text"
                    value={quickAddForm.phone}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, phone: e.target.value })}
                    placeholder="เช่น 0812345678"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">อีเมลผู้สมัคร (ถ้ามี)</label>
                  <input
                    type="email"
                    value={quickAddForm.email}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, email: e.target.value })}
                    placeholder="student@gmail.com"
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ระดับชั้น *</label>
                  <select
                    value={quickAddForm.level}
                    onChange={(e) => {
                      const nextLevel = e.target.value;
                      const firstDept = departments.find((d) => d.level === nextLevel)?.name || "";
                      setQuickAddForm({ ...quickAddForm, level: nextLevel, department: firstDept });
                    }}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                  >
                    <option value="ปวช.">ปวช.</option>
                    <option value="ปวส.">ปวส.</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">สาขาวิชา *</label>
                  <select
                    value={quickAddForm.department}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, department: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                  >
                    {departments
                      .filter((d) => d.level === quickAddForm.level)
                      .map((d) => (
                        <option key={d.code} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">โรงเรียนเดิม</label>
                  <input
                    type="text"
                    value={quickAddForm.prevSchool}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, prevSchool: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">เกรดเฉลี่ย (GPAX)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="4"
                    value={quickAddForm.gpa}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, gpa: e.target.value })}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowQuickAddModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingQuickAdd}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-slate-400 text-white font-extrabold text-xs rounded-xl shadow-md transition cursor-pointer"
                >
                  {savingQuickAdd ? "กำลังบันทึก..." : "💾 บันทึกและซิงค์ขึ้น Cloud ทันที"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* High-Resolution Document & Photo Preview Modal (Zero White-Screen / Direct Stream) */}
      {docPreview && docPreview.isOpen && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col transition-all duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDocPreview(null);
          }}
        >
          {/* Top Bar */}
          <div className="bg-slate-900/95 border-b border-slate-800 px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3 shadow-xl shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
                {docPreview.url.startsWith("data:application/pdf") || docPreview.fileName?.endsWith(".pdf") ? (
                  <FileText className="w-5 h-5" />
                ) : (
                  <ImageIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white truncate">{docPreview.title}</h3>
                  <span className="text-[10px] font-mono font-bold bg-red-600/30 text-red-300 border border-red-500/30 px-2 py-0.5 rounded-full shrink-0">
                    {docPreview.appId}
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-medium truncate">
                  ผู้สมัคร: <span className="text-slate-200 font-semibold">{docPreview.applicantName}</span>
                  {docPreview.fileName && <span className="ml-2 text-slate-500 font-mono text-[10px]">({docPreview.fileName})</span>}
                </p>
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Zoom and Rotate controls (for images) */}
              {!docPreview.url.startsWith("data:application/pdf") && !docPreview.fileName?.endsWith(".pdf") && (
                <div className="flex items-center bg-slate-800/80 border border-slate-700 rounded-xl p-1 gap-1 mr-1">
                  <button
                    type="button"
                    onClick={() => setDocZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition cursor-pointer"
                    title="ย่อขนาด (-)"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-slate-300 px-1 min-w-[3rem] text-center">
                    {Math.round(docZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setDocZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition cursor-pointer"
                    title="ขยายขนาด (+)"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <div className="w-px h-4 bg-slate-700 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setDocRotation((r) => (r + 90) % 360)}
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition cursor-pointer"
                    title="หมุนตามเข็ม 90 องศา"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  {(docZoom !== 1 || docRotation !== 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDocZoom(1);
                        setDocRotation(0);
                      }}
                      className="px-2 py-1 text-[10px] text-amber-400 hover:bg-amber-400/10 rounded-lg transition font-bold"
                    >
                      รีเซ็ต
                    </button>
                  )}
                </div>
              )}

              {/* Action buttons */}
              <button
                type="button"
                onClick={() => handleDownloadDoc(docPreview.url, docPreview.fileName || docPreview.field, docPreview.appId, docPreview.field, docPreview.isTeacher)}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-md"
                title="ดาวน์โหลดไฟล์ความละเอียดสูงลงเครื่อง"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ดาวน์โหลด</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenDocInNewTab(docPreview.url, docPreview.appId, docPreview.field, docPreview.isTeacher)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="เปิดในแท็บใหม่ (แบบสตรีมตรง ไม่ติดหน้าขาว)"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">เปิดแท็บใหม่</span>
              </button>

              <button
                type="button"
                onClick={() => setDocPreview(null)}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition cursor-pointer ml-1"
                title="ปิดหน้าต่าง (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Viewer Body */}
          <div 
            className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center relative select-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDocPreview(null);
            }}
          >
            {(() => {
              const isPdf = docPreview.url.startsWith("data:application/pdf") || 
                            docPreview.fileName?.toLowerCase().endsWith(".pdf") ||
                            docPreview.url.toLowerCase().endsWith(".pdf");
              const streamSrc = docPreview.appId && docPreview.field
                ? `${docPreview.isTeacher ? '/api/teacher/applications' : '/api/registrations'}/${encodeURIComponent(docPreview.appId)}/documents/${encodeURIComponent(docPreview.field)}`
                : docPreview.url;

              if (isPdf) {
                return (
                  <div className="w-full max-w-5xl h-full min-h-[75vh] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-800 flex flex-col">
                    <object
                      data={streamSrc}
                      type="application/pdf"
                      className="w-full h-full flex-1"
                    >
                      <iframe
                        src={streamSrc}
                        title={docPreview.title}
                        className="w-full h-full flex-1"
                      />
                    </object>
                  </div>
                );
              }

              return (
                <div className="relative max-w-full max-h-full flex items-center justify-center p-2">
                  <img
                    src={streamSrc}
                    alt={docPreview.title}
                    style={{
                      transform: `scale(${docZoom}) rotate(${docRotation}deg)`,
                      transformOrigin: "center center",
                      transition: "transform 0.15s ease-out",
                    }}
                    className="max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl border border-slate-800/80 bg-slate-900/40"
                    draggable={false}
                  />
                </div>
              );
            })()}
          </div>

          {/* Bottom Footer Info */}
          <div className="bg-slate-900/90 border-t border-slate-800/80 px-4 py-2 text-center text-slate-400 text-xs flex items-center justify-between shrink-0">
            <span className="text-[11px] text-slate-400">
              💡 <span className="font-semibold text-slate-300">เคล็ดลับ:</span> เจ้าหน้าที่สามารถซูมเข้า/ออก หมุนภาพ 90° หรือคลิก "ดาวน์โหลด" เพื่อเก็บหลักฐานได้ทันที
            </span>
            <button
              type="button"
              onClick={() => setDocPreview(null)}
              className="text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
            >
              ปิดหน้าต่าง (กด Esc หรือคลิกพื้นหลัง)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
