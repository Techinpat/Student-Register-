import React, { useState, useRef, useEffect } from "react";
import { 
  Palette, Download, Copy, Check, ExternalLink, Smartphone, 
  Sparkles, CheckCircle2, ArrowRight, RefreshCw, Layout, Layers,
  Code, Info, ChevronRight, HelpCircle, Eye, Share2, Briefcase, GraduationCap
} from "lucide-react";
import { getPersistentAppUrl } from "../types";

export interface RichMenuSlot {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  icon: string;
  actionType: "URI" | "TEXT";
  urlOrText: string;
  trackingParam: string;
  bgColor: string;
  badgeColor?: string;
  description: string;
}

export type RichMenuTemplateId = "dual-6" | "hero-4" | "compact-3" | "student-6" | "teacher-6";

export type RichMenuThemeId = "emerald" | "navy" | "scarlet" | "modernDark";

interface RichMenuDesignerProps {
  onNavigate?: (page: string, params?: Record<string, string>) => void;
}

export default function RichMenuDesigner({ onNavigate }: RichMenuDesignerProps) {
  const baseUrl = getPersistentAppUrl();
  const [selectedTemplate, setSelectedTemplate] = useState<RichMenuTemplateId>("dual-6");
  const [selectedTheme, setSelectedTheme] = useState<RichMenuThemeId>("emerald");
  const [collegeTitle, setCollegeTitle] = useState("วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง");
  const [academicYear, setAcademicYear] = useState("ปีการศึกษา 2570");
  const [paoAffiliation, setPaoAffiliation] = useState("สังกัดองค์การบริหารส่วนจังหวัดระยอง");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [copiedAllJson, setCopiedAllJson] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewTab, setPreviewTab] = useState<"visual" | "interactive" | "guide" | "json">("visual");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Define themes
  const themes = {
    emerald: {
      name: "Emerald & Gold (เขียวมรกต & ทองหรูหรา)",
      bgGradient: ["#064e3b", "#022c22"],
      headerBg: "#047857",
      headerText: "#fef08a",
      accent: "#10b981",
      border: "#34d399",
      gold: "#fbbf24",
      cardBg: "rgba(6, 78, 59, 0.85)",
    },
    navy: {
      name: "Navy & Sun Gold (กรมท่าราชการ & ทองอร่าม)",
      bgGradient: ["#0f172a", "#020617"],
      headerBg: "#1e3a8a",
      headerText: "#fde047",
      accent: "#38bdf8",
      border: "#60a5fa",
      gold: "#f59e0b",
      cardBg: "rgba(15, 23, 42, 0.85)",
    },
    scarlet: {
      name: "TRCT Scarlet & Amber (แดงเลือดหมู & แสดทอง)",
      bgGradient: ["#450a0a", "#1c0303"],
      headerBg: "#7f1d1d",
      headerText: "#fef08a",
      accent: "#f97316",
      border: "#fb923c",
      gold: "#facc15",
      cardBg: "rgba(69, 10, 10, 0.85)",
    },
    modernDark: {
      name: "Cyber Indigo & Cyan (น้ำเงินไซเบอร์ & ฟ้าไอที)",
      bgGradient: ["#111827", "#030712"],
      headerBg: "#312e81",
      headerText: "#67e8f9",
      accent: "#06b6d4",
      border: "#38bdf8",
      gold: "#a855f7",
      cardBg: "rgba(17, 24, 39, 0.85)",
    },
  };

  // Define default slots based on template
  const getSlotsForTemplate = (template: RichMenuTemplateId): RichMenuSlot[] => {
    switch (template) {
      case "dual-6":
        // 6 Slots split for Student & Teacher
        return [
          {
            id: "slot-1",
            title: "สมัครเรียน ปวช./ปวส.",
            subtitle: "รอบทั่วไป 2570 ไม่จำกัดเกรด",
            badge: "⚡ รอบทั่วไป 2570 • ไม่จำกัดเกรด",
            icon: "🎓",
            actionType: "URI",
            urlOrText: `${baseUrl}?channel=line`,
            trackingParam: "channel=line",
            bgColor: "#b91c1c",
            badgeColor: "#fbbf24",
            description: "เปิดระบบกรอกใบสมัครเรียนออนไลน์ของนักเรียน พร้อมบันทึกช่องทาง LINE OA",
          },
          {
            id: "slot-2",
            title: "สมัครงานครู & บุคลากร",
            subtitle: "จ้างเหมาบริการตามระเบียบพัสดุฯ",
            badge: "💼 ฝ่ายบุคคล HR • รับสมัครด่วน",
            icon: "💼",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&channel=line`,
            trackingParam: "page=teacher&channel=line",
            bgColor: "#1e3a8a",
            badgeColor: "#fef08a",
            description: "เปิดระบบรับสมัครครู-อาจารย์และบุคลากร พร้อมบันทึกช่องทาง LINE OA",
          },
          {
            id: "slot-3",
            title: "สาขาวิชา & สิทธิ์ฟรี",
            subtitle: "ยานยนต์ไฟฟ้า ดิจิทัล บัญชี ฯลฯ",
            badge: "📚 10 สาขาวิชา & สิทธิ์ฟรี",
            icon: "📖",
            actionType: "URI",
            urlOrText: `${baseUrl}#departments`,
            trackingParam: "#departments",
            bgColor: "#047857",
            badgeColor: "#6ee7b7",
            description: "ดูข้อมูล 10 สาขาวิชายอดนิยม หลักสูตรทวิวุฒิ และสวัสดิการเรียนฟรี อบจ.ระยอง",
          },
          {
            id: "slot-4",
            title: "ตรวจผลสมัครเรียน",
            subtitle: "พิมพ์ใบสมัคร & บัตรสอบ",
            badge: "🔍 บริการผู้สมัครเรียนออนไลน์",
            icon: "🔍",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=print`,
            trackingParam: "page=print",
            bgColor: "#1d4ed8",
            badgeColor: "#93c5fd",
            description: "ค้นหาข้อมูลการสมัครเรียน พิมพ์เอกสารยืนยันสิทธิ์ และตรวจสถานะ",
          },
          {
            id: "slot-5",
            title: "ตรวจผลสมัครครู/HR",
            subtitle: "รายชื่อผู้มีสิทธิ์สัมภาษณ์",
            badge: "📑 ฝ่ายบริหารงานบุคคล HR",
            icon: "📑",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&tab=check`,
            trackingParam: "page=teacher&tab=check",
            bgColor: "#6d28d9",
            badgeColor: "#c4b5fd",
            description: "ตรวจสอบสถานะใบสมัครงานครู ประกาศรายชื่อผู้ผ่านการคัดเลือกและสัมภาษณ์",
          },
          {
            id: "slot-6",
            title: "ปรึกษา & ติดต่อวิทยาลัย",
            subtitle: "โทร 038-026722 / แชทสด",
            badge: "💬 สอบถาม & แนะแนวการศึกษา",
            icon: "💬",
            actionType: "URI",
            urlOrText: `${baseUrl}#contact`,
            trackingParam: "#contact",
            bgColor: "#c2410c",
            badgeColor: "#fca5a5",
            description: "ช่องทางติดต่ออาจารย์แนะแนว ฝ่ายวิชาการ ฝ่ายบุคคล และแผนที่เดินทาง",
          },
        ];

      case "hero-4":
        // 4 Slots (2 large on top, 2 large at bottom)
        return [
          {
            id: "slot-h1",
            title: "สมัครเรียน ปวช./ปวส. 2570",
            subtitle: "เปิดรับสมัครออนไลน์รอบทั่วไป เรียนฟรีตลอดหลักสูตร",
            badge: "🎓 สำหรับนักเรียน-ผู้ปกครอง",
            icon: "🎓",
            actionType: "URI",
            urlOrText: `${baseUrl}?channel=line`,
            trackingParam: "channel=line",
            bgColor: "#059669",
            badgeColor: "#fbbf24",
            description: "หน้ารับสมัครนักเรียนใหม่ ปวช. และ ปวส.",
          },
          {
            id: "slot-h2",
            title: "สมัครงานครู & บุคลากร (HR)",
            subtitle: "เปิดรับครูผู้สอน ช่างเทคนิค และเจ้าหน้าที่ทางการศึกษา",
            badge: "💼 สำหรับผู้สมัครงาน",
            icon: "💼",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&channel=line`,
            trackingParam: "page=teacher&channel=line",
            bgColor: "#d97706",
            badgeColor: "#fef08a",
            description: "หน้ารับสมัครงานครูและบุคลากรวิทยาลัย",
          },
          {
            id: "slot-h3",
            title: "ตรวจสอบสถานะ & พิมพ์ใบสมัคร",
            subtitle: "ตรวจผลการสมัครเรียน และผลการคัดเลือกบุคลากร",
            badge: "🔍 ตรวจสอบได้ทั้ง 2 ระบบ",
            icon: "📋",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=print`,
            trackingParam: "page=print",
            bgColor: "#2563eb",
            badgeColor: "#93c5fd",
            description: "ตรวจสอบผลสถานะและพิมพ์เอกสาร",
          },
          {
            id: "slot-h4",
            title: "หลักสูตร สาขาวิชา & ติดต่อสอบถาม",
            subtitle: "ข้อมูลสาขา สิทธิ์เรียนฟรี แผนที่ และปรึกษาแนะแนว",
            badge: "💬 สอบถามอาจารย์แนะแนว",
            icon: "🏛️",
            actionType: "URI",
            urlOrText: `${baseUrl}#departments`,
            trackingParam: "#departments",
            bgColor: "#7c3aed",
            badgeColor: "#c4b5fd",
            description: "ข้อมูลสถาบันและติดต่อแนะแนว",
          },
        ];

      case "compact-3":
        // 3 Slots (Single horizontal bar 2500x843 px)
        return [
          {
            id: "slot-c1",
            title: "สมัครเรียน ปวช./ปวส.",
            subtitle: "รอบทั่วไป 2570",
            badge: "🎓 นักเรียน",
            icon: "🎓",
            actionType: "URI",
            urlOrText: `${baseUrl}?channel=line`,
            trackingParam: "channel=line",
            bgColor: "#059669",
            badgeColor: "#fbbf24",
            description: "ระบบรับสมัครนักเรียนใหม่",
          },
          {
            id: "slot-c2",
            title: "สมัครงานครู/บุคลากร",
            subtitle: "ฝ่ายบุคคล HR",
            badge: "💼 สมัครงาน",
            icon: "💼",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&channel=line`,
            trackingParam: "page=teacher&channel=line",
            bgColor: "#d97706",
            badgeColor: "#fef08a",
            description: "ระบบรับสมัครงานครูและบุคลากร",
          },
          {
            id: "slot-c3",
            title: "ตรวจผล & ติดต่อ",
            subtitle: "เช็คสถานะ / พิมพ์ใบสมัคร",
            badge: "🔍 บริการ 24 ชม.",
            icon: "📋",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=print`,
            trackingParam: "page=print",
            bgColor: "#2563eb",
            badgeColor: "#93c5fd",
            description: "ตรวจผลและข้อมูลติดต่อ",
          },
        ];

      case "student-6":
        return [
          {
            id: "slot-s1",
            title: "สมัครเรียน ปวช.",
            subtitle: "จบ ม.3 ต่อ ปวช. เรียนฟรี",
            badge: "🎓 ระดับ ปวช.",
            icon: "🎓",
            actionType: "URI",
            urlOrText: `${baseUrl}?level=ปวช.&channel=line`,
            trackingParam: "level=ปวช.&channel=line",
            bgColor: "#059669",
            badgeColor: "#fbbf24",
            description: "สมัครเรียนระดับ ปวช.",
          },
          {
            id: "slot-s2",
            title: "สมัครเรียน ปวส.",
            subtitle: "จบ ม.6 / ปวช. ต่อ ปวส.",
            badge: "🎓 ระดับ ปวส.",
            icon: "🎓",
            actionType: "URI",
            urlOrText: `${baseUrl}?level=ปวส.&channel=line`,
            trackingParam: "level=ปวส.&channel=line",
            bgColor: "#0d9488",
            badgeColor: "#5eead4",
            description: "สมัครเรียนระดับ ปวส.",
          },
          {
            id: "slot-s3",
            title: "ตรวจสอบสถานะ & พิมพ์",
            subtitle: "ตรวจผลและพิมพ์ใบสมัคร",
            badge: "🔍 ตรวจผลทันที",
            icon: "📋",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=print`,
            trackingParam: "page=print",
            bgColor: "#2563eb",
            badgeColor: "#93c5fd",
            description: "ตรวจผลการสมัครเรียน",
          },
          {
            id: "slot-s4",
            title: "สาขาวิชาที่เปิดรับ",
            subtitle: "ยานยนต์ไฟฟ้า ดิจิทัล บัญชี ฯลฯ",
            badge: "📚 10 สาขายอดนิยม",
            icon: "📚",
            actionType: "URI",
            urlOrText: `${baseUrl}#departments`,
            trackingParam: "#departments",
            bgColor: "#7c3aed",
            badgeColor: "#c4b5fd",
            description: "แผนกวิชาและสาขา",
          },
          {
            id: "slot-s5",
            title: "สิทธิ์เรียนฟรี อบจ.",
            subtitle: "แจกชุด หนังสือ อุปกรณ์ฟรี",
            badge: "🌟 ทุน อบจ.ระยอง",
            icon: "✨",
            actionType: "URI",
            urlOrText: `${baseUrl}#benefits`,
            trackingParam: "#benefits",
            bgColor: "#d97706",
            badgeColor: "#fef08a",
            description: "สิทธิประโยชน์และทุนเรียนฟรี",
          },
          {
            id: "slot-s6",
            title: "ปรึกษาอาจารย์แนะแนว",
            subtitle: "โทร. 038-026722",
            badge: "💬 แชท / สอบถาม",
            icon: "💬",
            actionType: "URI",
            urlOrText: `${baseUrl}#contact`,
            trackingParam: "#contact",
            bgColor: "#dc2626",
            badgeColor: "#fca5a5",
            description: "ติดต่อฝ่ายแนะแนว",
          },
        ];

      case "teacher-6":
        return [
          {
            id: "slot-t1",
            title: "สมัครงานครูผู้สอน",
            subtitle: "ช่างยนต์ ไฟฟ้า บัญชี คอมฯ",
            badge: "💼 ตำแหน่งครูผู้สอน",
            icon: "💼",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&category=ครูผู้สอน&channel=line`,
            trackingParam: "page=teacher&category=ครูผู้สอน&channel=line",
            bgColor: "#d97706",
            badgeColor: "#fef08a",
            description: "สมัครตำแหน่งครูผู้สอน",
          },
          {
            id: "slot-t2",
            title: "สมัครงานบุคลากร/เจ้าหน้าที่",
            subtitle: "การเงิน พัสดุ สารสนเทศ ธุรการ",
            badge: "💼 บุคลากรสนับสนุน",
            icon: "📁",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&category=เจ้าหน้าที่&channel=line`,
            trackingParam: "page=teacher&category=เจ้าหน้าที่&channel=line",
            bgColor: "#b45309",
            badgeColor: "#fde68a",
            description: "สมัครตำแหน่งบุคลากรและเจ้าหน้าที่",
          },
          {
            id: "slot-t3",
            title: "ตรวจผลและคัดเลือก HR",
            subtitle: "รายชื่อผู้มีสิทธิ์สัมภาษณ์",
            badge: "📑 ตรวจสอบผล",
            icon: "📑",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher&tab=check`,
            trackingParam: "page=teacher&tab=check",
            bgColor: "#2563eb",
            badgeColor: "#93c5fd",
            description: "ตรวจสอบผลการสมัครงาน",
          },
          {
            id: "slot-t4",
            title: "ตำแหน่งที่เปิดรับทั้งหมด",
            subtitle: "คุณสมบัติ วุฒิการศึกษา ค่าตอบแทน",
            badge: "📋 ดูประกาศว่าง",
            icon: "📋",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher#positions`,
            trackingParam: "page=teacher#positions",
            bgColor: "#7c3aed",
            badgeColor: "#c4b5fd",
            description: "ดูตำแหน่งงานว่างและคุณสมบัติ",
          },
          {
            id: "slot-t5",
            title: "สวัสดิการ & ผลประโยชน์",
            subtitle: "ประกันสังคม กองทุน ประกันสุขภาพ",
            badge: "🌟 สวัสดิการมั่นคง",
            icon: "🏆",
            actionType: "URI",
            urlOrText: `${baseUrl}?page=teacher#benefits`,
            trackingParam: "page=teacher#benefits",
            bgColor: "#059669",
            badgeColor: "#6ee7b7",
            description: "สวัสดิการบุคลากร อบจ.ระยอง",
          },
          {
            id: "slot-t6",
            title: "ติดต่อฝ่ายบริหารงานบุคคล",
            subtitle: "โทร. 038-026722 ต่อ 104",
            badge: "📞 ฝ่ายบุคคล HR",
            icon: "📞",
            actionType: "URI",
            urlOrText: `${baseUrl}#contact`,
            trackingParam: "#contact",
            bgColor: "#dc2626",
            badgeColor: "#fca5a5",
            description: "ติดต่อฝ่ายบริหารงานบุคคล",
          },
        ];
    }
  };

  const [slots, setSlots] = useState<RichMenuSlot[]>(() => getSlotsForTemplate("dual-6"));

  // Update slots when template changes
  useEffect(() => {
    setSlots(getSlotsForTemplate(selectedTemplate));
  }, [selectedTemplate, baseUrl]);

  const isCompact = selectedTemplate === "compact-3";
  const canvasWidth = 2500;
  const canvasHeight = isCompact ? 843 : 1686;

  // Render High-Resolution Rich Menu onto HTML5 Canvas
  const drawRichMenuCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const theme = themes[selectedTheme];
    const width = canvasWidth;
    const height = canvasHeight;

    canvas.width = width;
    canvas.height = height;

    // 1. Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, theme.bgGradient[0]);
    bgGrad.addColorStop(1, theme.bgGradient[1]);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle modern tech grid lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 2;
    for (let x = 0; x < width; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 100) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // 2. Header Bar
    const headerHeight = isCompact ? 140 : 210;
    const headerGrad = ctx.createLinearGradient(0, 0, width, 0);
    headerGrad.addColorStop(0, theme.headerBg);
    headerGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.08)");
    headerGrad.addColorStop(1, theme.headerBg);
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, headerHeight);

    // Header bottom highlight line
    const borderGrad = ctx.createLinearGradient(0, 0, width, 0);
    borderGrad.addColorStop(0, theme.gold);
    borderGrad.addColorStop(0.5, "#ffffff");
    borderGrad.addColorStop(1, theme.gold);
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, headerHeight);
    ctx.lineTo(width, headerHeight);
    ctx.stroke();

    // College Name Text in Header
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${isCompact ? 48 : 64}px 'Sarabun', 'Prompt', sans-serif`;
    ctx.fillText(`🏛️ ${collegeTitle}`, width / 2, isCompact ? 68 : 88);

    // Subtitle & Year Badges in Header
    ctx.font = `600 ${isCompact ? 28 : 36}px 'Sarabun', 'Prompt', sans-serif`;
    ctx.fillStyle = theme.headerText;
    ctx.fillText(`${paoAffiliation}  •  ${academicYear}  •  LINE OFFICIAL ACCOUNT`, width / 2, isCompact ? 116 : 156);

    // 3. Grid Layout calculation for Cards
    const contentTop = headerHeight + 16;
    const contentHeight = height - contentTop - 16;
    const padding = 20;

    let rows = 2;
    let cols = 3;

    if (selectedTemplate === "hero-4") {
      rows = 2;
      cols = 2;
    } else if (selectedTemplate === "compact-3") {
      rows = 1;
      cols = 3;
    }

    const cardWidth = (width - padding * (cols + 1)) / cols;
    const cardHeight = (contentHeight - padding * (rows - 1)) / rows;

    // Draw Slots
    slots.forEach((slot, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);

      if (row >= rows) return;

      const x = padding + col * (cardWidth + padding);
      const y = contentTop + row * (cardHeight + padding);

      // Card Background with Rounded Rect
      const radius = 28;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + cardWidth - radius, y);
      ctx.quadraticCurveTo(x + cardWidth, y, x + cardWidth, y + radius);
      ctx.lineTo(x + cardWidth, y + cardHeight - radius);
      ctx.quadraticCurveTo(x + cardWidth, y + cardHeight, x + cardWidth - radius, y + cardHeight);
      ctx.lineTo(x + radius, y + cardHeight);
      ctx.quadraticCurveTo(x, y + cardHeight, x, y + cardHeight - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
      ctx.clip();

      // Card gradient
      const cardGrad = ctx.createLinearGradient(x, y, x, y + cardHeight);
      cardGrad.addColorStop(0, slot.bgColor);
      cardGrad.addColorStop(1, "rgba(0, 0, 0, 0.7)");
      ctx.fillStyle = cardGrad;
      ctx.fillRect(x, y, cardWidth, cardHeight);

      // Glass shine overlay
      const shineGrad = ctx.createLinearGradient(x, y, x + cardWidth, y + cardHeight);
      shineGrad.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      shineGrad.addColorStop(0.4, "rgba(255, 255, 255, 0.03)");
      shineGrad.addColorStop(1, "rgba(0, 0, 0, 0.3)");
      ctx.fillStyle = shineGrad;
      ctx.fillRect(x, y, cardWidth, cardHeight);

      ctx.restore();

      // Card Border with subtle glow
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + cardWidth - radius, y);
      ctx.quadraticCurveTo(x + cardWidth, y, x + cardWidth, y + radius);
      ctx.lineTo(x + cardWidth, y + cardHeight - radius);
      ctx.quadraticCurveTo(x + cardWidth, y + cardHeight, x + cardWidth - radius, y + cardHeight);
      ctx.lineTo(x + radius, y + cardHeight);
      ctx.quadraticCurveTo(x, y + cardHeight, x, y + cardHeight - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Card Badge (if present)
      if (slot.badge) {
        ctx.save();
        const badgeText = slot.badge;
        ctx.font = `bold ${isCompact ? 24 : 30}px 'Sarabun', 'Prompt', sans-serif`;
        const badgeWidth = ctx.measureText(badgeText).width + 36;
        const badgeHeight = isCompact ? 42 : 52;
        const badgeX = x + cardWidth / 2 - badgeWidth / 2;
        const badgeY = y + (isCompact ? 16 : 28);

        // Badge pill
        ctx.fillStyle = slot.badgeColor || theme.gold;
        ctx.beginPath();
        const bRad = badgeHeight / 2;
        ctx.moveTo(badgeX + bRad, badgeY);
        ctx.lineTo(badgeX + badgeWidth - bRad, badgeY);
        ctx.quadraticCurveTo(badgeX + badgeWidth, badgeY, badgeX + badgeWidth, badgeY + bRad);
        ctx.lineTo(badgeX + badgeWidth, badgeY + badgeHeight - bRad);
        ctx.quadraticCurveTo(badgeX + badgeWidth, badgeY + badgeHeight, badgeX + badgeWidth - bRad, badgeY + badgeHeight);
        ctx.lineTo(badgeX + bRad, badgeY + badgeHeight);
        ctx.quadraticCurveTo(badgeX, badgeY + badgeHeight, badgeX, badgeY + badgeHeight - bRad);
        ctx.lineTo(badgeX, badgeY + bRad);
        ctx.quadraticCurveTo(badgeX, badgeY, badgeX + bRad, badgeY);
        ctx.closePath();
        ctx.fill();

        // Badge text
        ctx.fillStyle = "#0f172a";
        ctx.textAlign = "center";
        ctx.fillText(badgeText, x + cardWidth / 2, badgeY + (isCompact ? 30 : 38));
        ctx.restore();
      }

      // Card Icon
      ctx.textAlign = "center";
      ctx.font = `${isCompact ? 72 : 110}px 'Segoe UI Emoji', sans-serif`;
      const iconY = y + (isCompact ? 210 : 310);
      ctx.fillText(slot.icon, x + cardWidth / 2, iconY);

      // Card Title
      ctx.font = `900 ${isCompact ? 42 : 54}px 'Sarabun', 'Prompt', sans-serif`;
      ctx.fillStyle = "#ffffff";
      const titleY = iconY + (isCompact ? 60 : 84);
      ctx.fillText(slot.title, x + cardWidth / 2, titleY);

      // Card Subtitle
      ctx.font = `600 ${isCompact ? 26 : 34}px 'Sarabun', 'Prompt', sans-serif`;
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      const subtitleY = titleY + (isCompact ? 42 : 56);
      ctx.fillText(slot.subtitle, x + cardWidth / 2, subtitleY);

      // Touch Button Indicator at bottom of card
      ctx.save();
      const btnText = "👉 แตะเพื่อเปิดระบบ";
      ctx.font = `bold ${isCompact ? 22 : 28}px 'Sarabun', 'Prompt', sans-serif`;
      const btnW = ctx.measureText(btnText).width + 36;
      const btnH = isCompact ? 36 : 46;
      const btnX = x + cardWidth / 2 - btnW / 2;
      const btnY = y + cardHeight - (isCompact ? 54 : 76);

      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      const r = btnH / 2;
      ctx.arc(btnX + r, btnY + r, r, Math.PI / 2, (3 * Math.PI) / 2);
      ctx.arc(btnX + btnW - r, btnY + r, r, (3 * Math.PI) / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.fillText(btnText, x + cardWidth / 2, btnY + (isCompact ? 26 : 33));
      ctx.restore();
    });
  };

  // Re-draw when template, theme, or texts change
  useEffect(() => {
    drawRichMenuCanvas();
  }, [selectedTemplate, selectedTheme, collegeTitle, academicYear, paoAffiliation, slots]);

  // Download High-Res PNG
  const handleDownloadImage = () => {
    setIsGenerating(true);
    setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        setIsGenerating(false);
        return;
      }
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `TRCT_LINE_RichMenu_${selectedTemplate}_${canvasWidth}x${canvasHeight}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setIsGenerating(false);
    }, 150);
  };

  // Copy single slot action URL
  const handleCopySlot = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Generate LINE Messaging API Rich Menu JSON representation
  const generateLineRichMenuJson = () => {
    let rows = 2;
    let cols = 3;
    if (selectedTemplate === "hero-4") {
      rows = 2;
      cols = 2;
    } else if (selectedTemplate === "compact-3") {
      rows = 1;
      cols = 3;
    }

    const slotW = Math.floor(canvasWidth / cols);
    const slotH = Math.floor(canvasHeight / rows);

    const areas = slots.map((s, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      return {
        bounds: {
          x: c * slotW,
          y: r * slotH,
          width: slotW,
          height: slotH,
        },
        action: {
          type: "uri",
          label: s.title,
          uri: s.urlOrText,
        },
      };
    });

    return JSON.stringify(
      {
        size: {
          width: canvasWidth,
          height: canvasHeight,
        },
        selected: true,
        name: `TRCT_${selectedTemplate}_2570`,
        chatBarText: "เมนูรับสมัครเรียน & บุคลากร",
        areas: areas,
      },
      null,
      2
    );
  };

  return (
    <div className="space-y-8" id="richmenu_designer">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 text-white p-6 sm:p-8 rounded-3xl border border-emerald-500/30 shadow-xl relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-sm">
                LINE OFFICIAL ACCOUNT STUDIO
              </span>
              <span className="bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full shadow-sm">
                🎓 นักเรียน + 💼 บุคลากร ในเมนูเดียว
              </span>
              <span className="bg-blue-600 text-white text-[10px] font-black tracking-widest px-2.5 py-1 rounded-full">
                มาตรฐาน {canvasWidth} × {canvasHeight} PX
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
              🎨 เครื่องมือออกแบบและสร้างภาพ Rich Menu สำหรับ LINE OA
            </h2>
            <p className="text-sm text-emerald-200/90 leading-relaxed">
              สร้างภาพ Rich Menu ความละเอียดสูงระดับ <strong>2500 × 1686 px</strong> พร้อมดาวน์โหลดเป็นไฟล์ PNG ในคลิกเดียว
              นำไปอัปโหลดใส่ใน LINE Official Account Manager (manager.line.biz) ได้ทันที โดยไม่ต้องใช้ Photoshop หรือ Canva!
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-3 shrink-0">
            <button
              onClick={handleDownloadImage}
              disabled={isGenerating}
              className="px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm rounded-2xl shadow-lg hover:shadow-emerald-500/25 transition active:scale-95 flex items-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Download className="w-5 h-5" />
              )}
              ดาวน์โหลดภาพ PNG (2500x{canvasHeight}px)
            </button>
          </div>
        </div>
      </div>

      {/* Control Bar: Templates & Color Themes */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Template Selection */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Layout className="w-4 h-4 text-emerald-600" />
              1. เลือกรูปแบบโครงสร้าง (Layout Template)
            </label>
            <select
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value as RichMenuTemplateId)}
              className="w-full text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="dual-6">⭐ แบบรวม 6 ช่อง: รับสมัครนักเรียน + ครู/บุคลากร (แนะนำ)</option>
              <option value="hero-4">✨ แบบ 4 ช่อง Hero Split (เน้น 2 กลุ่มใหญ่ชัดเจน)</option>
              <option value="compact-3">⚡ แบบ Compact 3 ช่อง (แถวเดียว 2500 × 843 px)</option>
              <option value="student-6">🎓 แบบเน้นเฉพาะนักเรียน 6 ช่อง</option>
              <option value="teacher-6">💼 แบบเน้นเฉพาะสมัครงานครู/บุคลากร 6 ช่อง</option>
            </select>
            <p className="text-[11px] text-slate-400">
              {selectedTemplate === "dual-6" && "แบ่งชัดเจน: สมัครเรียน (นักเรียน) | สมัครงาน (ครู) พร้อมปุ่มตรวจผลทั้งสองระบบ"}
              {selectedTemplate === "hero-4" && "ปุ่มใหญ่พิเศษ 4 ช่อง เหมาะสำหรับให้แตะง่ายบนมือถือทุกขนาด"}
              {selectedTemplate === "compact-3" && "ประหยัดพื้นที่หน้าจอแชท แสดงเพียงแถบเดียวด้านล่าง"}
              {selectedTemplate === "student-6" && "เหมาะสำหรับช่วงเปิดรับสมัครนักเรียนรอบทั่วไปเต็มรูปแบบ"}
              {selectedTemplate === "teacher-6" && "เหมาะสำหรับช่วงเปิดรับสมัครสอบบรรจุครูและอัตราจ้างพิเศษ"}
            </p>
          </div>

          {/* Color Palette Theme */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Palette className="w-4 h-4 text-emerald-600" />
              2. เลือกชุดโทนสี (Color Theme)
            </label>
            <select
              value={selectedTheme}
              onChange={(e) => setSelectedTheme(e.target.value as RichMenuThemeId)}
              className="w-full text-sm font-bold bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {Object.entries(themes).map(([key, t]) => (
                <option key={key} value={key}>
                  {t.name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2 pt-1">
              {Object.entries(themes).map(([key, t]) => (
                <button
                  key={key}
                  onClick={() => setSelectedTheme(key as RichMenuThemeId)}
                  className={`w-7 h-7 rounded-full border-2 transition ${
                    selectedTheme === key ? "border-slate-900 scale-110 shadow-md" : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                  style={{ background: `linear-gradient(135deg, ${t.bgGradient[0]}, ${t.accent})` }}
                  title={t.name}
                />
              ))}
            </div>
          </div>

          {/* Quick Info & Dimensions */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              3. ขนาดและข้อกำหนดทางการของ LINE
            </label>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between font-mono">
                <span className="text-slate-500">ขนาดภาพ:</span>
                <span className="font-bold text-emerald-700">{canvasWidth} × {canvasHeight} px</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-slate-500">อัตราส่วน:</span>
                <span className="font-bold text-slate-700">{isCompact ? "2500:843 (ครึ่งจอ)" : "2500:1686 (เต็มจอ)"}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-slate-500">ประเภทไฟล์:</span>
                <span className="font-bold text-blue-600">PNG / JPEG ไม่เกิน 1 MB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Text Customization Dropdown */}
        <div className="border-t border-slate-100 pt-5">
          <details className="group">
            <summary className="text-xs font-bold text-slate-600 flex items-center justify-between cursor-pointer hover:text-emerald-700">
              <span className="flex items-center gap-2">
                ⚙️ ปรับแต่งข้อความหัวกระดาษ (ชื่อวิทยาลัย / ปีการศึกษา / สังกัด)
              </span>
              <span className="text-xs text-slate-400 group-open:rotate-180 transition-transform">▼</span>
            </summary>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 text-xs">
              <div>
                <label className="font-semibold text-slate-600 block mb-1">ชื่อวิทยาลัย (แสดงบนแบนเนอร์)</label>
                <input
                  type="text"
                  value={collegeTitle}
                  onChange={(e) => setCollegeTitle(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 block mb-1">ปีการศึกษา / ข้อความกำกับ</label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 block mb-1">สังกัด / ข้อความรอง</label>
                <input
                  type="text"
                  value={paoAffiliation}
                  onChange={(e) => setPaoAffiliation(e.target.value)}
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>
          </details>
        </div>
      </div>

      {/* Tabs Switcher for Preview & Tools */}
      <div className="flex border-b border-slate-200 gap-2 sm:gap-4 overflow-x-auto pb-1 text-sm font-bold">
        <button
          onClick={() => setPreviewTab("visual")}
          className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer ${
            previewTab === "visual"
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Eye className="w-4 h-4" /> 1. ภาพเรนเดอร์ Rich Menu (พร้อมดาวน์โหลด)
        </button>
        <button
          onClick={() => setPreviewTab("interactive")}
          className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer ${
            previewTab === "interactive"
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Smartphone className="w-4 h-4" /> 2. จำลองห้องแชท LINE OA จริง (Interactive)
        </button>
        <button
          onClick={() => setPreviewTab("guide")}
          className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer ${
            previewTab === "guide"
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <CheckCircle2 className="w-4 h-4" /> 3. ตารางลิงก์ Action & ขั้นตอนตั้งค่าใน LINE OA
        </button>
        <button
          onClick={() => setPreviewTab("json")}
          className={`pb-3 px-3 transition flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer ${
            previewTab === "json"
              ? "border-emerald-600 text-emerald-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Code className="w-4 h-4" /> 4. LINE Messaging API JSON
        </button>
      </div>

      {/* TAB 1: VISUAL CANVAS PREVIEW & DOWNLOAD */}
      {previewTab === "visual" && (
        <div className="space-y-6">
          <div className="bg-slate-900 rounded-3xl p-4 sm:p-8 shadow-2xl border border-slate-800 flex flex-col items-center">
            <div className="w-full flex justify-between items-center mb-4 text-xs text-slate-400">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                พรีวิวภาพขนาดจริง (เรนเดอร์ผ่าน Canvas 2D Engine คุณภาพสูงสุด)
              </span>
              <span className="font-mono bg-slate-800 px-3 py-1 rounded-full text-emerald-300">
                {canvasWidth} × {canvasHeight} PX
              </span>
            </div>

            {/* The Actual Canvas Element (Scaled with CSS for preview) */}
            <div className="w-full max-w-4xl overflow-hidden rounded-2xl shadow-2xl border-2 border-slate-700 bg-slate-950">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block"
                style={{ imageRendering: "auto" }}
              />
            </div>

            {/* Quick Action below canvas */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={handleDownloadImage}
                disabled={isGenerating}
                className="px-8 py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm rounded-xl shadow-lg hover:shadow-emerald-500/30 transition flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <Download className="w-4 h-4" /> ดาวน์โหลดภาพ Rich Menu (PNG คมชัดสูงสุด)
              </button>
              <button
                onClick={() => setPreviewTab("interactive")}
                className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm rounded-xl transition flex items-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" /> ทดสอบการแตะบนมือถือจำลอง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE LINE CHATROOM SIMULATOR */}
      {previewTab === "interactive" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Phone Mockup (Left 5 Cols) */}
          <div className="lg:col-span-6 flex justify-center">
            <div className="w-full max-w-[380px] bg-slate-900 rounded-[44px] p-3.5 shadow-2xl border-4 border-slate-700">
              {/* Dynamic Island / Notch */}
              <div className="w-32 h-4 bg-slate-800 rounded-full mx-auto mb-2" />

              {/* Chat Screen Container */}
              <div className="bg-[#7288a2] rounded-[32px] overflow-hidden flex flex-col h-[650px] shadow-inner relative">
                {/* LINE Chat Header */}
                <div className="bg-[#24354b] text-white px-4 py-3 flex items-center justify-between shadow-md shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-xs font-black text-white shadow">
                      TRCT
                    </div>
                    <div>
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        {collegeTitle.slice(0, 22)}...
                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-[9px] flex items-center justify-center">✓</span>
                      </div>
                      <div className="text-[10px] text-slate-300">LINE Official Account (แอดมินตอบ 24 ชม.)</div>
                    </div>
                  </div>
                  <span className="text-slate-300 text-xs">🔔</span>
                </div>

                {/* Chat Bubble Area */}
                <div className="flex-1 p-3 overflow-y-auto space-y-3 text-xs">
                  <div className="text-center">
                    <span className="bg-slate-800/40 text-white text-[9px] px-2.5 py-0.5 rounded-full">
                      วันนี้ 09:00 น.
                    </span>
                  </div>

                  {/* Bot Welcome Bubble */}
                  <div className="flex items-start gap-2 max-w-[85%]">
                    <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                      TRCT
                    </div>
                    <div className="bg-white rounded-2xl rounded-tl-none p-3 shadow text-slate-800 text-[11px] space-y-1.5 leading-relaxed">
                      <p className="font-bold text-emerald-800">
                        ยินดีต้อนรับสู่ LINE OA {collegeTitle} 🎓
                      </p>
                      <p>
                        เปิดรับสมัคร <strong>นักเรียน-นักศึกษาใหม่ ปวช./ปวส. 2570</strong> และ <strong>รับสมัครครู/บุคลากรทางการศึกษา</strong> เรียบร้อยแล้วครับ
                      </p>
                      <p className="text-slate-500 text-[10px]">
                        แตะที่เมนูลัด (Rich Menu) ด้านล่างเพื่อเข้าสู่ระบบที่ต้องการได้ทันที 👇
                      </p>
                    </div>
                  </div>
                </div>

                {/* Interactive Rich Menu at Bottom of Phone */}
                <div className="shrink-0 bg-slate-900 border-t-2 border-emerald-500 shadow-2xl p-1.5">
                  <div className="text-[9px] text-center font-bold text-emerald-400 py-0.5 uppercase tracking-wider flex items-center justify-center gap-1">
                    <span>▼ แตะปุ่มด้านล่างเพื่อทดสอบการทำงาน ▼</span>
                  </div>

                  <div className={`grid gap-1.5 ${
                    selectedTemplate === "hero-4"
                      ? "grid-cols-2"
                      : selectedTemplate === "compact-3"
                      ? "grid-cols-3"
                      : "grid-cols-3"
                  }`}>
                    {slots.map((s, idx) => (
                      <a
                        key={s.id}
                        href={s.urlOrText}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded-xl text-center flex flex-col items-center justify-center gap-1 text-white shadow hover:scale-105 active:scale-95 transition cursor-pointer"
                        style={{ backgroundColor: s.bgColor }}
                      >
                        <span className="text-lg">{s.icon}</span>
                        <span className="text-[10px] font-black leading-tight line-clamp-1">{s.title}</span>
                        <span className="text-[8px] opacity-80 line-clamp-1">{s.subtitle}</span>
                      </a>
                    ))}
                  </div>

                  <div className="text-center py-1 text-[9px] text-slate-400">
                    ▲ เมนูลัด TRCT Official (Rich Menu)
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Explanation on Right (7 Cols) */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                📱 วิธีการทำงานของระบบตรวจจับช่องทาง (LINE Tracking Detection)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                เมื่อผู้ใช้งานกดปุ่มใน Rich Menu บนแอปพลิเคชัน LINE ตัวระบบจะส่งพารามิเตอร์ตรวจจับช่องทางโดยอัตโนมัติ:
              </p>

              <div className="space-y-3 text-xs">
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                  <div className="font-bold text-emerald-900 flex items-center gap-2">
                    <span>🎓 ฝั่งนักเรียน:</span>
                    <code className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-mono">
                      ?channel=line
                    </code>
                  </div>
                  <p className="text-slate-600 text-[11px]">
                    เมื่อนักเรียนกรอกใบสมัครเสร็จ ใบสมัครจะถูกบันทึกพร้อมแท็ก <span className="font-bold text-emerald-700">"LINE OA"</span> แอดมินสามารถดูสถิติแยกตามช่องทางและทราบได้ทันทีว่ามาจากแคมเปญ LINE
                  </p>
                </div>

                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1">
                  <div className="font-bold text-amber-900 flex items-center gap-2">
                    <span>💼 ฝั่งครู & บุคลากร:</span>
                    <code className="text-[11px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-mono">
                      ?page=teacher&channel=line
                    </code>
                  </div>
                  <p className="text-slate-600 text-[11px]">
                    เมื่อผู้สมัครครูกรอกฟอร์ม ข้อมูลจะถูกจัดเก็บเข้าตาราง <strong>ฝ่ายบุคคล HR</strong> โดยไม่ปะปนกับนักเรียน และติดแท็กช่องทาง <span className="font-bold text-amber-700">"LINE OA"</span> เช่นกัน
                  </p>
                </div>

                <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-1">
                  <div className="font-bold text-blue-900 flex items-center gap-2">
                    <span>🔍 ฝั่งตรวจสอบสถานะ & พิมพ์ใบสมัคร:</span>
                    <code className="text-[11px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono">
                      ?page=print หรือ ?page=teacher&tab=check
                    </code>
                  </div>
                  <p className="text-slate-600 text-[11px]">
                    ผู้สมัครไม่ต้องรอถามแอดมินในแชท สามารถแตะปุ่มเพื่อกรอกเลขบัตรประชาชน 13 หลัก และพิมพ์เอกสารหรือตรวจสอบผลได้ตลอด 24 ชั่วโมง
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: STEP-BY-STEP SETUP GUIDE & READY-TO-COPY LINKS */}
      {previewTab === "guide" && (
        <div className="space-y-8">
          {/* Ready-to-copy Action Links Table */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  📋 รายการ Action URL สำหรับใส่ในปุ่ม Rich Menu แต่ละช่อง
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  คัดลอกลิงก์เหล่านี้ไปวางในช่อง <strong>Action Type = "Link (ลิงก์)"</strong> บนระบบ LINE Official Account Manager
                </p>
              </div>
              <span className="text-xs font-mono bg-slate-100 px-3 py-1.5 rounded-xl text-slate-600">
                รวม {slots.length} ปุ่มตามเทมเพลตที่เลือก
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {slots.map((s, idx) => (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-emerald-300 transition space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm text-slate-800 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg text-white flex items-center justify-center text-xs font-bold" style={{ backgroundColor: s.bgColor }}>
                        {idx + 1}
                      </span>
                      {s.icon} {s.title}
                    </span>
                    <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-mono font-bold">
                      {s.actionType}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500">{s.description}</p>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={s.urlOrText}
                      className="w-full text-xs font-mono bg-white p-2.5 rounded-xl border border-slate-200 text-slate-700 focus:outline-none"
                    />
                    <button
                      onClick={() => handleCopySlot(s.urlOrText, idx)}
                      className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                        copiedIndex === idx
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-800 hover:bg-slate-700 text-white"
                      }`}
                    >
                      {copiedIndex === idx ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedIndex === idx ? "คัดลอกแล้ว!" : "คัดลอก"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Practical Setup Guide on manager.line.biz */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-6">
            <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
              📖 ขั้นตอนการนำภาพและลิงก์ไปตั้งค่าใน LINE Official Account Manager (ทำตามได้ใน 3 นาที)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              {/* Step 1 */}
              <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                  1
                </div>
                <h4 className="font-black text-emerald-950 text-sm">ดาวน์โหลดรูปภาพ</h4>
                <p className="text-slate-600 leading-relaxed">
                  กดปุ่ม <strong>"ดาวน์โหลดภาพ PNG"</strong> จากระบบนี้ จะได้ไฟล์ภาพขนาด 2500 × 1686 px (หรือ 2500 × 843 px) มาตรฐาน LINE ทันที
                </p>
              </div>

              {/* Step 2 */}
              <div className="p-5 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-2">
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-black text-sm">
                  2
                </div>
                <h4 className="font-black text-blue-950 text-sm">เข้าสู่ระบบ LINE Manager</h4>
                <p className="text-slate-600 leading-relaxed">
                  ไปที่เว็บไซต์{" "}
                  <a
                    href="https://manager.line.biz"
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 underline font-bold inline-flex items-center gap-0.5"
                  >
                    manager.line.biz <ExternalLink className="w-3 h-3" />
                  </a>{" "}
                  ล็อกอินด้วยบัญชี LINE ของผู้ดูแล แล้วเลือกบัญชี LINE OA ของวิทยาลัย
                </p>
              </div>

              {/* Step 3 */}
              <div className="p-5 rounded-2xl bg-purple-50/50 border border-purple-200 space-y-2">
                <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center font-black text-sm">
                  3
                </div>
                <h4 className="font-black text-purple-950 text-sm">สร้างริชเมนู (Create Rich Menu)</h4>
                <p className="text-slate-600 leading-relaxed">
                  คลิกเมนูด้านซ้าย <strong>"การเพิ่มผู้ติดตามและแชท" &gt; "ริชเมนู (Rich Menus)"</strong> แล้วกดปุ่ม <strong>"สร้างริชเมนู"</strong>
                </p>
              </div>

              {/* Step 4 */}
              <div className="p-5 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-2">
                <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center font-black text-sm">
                  4
                </div>
                <h4 className="font-black text-amber-950 text-sm">อัปโหลดภาพ & วางลิงก์</h4>
                <p className="text-slate-600 leading-relaxed">
                  กด <strong>"อัปโหลดรูปภาพพื้นหลัง"</strong> เลือกไฟล์ที่ดาวน์โหลดมา จากนั้นเลือก Action Type = <strong>"ลิงก์ (Link)"</strong> แล้ววาง URL แต่ละช่องตามตารางข้างต้น
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-100 rounded-2xl text-xs text-slate-700 flex items-start gap-3 border border-slate-200">
              <span className="text-lg">💡</span>
              <div>
                <strong>คำแนะนำเพิ่มเติม:</strong> ในช่อง <em>"ข้อความบนแถบเมนู (Menu Bar Text)"</em> แนะนำให้ตั้งชื่อว่า{" "}
                <code className="bg-white px-2 py-0.5 rounded font-bold border border-slate-300">
                  แตะเพื่อเปิดเมนูรับสมัคร / สมัครงาน
                </code>{" "}
                และกำหนดให้แสดงผลเริ่มต้นเป็น <strong>"เปิด (Show)"</strong> เพื่อให้นักเรียนและผู้สมัครครูเห็นเมนูทันทีเมื่อเปิดห้องแชท
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DEVELOPER LINE MESSAGING API JSON */}
      {previewTab === "json" && (
        <div className="bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-800 text-white space-y-4">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-base font-black text-emerald-400 flex items-center gap-2">
                <Code className="w-4 h-4" /> LINE Messaging API Rich Menu JSON Specification
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                สำหรับผู้พัฒนา (Developer) หรือฝ่ายไอทีที่ต้องการยิง API อัปโหลด Rich Menu ผ่าน <code>POST https://api.line.me/v2/bot/richmenu</code>
              </p>
            </div>
            <button
              onClick={() => {
                navigator.clipboard.writeText(generateLineRichMenuJson());
                setCopiedAllJson(true);
                setTimeout(() => setCopiedAllJson(false), 2000);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            >
              {copiedAllJson ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedAllJson ? "คัดลอก JSON แล้ว!" : "คัดลอก JSON"}
            </button>
          </div>

          <pre className="p-4 bg-slate-950 rounded-2xl text-xs font-mono text-emerald-300 overflow-x-auto border border-slate-800 max-h-[450px]">
            {generateLineRichMenuJson()}
          </pre>
        </div>
      )}
    </div>
  );
}
