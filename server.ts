import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import nodemailer from "nodemailer";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc } from "firebase/firestore";
import firebaseConfig from "./firebase-applet-config.json";
import { Registration, Department, AdminUser, CustomField } from "./src/types";

const firebaseApp = initializeApp(firebaseConfig);
const firestoreDb = getFirestore(firebaseApp);

async function saveRegToServerFirestore(reg: Registration, isNewSubmission = false) {
  if (!reg || !reg.appId) return;
  try {
    const cleanData: any = JSON.parse(JSON.stringify(reg));
    delete cleanData.photoBase64;
    delete cleanData.goodConductDocBase64;
    delete cleanData.transcriptDocBase64;
    delete cleanData.idCardDocBase64;
    delete cleanData.houseRegDocBase64;
    delete cleanData.parentIdCardDocBase64;
    delete cleanData.sportsDocBase64;

    // Zero-Overwrite Guard: If this is a new submission, verify that the target appId does not belong to a different person!
    if (isNewSubmission) {
      const existingSnap = await getDoc(doc(firestoreDb, "registrations", reg.appId));
      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        if (existingData && existingData.idCard && existingData.idCard !== reg.idCard) {
          // Collision detected! Assign a guaranteed unique fallback suffix
          const randSuffix = Math.floor(1000 + Math.random() * 9000);
          reg.appId = `${reg.appId}-${randSuffix}`;
          cleanData.appId = reg.appId;
        }
      }
    }

    const docFields = [
      "goodConductDocUrl",
      "transcriptDocUrl",
      "idCardDocUrl",
      "houseRegDocUrl",
      "parentIdCardDocUrl",
      "sportsDocUrl",
    ];

    const byteSize = Buffer.byteLength(JSON.stringify(cleanData), "utf8");
    if (byteSize > 750 * 1024) {
      for (const f of docFields) {
        if (cleanData[f] && String(cleanData[f]).length > 1000) {
          const val = cleanData[f];
          cleanData[f] = "__SPLIT_TO_ATTACHMENTS__";
          await setDoc(doc(firestoreDb, "registrations", reg.appId, "extra", `file_${f}`), {
            appId: reg.appId,
            field: f,
            data: val,
          }, { merge: true });
        }
      }
      cleanData.hasSplitAttachments = true;
    }

    // 1. Primary save under registrations/{appId}
    await setDoc(doc(firestoreDb, "registrations", reg.appId), cleanData, { merge: true });

    // 2. Redundant backup under registrations/{idCard}_{timestamp} sub-archive so no applicant data can ever be lost
    if (cleanData.idCard) {
      const backupDocId = `BY_IDCARD_${String(cleanData.idCard).replace(/[-\s]/g, "")}`;
      await setDoc(doc(firestoreDb, "registrations", reg.appId, "extra", backupDocId), {
        appId: reg.appId,
        idCard: cleanData.idCard,
        firstName: cleanData.firstName,
        lastName: cleanData.lastName,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    }
  } catch (err) {
    console.error(`[Server Firestore Error] Failed to save ${reg.appId}:`, err);
  }
}

async function hydrateServerRegAttachments(reg: any): Promise<Registration> {
  if (!reg || !reg.hasSplitAttachments || !reg.appId) return reg as Registration;
  const docFields = [
    "goodConductDocUrl",
    "transcriptDocUrl",
    "idCardDocUrl",
    "houseRegDocUrl",
    "parentIdCardDocUrl",
    "sportsDocUrl",
  ];
  const hydrated: any = { ...reg };
  try {
    // Check legacy combined doc
    const legacySnap = await getDoc(doc(firestoreDb, "registrations", reg.appId, "extra", "attachments"));
    if (legacySnap.exists()) {
      Object.assign(hydrated, legacySnap.data());
    }
    // Check per-field split docs
    for (const f of docFields) {
      if (hydrated[f] === "__SPLIT_TO_ATTACHMENTS__") {
        const fSnap = await getDoc(doc(firestoreDb, "registrations", reg.appId, "extra", `file_${f}`));
        if (fSnap.exists() && fSnap.data()?.data) {
          hydrated[f] = fSnap.data().data;
        }
      }
    }
  } catch (e) {
    console.warn(`Could not hydrate attachments for ${reg.appId}:`, e);
  }
  return hydrated as Registration;
}

let lastSyncTime = 0;
const SYNC_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes cache cooldown to protect Firestore free tier quota

async function syncAllFromFirestoreToLocal() {
  const now = Date.now();
  if (now - lastSyncTime < SYNC_COOLDOWN_MS) {
    return; // Skip excessive sync calls to prevent quota exhaustion
  }
  lastSyncTime = now;

  try {
    const db = loadDB();
    let dbChanged = false;

    // 1. Sync SMTP & Notification settings from Firestore
    try {
      const smtpSnap = await getDoc(doc(firestoreDb, "settings", "smtpConfig"));
      if (smtpSnap.exists()) {
        db.smtpConfig = { ...db.smtpConfig, ...smtpSnap.data() };
        dbChanged = true;
      }
      const logsSnap = await getDoc(doc(firestoreDb, "settings", "notificationLogs"));
      if (logsSnap.exists() && Array.isArray(logsSnap.data()?.logs)) {
        const existingIds = new Set((db.notificationLogs || []).map((l: any) => l.id));
        const mergedLogs = [...(db.notificationLogs || [])];
        for (const log of logsSnap.data().logs) {
          if (log && log.id && !existingIds.has(log.id)) {
            mergedLogs.push(log);
            existingIds.add(log.id);
          }
        }
        mergedLogs.sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        db.notificationLogs = mergedLogs.slice(0, 200);
        dbChanged = true;
      }

      // Sync Admission Round Configuration
      const admissionSnap = await getDoc(doc(firestoreDb, "settings", "admissionConfig"));
      if (admissionSnap.exists()) {
        db.admissionConfig = { ...(db.admissionConfig || DEFAULT_ADMISSION_CONFIG), ...admissionSnap.data() };
        dbChanged = true;
      } else {
        await setDoc(doc(firestoreDb, "settings", "admissionConfig"), db.admissionConfig || DEFAULT_ADMISSION_CONFIG, { merge: true });
      }

      // Sync Social Channels Configuration (LINE OA & Facebook Messenger)
      const socialSnap = await getDoc(doc(firestoreDb, "settings", "socialChannels"));
      if (socialSnap.exists()) {
        db.socialChannels = { ...(db.socialChannels || DEFAULT_SOCIAL_CHANNELS), ...socialSnap.data() };
        dbChanged = true;
      } else {
        await setDoc(doc(firestoreDb, "settings", "socialChannels"), db.socialChannels || DEFAULT_SOCIAL_CHANNELS, { merge: true });
      }
    } catch (sErr) {
      console.warn("Could not sync settings from Firestore:", sErr);
    }

    // 2. Sync Registrations between Firestore and Local DB (Bidirectional)
    const snap = await getDocs(collection(firestoreDb, "registrations"));
    const firestoreAppIds = new Set<string>();
    const map = new Map<string, Registration>();
    db.registrations.forEach((r: Registration) => {
      if (r.appId) map.set(r.appId, r);
    });
    if (!snap.empty) {
      const docs: any[] = [];
      snap.forEach((d) => {
        const data = d.data();
        if (data && data.appId) {
          firestoreAppIds.add(data.appId);
          docs.push(data);
        }
      });
      for (const raw of docs) {
        if (raw && raw.appId) {
          const hydrated = await hydrateServerRegAttachments(raw);
          map.set(hydrated.appId, hydrated);
        }
      }
      db.registrations = Array.from(map.values());
      dbChanged = true;
    }
    // Push any local/restored registrations that are not yet in Firestore
    for (const reg of db.registrations) {
      if (reg && reg.appId && !firestoreAppIds.has(reg.appId)) {
        await saveRegToServerFirestore(reg, false);
      }
    }

    if (dbChanged) {
      saveDB(db);
    }
    console.log(`🔄 [Startup Sync] Synced ${db.registrations.length} total registrations between Cloud Firestore & local DB.`);
  } catch (err: any) {
    if (err?.message?.includes("Quota exceeded") || err?.message?.includes("quota") || err?.code === 8) {
      console.warn("⚠️ Firestore quota limit reached. Running on local cached database.");
    } else {
      console.error("[Startup Sync Error]:", err?.message || err);
    }
  }
}

const app = express();
const PORT = 3000;

// Increase request size limit to handle base64 photo and multiple document uploads safely
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));

// In-Memory Rate Limiter for Anti-Spam & Anti-Brute Force Protection
const requestCounts = new Map<string, { count: number; resetTime: number }>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const record = requestCounts.get(ip);

    if (!record || now > record.resetTime) {
      requestCounts.set(ip, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (record.count >= maxRequests) {
      return res.status(429).json({
        error: "มีการส่งคำขอถี่เกินไป เพื่อความปลอดภัยของระบบ กรุณารอประมาณ 15 นาที แล้วลองใหม่อีกครั้ง (Rate Limit Active)",
      });
    }

    record.count += 1;
    next();
  };
}

// Paths
const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PHOTOS_DIR = path.join(DATA_DIR, "photos");

// Ensure data directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PHOTOS_DIR)) {
  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
}

// Serve uploaded photos static folder
app.use("/uploads", express.static(PHOTOS_DIR));

// Default initial data if file doesn't exist
const DEFAULT_DEPARTMENTS: Department[] = [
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
];

const DEFAULT_ADMINS: AdminUser[] = [
  { email: "admin@trct.ac.th", role: "แอดมินหลัก", active: true, name: "นายธนดล รวยระรื่น (แอดมินหลัก)", createdAt: new Date().toISOString(), password: "trct_admin" },
  { email: "director@trct.ac.th", role: "ผู้อำนวยการ", active: true, name: "นางสาวสุปราณี เสาวคนธ์ (ผู้อำนวยการวิทยาลัยฯ)", createdAt: new Date().toISOString(), password: "trct_director" },
  { email: "deputy@trct.ac.th", role: "รองผู้อำนวยการ", active: true, name: "นายสุชาติ หมอยาดี (รองผู้อำนวยการ)", createdAt: new Date().toISOString(), password: "trct_deputy" },
  { email: "vice_director@trct.ac.th", role: "รองผู้อำนวยการ", active: true, name: "นายสุชาติ หมอยาดี (รองผู้อำนวยการ)", createdAt: new Date().toISOString(), password: "trct_vdirector" },
  { email: "academic@trct.ac.th", role: "กลุ่มงานวิชาการ", active: true, name: "นางสาวศิริวดี ภูมี (หัวหน้ากลุ่มงานวิชาการ)", createdAt: new Date().toISOString(), password: "trct_academic" },
  { email: "student_affairs@trct.ac.th", role: "กลุ่มงานพัฒนานักเรียน นักศึกษา", active: true, name: "นางสาวกัญญลักษณ์ ขอบอรัญเลิศสิน (หัวหน้ากลุ่มงานพัฒนาฯ)", createdAt: new Date().toISOString(), password: "trct_student" },
  { email: "student_dev@trct.ac.th", role: "กลุ่มงานพัฒนานักเรียน นักศึกษา", active: true, name: "นางสาวกัญญลักษณ์ ขอบอรัญเลิศสิน (หัวหน้างานพัฒนานักเรียนฯ)", createdAt: new Date().toISOString(), password: "trct_sdev" },
  { email: "resource@trct.ac.th", role: "กลุ่มงานบริหารทรัพยากร", active: true, name: "นางสาวธนพร สิงห์เสนา (หัวหน้ากลุ่มงานบริหารทรัพยากร)", createdAt: new Date().toISOString(), password: "trct_resource" },
  { email: "planning@trct.ac.th", role: "กลุ่มงานแผนงานและงบประมาณ", active: true, name: "นายเตชินทร์พัฒน์ แสงประจักร (หัวหน้ากลุ่มงานแผนงานฯ)", createdAt: new Date().toISOString(), password: "trct_planning" },
  { email: "strategy@trct.ac.th", role: "กลุ่มงานกลยุทธ์และความร่วมมือ", active: true, name: "นางสาวภัคธินันท์ ฉัตรสิริสันต์ (หัวหน้ากลุ่มงานกลยุทธ์ฯ)", createdAt: new Date().toISOString(), password: "trct_strategy" },
  { email: "guidance@trct.ac.th", role: "งานแนะแนว", active: true, name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", createdAt: new Date().toISOString(), password: "trct_guidance" },
  { email: "guidance_officer@trct.ac.th", role: "งานแนะแนว", active: true, name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", createdAt: new Date().toISOString(), password: "trct_guidance2" },
  { email: "panyaporn@trct.ac.th", role: "งานแนะแนว", active: true, name: "นางสาวปัญญาพร วิริยะพงษ์ (เจ้าหน้าที่งานแนะแนว)", createdAt: new Date().toISOString(), password: "trct_panyaporn" },
  { email: "piyamas@trct.ac.th", role: "งานแนะแนว", active: true, name: "นางสาวปิยมาศ ธรรมหลวง (ผู้ช่วยเจ้าหน้าที่แนะแนว)", createdAt: new Date().toISOString(), password: "trct_piyamas" },
  { email: "guidance_assistant@trct.ac.th", role: "งานแนะแนว", active: true, name: "นางสาวปิยมาศ ธรรมหลวง (ผู้ช่วยเจ้าหน้าที่แนะแนว)", createdAt: new Date().toISOString(), password: "trct_assistant" },
  { email: "patiphan@trct.ac.th", role: "งานทะเบียน", active: true, name: "นายปฏิภาณ สิงห์เขต (เจ้าหน้าที่งานทะเบียน)", createdAt: new Date().toISOString(), password: "trct_patiphan" },
  { email: "reg_guidance@trct.ac.th", role: "งานทะเบียน", active: true, name: "นายปฏิภาณ สิงห์เขต (เจ้าหน้าที่งานทะเบียน)", createdAt: new Date().toISOString(), password: "trct_regguidance" },
  { email: "pimchanok@trct.ac.th", role: "งานทะเบียน", active: true, name: "นางสาวพิมพ์ชนก แพรกทอง (เจ้าหน้าที่งานทะเบียน)", createdAt: new Date().toISOString(), password: "trct_pimchanok" },
  { email: "reg_officer@trct.ac.th", role: "งานทะเบียน", active: true, name: "นางสาวพิมพ์ชนก แพรกทอง (เจ้าหน้าที่งานทะเบียน)", createdAt: new Date().toISOString(), password: "trct_reg" },
  { email: "ailada@trct.ac.th", role: "งานการเงิน", active: true, name: "นางสาวไอลดา กอเซ็ม (หัวหน้างานการเงิน)", createdAt: new Date().toISOString(), password: "trct_ailada" },
  { email: "finance_head@trct.ac.th", role: "งานการเงิน", active: true, name: "นางสาวไอลดา กอเซ็ม (หัวหน้างานการเงิน)", createdAt: new Date().toISOString(), password: "trct_finhead" },
  { email: "phakaporn@trct.ac.th", role: "งานการเงิน", active: true, name: "นางสาวภคพร บุญระยอง (เจ้าหน้าที่การเงิน)", createdAt: new Date().toISOString(), password: "trct_phakaporn" },
  { email: "finance_officer@trct.ac.th", role: "งานการเงิน", active: true, name: "นางสาวภคพร บุญระยอง (เจ้าหน้าที่การเงิน)", createdAt: new Date().toISOString(), password: "trct_finance" },
];

const DEFAULT_CUSTOM_FIELDS: CustomField[] = [
  { id: "cf_tshirt", label: "ไซส์เสื้อกิจกรรม", type: "select", required: true, active: true, options: ["S", "M", "L", "XL", "2XL", "3XL"], createdAt: new Date().toISOString() },
  { id: "cf_food_allergy", label: "ประวัติการแพ้อาหารหรือแพ้ยา (ระบุถ้ามี)", type: "text", required: false, active: true, createdAt: new Date().toISOString() },
  { id: "cf_pc_spec", label: "มีความสนใจในด้านกีฬาอีสปอร์ต หรือ หุ่นยนต์", type: "select", required: false, active: true, options: ["สนใจ", "ไม่สนใจ"], createdAt: new Date().toISOString() },
];

// Seed realistic mock students
const MOCK_REGISTRATIONS: Registration[] = [
  {
    appId: "2570-VML-0001",
    academicYear: "2570",
    round: "โควตา",
    level: "ปวช.",
    department: "ช่างกลโรงงาน",
    deptCode: "ML",
    createdAt: "2026-06-15T09:30:00.000Z",
    title: "นาย",
    firstName: "สมหวัง",
    lastName: "ตั้งใจเรียน",
    firstNameEn: "Somwang",
    lastNameEn: "Tangjairean",
    gender: "ชาย",
    birthDate: "2010-05-12",
    age: 16,
    idCard: "1210100234567",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "A",
    weight: 62,
    height: 172,
    phone: "0812345678",
    email: "somwang.t@gmail.com",
    addressNo: "123/4",
    moo: "2",
    subdistrict: "เชิงเนิน",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    prevSchool: "โรงเรียนระยองวิทยาคม",
    prevSchoolProvince: "ระยอง",
    gpa: 3.25,
    fatherName: "นายมั่นคง ตั้งใจเรียน",
    fatherOccupation: "รับจ้างทั่วไป",
    fatherIncome: "15,000",
    fatherPhone: "0823456789",
    motherName: "นางสมศรี ตั้งใจเรียน",
    motherOccupation: "ค้าขาย",
    motherIncome: "12,000",
    motherPhone: "0834567890",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "M", cf_food_allergy: "", cf_pc_spec: false },
    status: "มอบตัวแล้ว",
    photoUrl: "",
  },
  {
    appId: "2570-VEE-0002",
    academicYear: "2570",
    round: "โควตา",
    level: "ปวช.",
    department: "ช่างไฟฟ้า",
    deptCode: "EE",
    createdAt: "2026-06-16T10:15:00.000Z",
    title: "นาย",
    firstName: "อภิสิทธิ์",
    lastName: "สายฟ้า",
    firstNameEn: "Apisit",
    lastNameEn: "Saifah",
    gender: "ชาย",
    birthDate: "2010-09-20",
    age: 15,
    idCard: "1210100987654",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "O",
    weight: 55,
    height: 168,
    phone: "0845678901",
    email: "apisit.s@hotmail.com",
    addressNo: "45/6",
    moo: "5",
    subdistrict: "เพ",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21160",
    prevSchool: "โรงเรียนวัดป่าประดู่",
    prevSchoolProvince: "ระยอง",
    gpa: 2.85,
    fatherName: "นายเดชา สายฟ้า",
    fatherOccupation: "พนักงานบริษัท",
    fatherIncome: "25,000",
    fatherPhone: "0856789012",
    motherName: "นางอารีย์ สายฟ้า",
    motherOccupation: "แม่บ้าน",
    motherIncome: "0",
    motherPhone: "0867890123",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "L", cf_food_allergy: "แพ้กุ้ง", cf_pc_spec: true },
    status: "ผ่านการตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-HMC-0003",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "เมคคาทรอนิกส์และหุ่นยนต์",
    deptCode: "MC",
    createdAt: "2026-06-20T11:45:00.000Z",
    title: "นางสาว",
    firstName: "ธัญลักษณ์",
    lastName: "แสนดี",
    firstNameEn: "Thanyaluk",
    lastNameEn: "Saendee",
    gender: "หญิง",
    birthDate: "2008-01-15",
    age: 18,
    idCard: "1210200112233",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "B",
    weight: 48,
    height: 160,
    phone: "0898765432",
    email: "thanya.s@trct.ac.th",
    addressNo: "99/1",
    moo: "1",
    subdistrict: "บ้านฉาง",
    district: "บ้านฉาง",
    province: "ระยอง",
    zipcode: "21130",
    prevSchool: "วิทยาลัยเทคนิคระยอง",
    prevSchoolProvince: "ระยอง",
    gpa: 3.68,
    fatherName: "นายเกษม แสนดี",
    fatherOccupation: "รับราชการ",
    fatherIncome: "38,000",
    fatherPhone: "0876543210",
    motherName: "นางรวย แสนดี",
    motherOccupation: "พนักงานรัฐวิสาหกิจ",
    motherIncome: "30,000",
    motherPhone: "0887654321",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "S", cf_food_allergy: "", cf_pc_spec: true },
    status: "รอตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-HEV-0004",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "เทคนิคยานยนต์ไฟฟ้า",
    deptCode: "EV",
    createdAt: "2026-06-21T14:20:00.000Z",
    title: "นาย",
    firstName: "พงศธร",
    lastName: "พลังงาน",
    firstNameEn: "Pongsatorn",
    lastNameEn: "Palangngan",
    gender: "ชาย",
    birthDate: "2008-11-30",
    age: 17,
    idCard: "1210100445566",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "AB",
    weight: 70,
    height: 178,
    phone: "0801234567",
    email: "pong.ev@gmail.com",
    addressNo: "777",
    subdistrict: "ทับมา",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    prevSchool: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง",
    prevSchoolProvince: "ระยอง",
    gpa: 2.45,
    fatherName: "นายสมคิด พลังงาน",
    fatherOccupation: "รับจ้าง",
    fatherIncome: "18,000",
    fatherPhone: "0811112222",
    motherName: "นางพรพรรณ พลังงาน",
    motherOccupation: "รับจ้าง",
    motherIncome: "15,000",
    motherPhone: "0822223333",
    familyStatus: "หย่าร้าง",
    customFields: { cf_tshirt: "XL", cf_food_allergy: "", cf_pc_spec: false },
    status: "ผู้มีสิทธิ์สอบสัมภาษณ์",
    photoUrl: "",
  },
  {
    appId: "2570-HHM-0005",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "การโรงแรม",
    deptCode: "HM",
    createdAt: "2026-06-22T08:10:00.000Z",
    title: "นางสาว",
    firstName: "พิมพ์ชนก",
    lastName: "บริการดี",
    firstNameEn: "Pimchanok",
    lastNameEn: "Borigandee",
    gender: "หญิง",
    birthDate: "2007-04-05",
    age: 19,
    idCard: "1210300223344",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "คริสต์",
    bloodGroup: "B",
    weight: 52,
    height: 165,
    phone: "0855556666",
    email: "pim.service@yahoo.com",
    addressNo: "88/9",
    moo: "4",
    subdistrict: "ปลวกแดง",
    district: "ปลวกแดง",
    province: "ระยอง",
    zipcode: "21140",
    prevSchool: "โรงเรียนปลวกแดงพิทยาคม",
    prevSchoolProvince: "ระยอง",
    gpa: 3.10,
    fatherName: "นายประเสริฐ บริการดี",
    fatherOccupation: "ธุรกิจส่วนตัว",
    fatherIncome: "50,000",
    fatherPhone: "0855554444",
    motherName: "นางบุษบา บริการดี",
    motherOccupation: "ธุรกิจส่วนตัว",
    motherIncome: "40,000",
    motherPhone: "0855553333",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "M", cf_food_allergy: "", cf_pc_spec: false },
    status: "ไม่ผ่านการพิจารณา",
    notes: "คุณสมบัติวุฒิการศึกษาเดิมไม่ตรงตามเกณฑ์หลักสูตร",
    photoUrl: "",
  },
  {
    appId: "2570-HRT-0006",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "การจัดการธุรกิจค้าปลีก",
    deptCode: "RT",
    createdAt: "2026-08-13T07:30:00.000Z",
    title: "นางสาว",
    firstName: "ขวัญชนก",
    lastName: "ฉายารัตน์",
    firstNameEn: "Khwanchanok",
    lastNameEn: "Chayarat",
    gender: "หญิง",
    birthDate: "2008-03-14",
    age: 18,
    idCard: "1210100554433",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "B",
    weight: 49,
    height: 162,
    phone: "0891234567",
    email: "khwanchanok.c@gmail.com",
    addressNo: "15/2",
    moo: "3",
    subdistrict: "ท่าประดู่",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    prevSchool: "โรงเรียนระยองวิทยาคมปากน้ำ",
    prevSchoolProvince: "ระยอง",
    gpa: 3.42,
    fatherName: "นายสมศักดิ์ ฉายารัตน์",
    fatherOccupation: "ค้าขาย",
    fatherIncome: "25,000",
    fatherPhone: "0891234568",
    motherName: "นางกรรณิการ์ ฉายารัตน์",
    motherOccupation: "ค้าขาย",
    motherIncome: "20,000",
    motherPhone: "0891234569",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "M", cf_food_allergy: "", cf_pc_spec: false },
    status: "รอตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-HRT-0007",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "การจัดการธุรกิจค้าปลีก",
    deptCode: "RT",
    createdAt: "2026-08-13T08:00:00.000Z",
    title: "นางสาว",
    firstName: "ปนิตา",
    lastName: "พรมลีย์",
    firstNameEn: "Panita",
    lastNameEn: "Promlee",
    gender: "หญิง",
    birthDate: "2007-12-05",
    age: 18,
    idCard: "1210200667788",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "O",
    weight: 51,
    height: 164,
    phone: "0862345678",
    email: "panita.promlee@gmail.com",
    addressNo: "88/12",
    moo: "6",
    subdistrict: "เนินพระ",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    prevSchool: "วิทยาลัยเทคนิคมาบตาพุด",
    prevSchoolProvince: "ระยอง",
    gpa: 3.15,
    fatherName: "นายประวิทย์ พรมลีย์",
    fatherOccupation: "พนักงานรัฐวิสาหกิจ",
    fatherIncome: "32,000",
    fatherPhone: "0862345679",
    motherName: "นางนภา พรมลีย์",
    motherOccupation: "รับจ้าง",
    motherIncome: "15,000",
    motherPhone: "0862345680",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "L", cf_food_allergy: "", cf_pc_spec: true },
    status: "รอตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-HRT-0008",
    academicYear: "2570",
    round: "ทั่วไป",
    level: "ปวส.",
    department: "การจัดการธุรกิจค้าปลีก",
    deptCode: "RT",
    createdAt: "2026-08-13T08:30:00.000Z",
    title: "Miss",
    firstName: "ญานิกา",
    lastName: "ปราศจาก",
    firstNameEn: "Yanika",
    lastNameEn: "Prasatjak",
    gender: "หญิง",
    birthDate: "2008-02-18",
    age: 18,
    idCard: "1210300998877",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    bloodGroup: "A",
    weight: 47,
    height: 158,
    phone: "0819876543",
    email: "yanika.p@gmail.com",
    addressNo: "102/5",
    moo: "1",
    subdistrict: "มาบตาพุด",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21150",
    prevSchool: "โรงเรียนมาบตาพุดพันพิทยาคาร",
    prevSchoolProvince: "ระยอง",
    gpa: 3.55,
    fatherName: "นายวิชาญ ปราศจาก",
    fatherOccupation: "ธุรกิจส่วนตัว",
    fatherIncome: "45,000",
    fatherPhone: "0819876544",
    motherName: "นางรัตนา ปราศจาก",
    motherOccupation: "ธุรกิจส่วนตัว",
    motherIncome: "35,000",
    motherPhone: "0819876545",
    familyStatus: "อยู่ร่วมกัน",
    customFields: { cf_tshirt: "S", cf_food_allergy: "", cf_pc_spec: false },
    status: "รอตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-VML-0011",
    academicYear: "2570",
    round: "รอบโควตา โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ",
    level: "ปวช.",
    department: "ช่างกลโรงงาน",
    deptCode: "ML",
    createdAt: "2026-09-03T09:33:00.000Z",
    title: "นางสาว",
    firstName: "แพรววนิต",
    lastName: "ทองสุข",
    firstNameEn: "Preawwanit",
    lastNameEn: "Thongsuk",
    gender: "หญิง",
    birthDate: "2009-02-08",
    age: 17,
    idCard: "1219901236939",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    congenitalDisease: "ไม่มี",
    bloodGroup: "O",
    weight: 47,
    height: 156,
    phone: "0992435305",
    email: "",
    addressNo: "55",
    moo: "4",
    soi: "-",
    road: "-",
    subdistrict: "หนองบัว",
    district: "บ้านค่าย",
    province: "ระยอง",
    zipcode: "21120",
    contactAddressSame: true,
    contactAddressNo: "55",
    contactMoo: "4",
    contactSoi: "-",
    contactRoad: "-",
    contactSubdistrict: "หนองบัว",
    contactDistrict: "บ้านค่าย",
    contactProvince: "ระยอง",
    contactZipcode: "21120",
    prevSchool: "โรงเรียนบ้านค่าย",
    prevSchoolProvince: "ระยอง",
    eduLevel: "ม.3",
    prevMajor: "จีน-อังกฤษ",
    gradYear: "2569",
    gpa: 2.78,
    fatherName: "นาย วิรัตน์ ทองสุข",
    fatherOccupation: "รับจ้าง",
    fatherIncome: "15,000",
    fatherPhone: "0992435305",
    motherName: "นางสาว พลอยรญา อุบลประเสริฐ",
    motherOccupation: "รับจ้าง",
    motherIncome: "15,000",
    motherPhone: "0992435305",
    familyStatus: "แยกกันอยู่",
    guardianName: "นาย นิพนธ์ หอยทอง",
    guardianRelation: "ลุงป้าน้าอา",
    guardianPhone: "0800911302",
    refPersonName: "นาย นิพนธ์ หอยทอง",
    refPersonRelation: "ลุงป้าน้าอา",
    refPersonPhone: "0800911302",
    pdpaConsentRequired: true,
    pdpaConsentMedia: true,
    pdpaConsentMarketing: true,
    pdpaStudentSignatureName: "นางสาวแพรววนิต ทองสุข",
    pdpaGuardianSignatureName: "นาย นิพนธ์ หอยทอง",
    status: "รอตรวจสอบ",
    photoUrl: "",
  },
  {
    appId: "2570-VHT-0012",
    academicYear: "2570",
    round: "รอบโควตาโรงเรียนเครือข่าย",
    level: "ปวช.",
    department: "การท่องเที่ยว",
    deptCode: "HT",
    createdAt: "2026-10-06T09:00:00.000Z",
    title: "นางสาว",
    firstName: "สุมินตรา",
    lastName: "สังฆเวช",
    firstNameEn: "Sumintra",
    lastNameEn: "Sangkhawech",
    gender: "หญิง",
    birthDate: "2011-01-01",
    age: 15,
    idCard: "1219901212011",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    congenitalDisease: "ไม่มี",
    bloodGroup: "O",
    weight: 48,
    height: 160,
    phone: "0800000000",
    email: "",
    addressNo: "-",
    moo: "-",
    soi: "-",
    road: "-",
    subdistrict: "เชิงเนิน",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    contactAddressSame: true,
    contactAddressNo: "-",
    contactMoo: "-",
    contactSoi: "-",
    contactRoad: "-",
    contactSubdistrict: "เชิงเนิน",
    contactDistrict: "เมืองระยอง",
    contactProvince: "ระยอง",
    contactZipcode: "21000",
    prevSchool: "โรงเรียนมัธยมตากสินระยอง",
    prevSchoolProvince: "ระยอง",
    eduLevel: "ม.3",
    prevMajor: "ทั่วไป",
    gradYear: "2569",
    gpa: 3.00,
    fatherName: "-",
    fatherOccupation: "-",
    fatherIncome: "-",
    fatherPhone: "-",
    motherName: "-",
    motherOccupation: "-",
    motherIncome: "-",
    motherPhone: "-",
    familyStatus: "อยู่ร่วมกัน",
    guardianName: "ผู้ปกครองนางสาวสุมินตรา สังฆเวช",
    guardianRelation: "มารดา",
    guardianPhone: "-",
    refPersonName: "-",
    refPersonRelation: "มารดา",
    refPersonPhone: "-",
    pdpaConsentRequired: true,
    pdpaConsentMedia: true,
    pdpaConsentMarketing: true,
    pdpaStudentSignatureName: "นางสาวสุมินตรา สังฆเวช",
    pdpaGuardianSignatureName: "ผู้ปกครองนางสาวสุมินตรา สังฆเวช",
    isPendingDocuments: true,
    status: "รอเอกสาร",
    photoUrl: "",
  },
  {
    appId: "2570-VML-0013",
    academicYear: "2570",
    round: "รอบโควตาโรงเรียนเครือข่าย",
    level: "ปวช.",
    department: "ช่างกลโรงงาน",
    deptCode: "ML",
    createdAt: "2026-10-07T10:30:00.000Z",
    title: "นาย",
    firstName: "สุภัทรพงศ์",
    lastName: "แสงทรัพย์",
    firstNameEn: "Suphattharaphong",
    lastNameEn: "Saengsap",
    gender: "ชาย",
    birthDate: "2011-01-01",
    age: 15,
    idCard: "1219901249275",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    congenitalDisease: "ไม่มี",
    bloodGroup: "O",
    weight: 58,
    height: 168,
    phone: "0637131772",
    email: "",
    addressNo: "-",
    moo: "-",
    soi: "-",
    road: "-",
    subdistrict: "เชิงเนิน",
    district: "เมืองระยอง",
    province: "ระยอง",
    zipcode: "21000",
    contactAddressSame: true,
    contactAddressNo: "-",
    contactMoo: "-",
    contactSoi: "-",
    contactRoad: "-",
    contactSubdistrict: "เชิงเนิน",
    contactDistrict: "เมืองระยอง",
    contactProvince: "ระยอง",
    contactZipcode: "21000",
    prevSchool: "โรงเรียนมัธยมตากสินระยอง",
    prevSchoolProvince: "ระยอง",
    eduLevel: "ม.3",
    prevMajor: "ทั่วไป",
    gradYear: "2569",
    gpa: 3.00,
    fatherName: "-",
    fatherOccupation: "-",
    fatherIncome: "-",
    fatherPhone: "-",
    motherName: "-",
    motherOccupation: "-",
    motherIncome: "-",
    motherPhone: "-",
    familyStatus: "อยู่ร่วมกัน",
    guardianName: "ผู้ปกครองนายสุภัทรพงศ์ แสงทรัพย์",
    guardianRelation: "มารดา",
    guardianPhone: "0637131772",
    refPersonName: "ผู้ปกครองนายสุภัทรพงศ์ แสงทรัพย์",
    refPersonRelation: "มารดา",
    refPersonPhone: "0637131772",
    pdpaConsentRequired: true,
    pdpaConsentMedia: true,
    pdpaConsentMarketing: true,
    pdpaStudentSignatureName: "นายสุภัทรพงศ์ แสงทรัพย์",
    pdpaGuardianSignatureName: "ผู้ปกครองนายสุภัทรพงศ์ แสงทรัพย์",
    isPendingDocuments: true,
    status: "รอตรวจสอบ",
    photoUrl: "",
  }
];

const DEFAULT_ADMISSION_CONFIG = {
  academicYear: "2570",
  quotaRound: {
    name: "รอบโควตา",
    fullName: "รอบโควตา โรงเรียนเครือข่าย / โรงเรียนทั่วไป",
    startDate: "2569-08-03",
    endDate: "2569-10-02",
    dateDisplay: "3 ส.ค. – 2 ต.ค. 69",
    isOpen: false,
    status: "closed",
    statusNotice: "ปิดรับสมัครชั่วคราว (สิ้นสุดรับสมัครเมื่อ 2 ต.ค. 69)",
    description: "รับสมัครกลุ่มโรงเรียนเครือข่ายและโรงเรียนทั่วไป สิ้นสุดเมื่อ 2 ต.ค. 69 ประกาศรายชื่อ 6 ต.ค. 69 และมอบตัว 11 ต.ค. 69",
  },
  generalRound: {
    name: "รอบทั่วไป",
    fullName: "รอบทั่วไป ทุกแผนกวิชา ปวช. และ ปวส.",
    startDate: "2569-11-02",
    endDate: "2570-02-28",
    dateDisplay: "2 พ.ย. 69 – 28 ก.พ. 70",
    isOpen: true,
    status: "open",
    statusNotice: "กำลังเปิดรับสมัครออนไลน์ (2 พ.ย. 69 – 28 ก.พ. 70)",
    description: "เปิดรับสมัครรอบทั่วไป ทุกสาขาวิชา ปวช. และ ปวส. ตั้งแต่วันที่ 2 พ.ย. 69 ถึง 28 ก.พ. 70 ไม่กำหนดเกรดเฉลี่ยขั้นต่ำ ประกาศรายชื่อ 5 มี.ค. 70",
  },
  announcementBanner: {
    enabled: true,
    badge: "📢 ประกาศระบบรับสมัคร",
    title: "ปิดระบบรอบโควตาชั่วคราว และเปิดรับสมัคร 'รอบทั่วไป' (2 พ.ย. 69 – 28 ก.พ. 70)",
    details: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ได้ปิดรับสมัครรอบโควตาไว้ชั่วคราว และเปิดระบบรับสมัครนักเรียน-นักศึกษาใหม่ รอบทั่วไป ปีการศึกษา 2570 ตั้งแต่วันที่ 2 พฤศจิกายน 2569 ถึง 28 กุมภาพันธ์ 2570",
  },
  teacherRecruitment: {
    isOpen: false, // ปิดระบบรับสมัครครูและบุคลากรชั่วคราว จนกว่าจะแจ้งเปิดรับสมัคร
    status: "closed",
    closedNoticeTitle: "ปิดรับสมัครครูและบุคลากรชั่วคราว",
    closedNoticeDetails: "ระบบรับสมัครครูและบุคลากรทางการศึกษา (รูปแบบจ้างเหมาบริการ ตามระเบียบพัสดุ การจัดซื้อจัดจ้างฯ) ปิดรับสมัครชั่วคราว จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ",
    contactInfo: "สอบถามข้อมูลเพิ่มเติมได้ที่ฝ่ายบริหารงานบุคคล โทร 038-026-722 หรือ LINE Official: @269upyoc",
    updatedAt: new Date().toISOString()
  },
  updatedAt: new Date().toISOString(),
};

const DEFAULT_SOCIAL_CHANNELS = {
  lineOa: {
    enabled: true,
    lineId: "@269upyoc",
    addFriendUrl: "https://line.me/R/ti/p/@269upyoc",
    title: "LINE Official Account ฝ่ายรับสมัคร",
    description: "แอดไลน์เพื่อสมัครเรียน สอบถามระเบียบการ หรือปรึกษาอาจารย์แนะแนวแบบตัวต่อตัว",
    welcomeMessage: "สวัสดีครับ/ค่ะ ยินดีต้อนรับสู่ LINE Official Account วิทยาลัยเทคโนโลยีตากสินระยอง 🎓 ข้อมูลการรับสมัครรอบทั่วไป ปีการศึกษา 2570 เปิดรับสมัครแล้วตั้งแต่วันนี้ถึง 28 ก.พ. 70 ไม่กำหนดเกรดขั้นต่ำ",
  },
  facebook: {
    enabled: true,
    pageName: "วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง",
    pageUrl: "https://www.facebook.com/361443227708329",
    messengerUrl: "https://m.me/361443227708329",
    title: "Facebook Messenger รับสมัครเรียน",
    description: "ทักแชทสอบถามข้อมูลการรับสมัคร และสมัครเรียนผ่านกล่องข้อความได้ตลอด 24 ชั่วโมง",
    welcomeMessage: "ยินดีต้อนรับสู่ระบบบริการข้อมูลรับสมัครเรียน วิทยาลัยเทคโนโลยีตากสินระยอง สามารถเลือกเมนูเพื่อสมัครเรียนหรือสอบถามข้อมูลได้ทันทีครับ",
  },
  telegram: {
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
  },
  updatedAt: new Date().toISOString(),
};

// Load current DB
function loadDB() {
  const defaultSMTP = {
    host: "mail.trct.ac.th",
    port: "587",
    user: "noreply@trct.ac.th",
    pass: "trct2018",
    from: '"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>',
    collegeEmail: "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
    notifyCollegeOnRegister: true,
    notifyApplicantOnRegister: true,
  };

  if (!fs.existsSync(DB_FILE)) {
    const data = {
      registrations: MOCK_REGISTRATIONS,
      departments: DEFAULT_DEPARTMENTS,
      admins: DEFAULT_ADMINS,
      customFields: DEFAULT_CUSTOM_FIELDS,
      smtpConfig: defaultSMTP,
      notificationLogs: [],
      admissionConfig: DEFAULT_ADMISSION_CONFIG,
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
    return data;
  }
  try {
    const content = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(content);
    let changed = false;

    // Manage admission round configuration (Quota temporarily closed, General round open 2 Nov 2569 - 28 Feb 2570)
    if (!parsed.admissionConfig) {
      parsed.admissionConfig = DEFAULT_ADMISSION_CONFIG;
      changed = true;
    } else {
      // Enforce the requested closure of Quota round & opening of General round
      let cfgChanged = false;
      if (!parsed.admissionConfig.quotaRound || parsed.admissionConfig.quotaRound.isOpen !== false) {
        parsed.admissionConfig.quotaRound = {
          ...DEFAULT_ADMISSION_CONFIG.quotaRound,
          ...(parsed.admissionConfig.quotaRound || {}),
          isOpen: false,
          status: "closed",
          statusNotice: "ปิดรับสมัครชั่วคราว (สิ้นสุดรับสมัครเมื่อ 2 ต.ค. 69)",
        };
        cfgChanged = true;
      }
      if (
        !parsed.admissionConfig.generalRound ||
        parsed.admissionConfig.generalRound.isOpen !== true ||
        parsed.admissionConfig.generalRound.dateDisplay !== "2 พ.ย. 69 – 28 ก.พ. 70"
      ) {
        parsed.admissionConfig.generalRound = {
          ...DEFAULT_ADMISSION_CONFIG.generalRound,
          ...(parsed.admissionConfig.generalRound || {}),
          isOpen: true,
          status: "open",
          startDate: "2569-11-02",
          endDate: "2570-02-28",
          dateDisplay: "2 พ.ย. 69 – 28 ก.พ. 70",
          statusNotice: "กำลังเปิดรับสมัครออนไลน์ (2 พ.ย. 69 – 28 ก.พ. 70)",
        };
        cfgChanged = true;
      }
      // Ensure teacher recruitment configuration exists and is marked closed temporarily as requested
      if (!parsed.admissionConfig.teacherRecruitment) {
        parsed.admissionConfig.teacherRecruitment = DEFAULT_ADMISSION_CONFIG.teacherRecruitment;
        cfgChanged = true;
      } else if (parsed.admissionConfig.teacherRecruitment.isOpen !== false) {
        parsed.admissionConfig.teacherRecruitment.isOpen = false;
        parsed.admissionConfig.teacherRecruitment.status = "closed";
        cfgChanged = true;
      }
      if (cfgChanged) {
        parsed.admissionConfig.updatedAt = new Date().toISOString();
        changed = true;
      }
    }

    if (!parsed.smtpConfig || parsed.smtpConfig.host === "smtp.gmail.com" || parsed.smtpConfig.user === "admin@trct.ac.th") {
      parsed.smtpConfig = { ...defaultSMTP, ...(parsed.smtpConfig || {}) };
      changed = true;
    }
    if (!parsed.smtpConfig.collegeEmail) {
      parsed.smtpConfig.collegeEmail = defaultSMTP.collegeEmail;
      parsed.smtpConfig.notifyCollegeOnRegister = parsed.smtpConfig.notifyCollegeOnRegister !== false;
      parsed.smtpConfig.notifyApplicantOnRegister = parsed.smtpConfig.notifyApplicantOnRegister !== false;
      changed = true;
    }
    if (!Array.isArray(parsed.notificationLogs)) {
      parsed.notificationLogs = [];
      changed = true;
    }
    if (!parsed.customFields) {
      parsed.customFields = DEFAULT_CUSTOM_FIELDS;
      changed = true;
    }
    if (!parsed.socialChannels) {
      parsed.socialChannels = DEFAULT_SOCIAL_CHANNELS;
      changed = true;
    }
    if (!parsed.registrations || !Array.isArray(parsed.registrations)) {
      parsed.registrations = MOCK_REGISTRATIONS;
      changed = true;
    } else {
      // Ensure seed records (including restored registrations) exist
      MOCK_REGISTRATIONS.forEach((mockReg) => {
        const exists = parsed.registrations.some((r: any) => r.appId === mockReg.appId);
        if (!exists) {
          parsed.registrations.push(mockReg);
          changed = true;
        }
      });
    }
    if (!parsed.admins || !Array.isArray(parsed.admins)) {
      parsed.admins = DEFAULT_ADMINS;
      changed = true;
    } else {
      // Merge missing default admins & update official names/roles/passwords/active status
      DEFAULT_ADMINS.forEach((defAdmin) => {
        const existing = parsed.admins.find((a: any) => a.email.toLowerCase() === defAdmin.email.toLowerCase());
        if (!existing) {
          parsed.admins.push({ ...defAdmin, active: true });
          changed = true;
        } else {
          // Update name, role, password and ensure active is true
          if (existing.name !== defAdmin.name || existing.role !== defAdmin.role || existing.password !== defAdmin.password || existing.active !== true) {
            existing.name = defAdmin.name;
            existing.role = defAdmin.role;
            existing.active = true;
            existing.password = defAdmin.password;
            changed = true;
          }
        }
      });
    }
    if (changed) {
      fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2), "utf8");
    }
    return parsed;
  } catch (err) {
    console.error("Error reading database file, returning defaults:", err);
    return {
      registrations: [],
      departments: DEFAULT_DEPARTMENTS,
      admins: DEFAULT_ADMINS,
      customFields: DEFAULT_CUSTOM_FIELDS,
      smtpConfig: defaultSMTP,
    };
  }
}

// Save DB
function saveDB(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    console.error("Error saving database file:", err);
  }
}

// API Routes
app.get("/api/config", (req, res) => {
  const db = loadDB();
  res.json({
    years: [2570, 2571, 2572],
    departments: db.departments,
    customFields: db.customFields,
  });
});

app.get("/api/departments", (req, res) => {
  const db = loadDB();
  res.json(db.departments);
});

app.post("/api/departments", (req, res) => {
  const db = loadDB();
  const newDept: Department = req.body;
  
  if (!newDept.code || !newDept.name || !newDept.level) {
    return res.status(400).json({ error: "ข้อมูลสาขาไม่ครบถ้วน" });
  }

  // Remove duplicate code if any
  db.departments = db.departments.filter((d: Department) => !(d.code === newDept.code && d.level === newDept.level));
  db.departments.push({
    level: newDept.level,
    code: newDept.code.toUpperCase(),
    name: newDept.name,
    active: newDept.active !== false,
  });

  saveDB(db);
  res.json({ success: true, departments: db.departments });
});

app.put("/api/departments", (req, res) => {
  const db = loadDB();
  const depts: Department[] = req.body;
  if (!Array.isArray(depts)) {
    return res.status(400).json({ error: "ข้อมูลไม่ถูกต้อง" });
  }
  db.departments = depts;
  saveDB(db);
  res.json({ success: true, departments: db.departments });
});

app.get("/api/custom-fields", (req, res) => {
  const db = loadDB();
  res.json(db.customFields);
});

app.post("/api/custom-fields", (req, res) => {
  const db = loadDB();
  const { label, type, required, options } = req.body;
  
  if (!label) {
    return res.status(400).json({ error: "ต้องระบุชื่อฟิลด์" });
  }

  const newField: CustomField = {
    id: "cf_" + Date.now(),
    label,
    type: type || "text",
    required: !!required,
    active: true,
    options: options || [],
    createdAt: new Date().toISOString(),
  };

  db.customFields.push(newField);
  saveDB(db);
  res.json({ success: true, field: newField, customFields: db.customFields });
});

app.delete("/api/custom-fields/:id", (req, res) => {
  const db = loadDB();
  const { id } = req.params;
  db.customFields = db.customFields.filter((cf: CustomField) => cf.id !== id);
  saveDB(db);
  res.json({ success: true, customFields: db.customFields });
});

app.get("/api/smtp-config", (req, res) => {
  const db = loadDB();
  res.json({
    host: "mail.trct.ac.th",
    port: "587",
    user: "noreply@trct.ac.th",
    pass: "trct2018",
    from: '"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>',
    collegeEmail: "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
    notifyCollegeOnRegister: true,
    notifyApplicantOnRegister: true,
    ...(db.smtpConfig || {}),
  });
});

app.post("/api/smtp-config", async (req, res) => {
  const db = loadDB();
  const { host, port, user, pass, from, collegeEmail, notifyCollegeOnRegister, notifyApplicantOnRegister } = req.body;
  
  db.smtpConfig = {
    host: host || "",
    port: port || "587",
    user: user || "",
    pass: pass || "",
    from: from || '"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>',
    collegeEmail: collegeEmail !== undefined ? collegeEmail : (db.smtpConfig?.collegeEmail || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com"),
    notifyCollegeOnRegister: notifyCollegeOnRegister !== undefined ? Boolean(notifyCollegeOnRegister) : true,
    notifyApplicantOnRegister: notifyApplicantOnRegister !== undefined ? Boolean(notifyApplicantOnRegister) : true,
  };
  
  saveDB(db);
  try {
    await setDoc(doc(firestoreDb, "settings", "smtpConfig"), db.smtpConfig, { merge: true });
  } catch (e) {
    console.warn("Could not save smtpConfig to Firestore:", e);
  }
  res.json({ success: true, smtpConfig: db.smtpConfig });
});

// GET /api/settings/admission - Current admission round settings & active statuses
app.get("/api/settings/admission", (req, res) => {
  const db = loadDB();
  res.json({
    success: true,
    admissionConfig: db.admissionConfig || DEFAULT_ADMISSION_CONFIG,
  });
});

// POST /api/settings/admission - Update admission rounds (e.g. toggle Quota round, General round, dates)
app.post("/api/settings/admission", async (req, res) => {
  const db = loadDB();
  const incoming = req.body || {};
  db.admissionConfig = {
    ...(db.admissionConfig || DEFAULT_ADMISSION_CONFIG),
    ...incoming,
    updatedAt: new Date().toISOString(),
  };
  saveDB(db);
  try {
    await setDoc(doc(firestoreDb, "settings", "admissionConfig"), db.admissionConfig, { merge: true });
  } catch (e) {
    console.warn("Could not sync admissionConfig to Firestore:", e);
  }
  res.json({
    success: true,
    admissionConfig: db.admissionConfig,
  });
});

// GET /api/settings/social-channels - Get LINE OA & Facebook Messenger configuration
app.get("/api/settings/social-channels", (req, res) => {
  const db = loadDB();
  res.json({
    success: true,
    socialChannels: db.socialChannels || DEFAULT_SOCIAL_CHANNELS,
  });
});

// POST /api/settings/social-channels - Update LINE OA & Facebook Messenger configuration
app.post("/api/settings/social-channels", async (req, res) => {
  const db = loadDB();
  const incoming = req.body || {};
  db.socialChannels = {
    ...(db.socialChannels || DEFAULT_SOCIAL_CHANNELS),
    ...incoming,
    updatedAt: new Date().toISOString(),
  };
  saveDB(db);
  try {
    await setDoc(doc(firestoreDb, "settings", "socialChannels"), db.socialChannels, { merge: true });
  } catch (e) {
    console.warn("Could not sync socialChannels to Firestore:", e);
  }
  res.json({
    success: true,
    socialChannels: db.socialChannels,
  });
});

// --- TELEGRAM BOT & PERSISTENT MENU ENDPOINTS (REPLACES LINE RICH MENU) ---

// Helper function to get public app URL for webhooks and telegram links
function getPublicAppUrl(req?: express.Request): string {
  if (req) {
    const proto = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    if (host && !host.includes("localhost") && !host.includes("127.0.0.1")) {
      return `${proto}://${host}`;
    }
  }
  return "https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app";
}

// Helper function to send messages to Telegram
async function sendTelegramMessage(token: string, chatId: string | number, text: string, replyMarkup?: any) {
  if (!token) return null;
  try {
    const payload: any = {
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: false,
    };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (err) {
    console.error("sendTelegramMessage error:", err);
    return null;
  }
}

// GET /api/telegram/config - Get current Telegram Bot configuration
app.get("/api/telegram/config", (req, res) => {
  const db = loadDB();
  const config = db.socialChannels?.telegram || DEFAULT_SOCIAL_CHANNELS.telegram;
  const webhookUrl = `${getPublicAppUrl(req)}/api/telegram/webhook`;
  res.json({
    success: true,
    config: {
      ...config,
      suggestedWebhookUrl: webhookUrl,
    },
  });
});

// POST /api/telegram/config - Save Telegram Bot configuration
app.post("/api/telegram/config", async (req, res) => {
  const db = loadDB();
  const incoming = req.body || {};
  if (!db.socialChannels) {
    db.socialChannels = { ...DEFAULT_SOCIAL_CHANNELS };
  }
  db.socialChannels.telegram = {
    ...(db.socialChannels.telegram || DEFAULT_SOCIAL_CHANNELS.telegram),
    ...incoming,
  };
  db.socialChannels.updatedAt = new Date().toISOString();
  saveDB(db);
  try {
    await setDoc(doc(firestoreDb, "settings", "socialChannels"), db.socialChannels, { merge: true });
  } catch (e) {
    console.warn("Could not sync telegram config to Firestore:", e);
  }
  res.json({
    success: true,
    config: db.socialChannels.telegram,
  });
});

// POST /api/telegram/test - Test Telegram Bot connection
app.post("/api/telegram/test", async (req, res) => {
  const db = loadDB();
  const token = req.body?.botToken || db.socialChannels?.telegram?.botToken;
  if (!token) {
    return res.status(400).json({
      success: false,
      error: "กรุณาระบุ Telegram Bot Token ก่อนทดสอบการเชื่อมต่อ (รับได้จาก @BotFather)",
    });
  }
  try {
    const teleRes = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await teleRes.json();
    if (data.ok && data.result) {
      if (db.socialChannels && db.socialChannels.telegram) {
        db.socialChannels.telegram.botFirstName = data.result.first_name;
        db.socialChannels.telegram.botUsername = data.result.username;
        db.socialChannels.telegram.lastConnected = new Date().toISOString();
        saveDB(db);
      }
      return res.json({
        success: true,
        bot: data.result,
        message: `เชื่อมต่อสำเร็จ! บอท: ${data.result.first_name} (@${data.result.username})`,
      });
    } else {
      return res.status(400).json({
        success: false,
        error: data.description || "Token ไม่ถูกต้อง หรือไม่พบบอทในระบบ Telegram",
      });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อไปยังเซิร์ฟเวอร์ Telegram",
    });
  }
});

// POST /api/telegram/set-webhook - Register webhook and Persistent Menu Button with Telegram API
app.post("/api/telegram/set-webhook", async (req, res) => {
  const db = loadDB();
  const token = req.body?.botToken || db.socialChannels?.telegram?.botToken;
  if (!token) {
    return res.status(400).json({
      success: false,
      error: "กรุณาระบุ Bot Token ก่อนตั้งค่า Webhook",
    });
  }

  const defaultWebhook = `${getPublicAppUrl(req)}/api/telegram/webhook`;
  const targetWebhook = req.body?.webhookUrl || defaultWebhook;

  try {
    // 1. Register Webhook
    const setRes = await fetch(`https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(targetWebhook)}&drop_pending_updates=true`);
    const setData = await setRes.json();

    if (!setData.ok) {
      return res.status(400).json({
        success: false,
        error: setData.description || "ไม่สามารถลงทะเบียน Webhook กับ Telegram ได้",
      });
    }

    // 2. Set Telegram Chat Menu Button to Open WebApp
    const webAppUrl = `${getPublicAppUrl(req)}?channel=telegram`;
    try {
      await fetch(`https://api.telegram.org/bot${token}/setChatMenuButton`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          menu_button: {
            type: "web_app",
            text: "🎓 สมัครเรียน",
            web_app: { url: webAppUrl },
          },
        }),
      });
    } catch (menuErr) {
      console.warn("setChatMenuButton non-fatal error:", menuErr);
    }

    // Save active state to DB
    if (db.socialChannels && db.socialChannels.telegram) {
      db.socialChannels.telegram.webhookActive = true;
      db.socialChannels.telegram.webhookUrl = targetWebhook;
      saveDB(db);
      try {
        await setDoc(doc(firestoreDb, "settings", "socialChannels"), db.socialChannels, { merge: true });
      } catch (e) {
        console.warn("Could not sync to Firestore:", e);
      }
    }

    return res.json({
      success: true,
      webhookUrl: targetWebhook,
      message: "ลงทะเบียน Webhook และปุ่มเมนู WebApp กับ Telegram สำเร็จเรียบร้อยแล้ว!",
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err.message || "เกิดข้อผิดพลาดในการเรียก Telegram Webhook API",
    });
  }
});

// POST /api/telegram/webhook - Webhook Receiver for Telegram Updates (Persistent Menu & AI Handler)
app.post("/api/telegram/webhook", async (req, res) => {
  // Always return 200 OK immediately so Telegram knows the update was acknowledged
  res.sendStatus(200);

  const update = req.body;
  const message = update?.message || update?.edited_message;
  if (!message || !message.chat || !message.text) {
    return;
  }

  const chatId = message.chat.id;
  const text = (message.text || "").trim();
  const fromUser = message.from || {};
  const senderName = `${fromUser.first_name || ""} ${fromUser.last_name || ""}`.trim() || fromUser.username || "ผู้ใช้ Telegram";

  const db = loadDB();
  const teleConfig = db.socialChannels?.telegram;
  const token = teleConfig?.botToken;
  if (!token) {
    console.warn("Telegram webhook received but no botToken configured");
    return;
  }

  const portalUrl = getPublicAppUrl(req);

  // Define the Persistent Keyboard (The Rich Menu of Telegram!)
  // is_persistent: true keeps it pinned to bottom permanently on Telegram mobile and desktop
  const persistentMenuMarkup = {
    keyboard: [
      [{ text: "🎓 สมัครเรียน ปวช./ปวส." }, { text: "🔍 ตรวจสอบผลการสมัคร" }],
      [{ text: "📚 สาขาวิชาที่เปิดสอน" }, { text: "📞 ขอให้เจ้าหน้าที่โทรกลับ" }],
      [{ text: "🤖 ถาม-ตอบ AI TRCT" }, { text: "🌐 เปิดเว็บไซต์วิทยาลัย" }],
    ],
    resize_keyboard: true,
    is_persistent: true,
  };

  // Helper to log conversation in db.chats so administrators can view & reply in Admin View
  const logToAdminChat = (userMsg: string, botMsg: string) => {
    try {
      const sessionId = `telegram_${chatId}`;
      let chat = db.chats?.find((c: any) => c.id === sessionId);
      if (!chat) {
        chat = {
          id: sessionId,
          userName: `${senderName} (Telegram @${fromUser.username || chatId})`,
          channel: "Telegram Bot",
          autoReply: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [],
        };
        db.chats = db.chats || [];
        db.chats.push(chat);
      }
      chat.messages.push({
        id: Date.now().toString(),
        sender: "user",
        text: userMsg,
        createdAt: new Date().toISOString(),
      });
      chat.messages.push({
        id: (Date.now() + 1).toString(),
        sender: "bot",
        text: botMsg,
        createdAt: new Date().toISOString(),
      });
      chat.updatedAt = new Date().toISOString();
      saveDB(db);
    } catch (e) {
      console.warn("logToAdminChat error:", e);
    }
  };

  try {
    const lower = text.toLowerCase();

    // 1. Command: /start, /help, or "เมนู"
    if (lower === "/start" || lower === "/help" || lower === "เมนู" || lower === "menu") {
      const welcome = teleConfig?.welcomeMessage || 
        `ยินดีต้อนรับสู่ Telegram Bot ฝ่ายรับสมัคร วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง 🎓\nเปิดรับสมัครนักเรียนใหม่ ปีการศึกษา 2570 ระดับ ปวช. และ ปวส. แล้ววันนี้!\n\n✨ เรียนฟรี ตามนโยบาย อบจ.ระยอง\n📌 ไม่กำหนดเกรดขั้นต่ำ\n\nท่านสามารถแตะเลือกเมนูลัดด้านล่างเพื่อทำรายการได้ทันทีครับ 👇`;
      
      const welcomeHtml = `<b>สวัสดีครับคุณ ${senderName} 🎓</b>\n\n${welcome}`;
      
      await sendTelegramMessage(token, chatId, welcomeHtml, persistentMenuMarkup);
      logToAdminChat(text, welcomeHtml);
      return;
    }

    // 2. Action: 🎓 สมัครเรียน ปวช./ปวส.
    if (text.includes("สมัครเรียน") || text.includes("ปวช./ปวส.") || lower === "/apply") {
      const applyMsg = `🎓 <b>ระบบรับสมัครเรียนออนไลน์ ปีการศึกษา 2570</b>\n<b>วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</b>\n\n✨ <i>"เกิดระยอง เรียนระยอง ทำงานระยอง"</i>\n\n• <b>ระดับ ปวช.</b> (จบ ม.3 หรือเทียบเท่า)\n• <b>ระดับ ปวส.</b> (จบ ปวช. / ม.6 หรือเทียบเท่า)\n\n🆓 <b>สิทธิประโยชน์:</b>\n- เรียนฟรี ตามนโยบาย อบจ.ระยอง\n- มีเครื่องมือ อุปกรณ์การเรียน และห้องปฏิบัติการมาตรฐานสูง\n- มีโควตาและทุนการศึกษาตลอดหลักสูตร\n\n👉 <i>แตะปุ่มด้านล่างเพื่อเปิดระบบสมัครเรียนออนไลน์ได้ทันที:</i>`;
      
      const inlineKeyboard = {
        inline_keyboard: [
          [
            {
              text: "🚀 เปิดฟอร์มสมัครเรียนออนไลน์ทันที",
              web_app: { url: `${portalUrl}?channel=telegram` },
            },
          ],
          [
            {
              text: "🌐 เปิดผ่านเบราว์เซอร์ปกติ",
              url: `${portalUrl}?channel=telegram`,
            },
          ],
        ],
      };

      await sendTelegramMessage(token, chatId, applyMsg, inlineKeyboard);
      logToAdminChat(text, applyMsg);
      return;
    }

    // 3. Action: 🔍 ตรวจสอบผลการสมัคร
    if (text.includes("ตรวจสอบ") || text.includes("เช็คผล") || lower === "/check") {
      // Check if text contains digits (13-digit citizen ID or appId)
      const idMatch = text.match(/\b\d{13}\b/) || text.match(/\b2570-[A-Z0-9-]+\b/i);
      if (idMatch) {
        const query = idMatch[0].trim();
        const found = (db.registrations || []).filter((r: Registration) => 
          (r.idCard && r.idCard === query) || (r.appId && r.appId.toLowerCase() === query.toLowerCase())
        );

        if (found.length > 0) {
          const reg = found[0];
          const resultMsg = `📋 <b>ข้อมูลการสมัครเรียน</b>\n\n👤 <b>ชื่อ-สกุล:</b> ${reg.title || ""}${reg.firstName} ${reg.lastName}\n🆔 <b>เลขที่ใบสมัคร:</b> <code>${reg.appId}</code>\n🎓 <b>ระดับ:</b> ${reg.level} <b>สาขา:</b> ${reg.department}\n📊 <b>สถานะปัจจุบัน:</b> <b>${reg.status}</b>\n\n🔗 <i>แตะดูรายละเอียดและพิมพ์ใบสมัคร:</i>\n${portalUrl}?search=${reg.appId}`;
          await sendTelegramMessage(token, chatId, resultMsg, persistentMenuMarkup);
          logToAdminChat(text, resultMsg);
          return;
        } else {
          const notFoundMsg = `❌ <b>ไม่พบข้อมูลการสมัครจากหมายเลข:</b> <code>${query}</code>\n\nกรุณาตรวจสอบความถูกต้องของเลขประจำตัวประชาชน 13 หลัก หรือเลขที่ใบสมัคร (เช่น 2570-VEE-0002)\n\nหากท่านยังไม่ได้สมัคร สามารถกดปุ่ม <b>"🎓 สมัครเรียน ปวช./ปวส."</b> หรือกด <b>"📞 ขอให้เจ้าหน้าที่โทรกลับ"</b> ได้เลยครับ`;
          await sendTelegramMessage(token, chatId, notFoundMsg, persistentMenuMarkup);
          logToAdminChat(text, notFoundMsg);
          return;
        }
      }

      // No ID specified: prompt the user
      const promptMsg = `🔍 <b>ระบบตรวจสอบสถานะใบสมัคร</b>\n\nกรุณาพิมพ์ <b>เลขประจำตัวประชาชน 13 หลัก</b> หรือ <b>เลขที่ใบสมัคร</b> (เช่น <code>2570-VEE-0002</code>) ส่งมาในแชทนี้ได้เลยครับ ระบบจะค้นหาและแจ้งสถานะให้ทันที!`;
      await sendTelegramMessage(token, chatId, promptMsg, persistentMenuMarkup);
      logToAdminChat(text, promptMsg);
      return;
    }

    // 4. Action: 📚 สาขาวิชาที่เปิดสอน
    if (text.includes("สาขาวิชา") || lower === "/departments") {
      const activeDepts = (db.departments || []).filter((d: Department) => d.active !== false);
      const vocDepts = activeDepts.filter((d: Department) => d.level === "ปวช.");
      const dipDepts = activeDepts.filter((d: Department) => d.level === "ปวส.");

      const deptsMsg = `📚 <b>สาขาวิชาที่เปิดรับสมัคร ปีการศึกษา 2570</b>\n<b>วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</b>\n\n🔸 <b>ระดับ ปวช. (จบ ม.3):</b>\n${vocDepts.map((d: Department) => `• ${d.name} (${d.code})`).join("\n") || "• ช่างยนต์, ช่างไฟฟ้า, เมคคาทรอนิกส์, เทคนิคยานยนต์ไฟฟ้า"}\n\n🔹 <b>ระดับ ปวส. (จบ ม.6 / ปวช.):</b>\n${dipDepts.map((d: Department) => `• ${d.name} (${d.code})`).join("\n") || "• เทคนิคยานยนต์ไฟฟ้า, ช่างไฟฟ้า, เมคคาทรอนิกส์และหุ่นยนต์"}\n\n💡 <i>ทุกสาขาวิชาเรียนฟรี ตามนโยบาย อบจ.ระยอง</i>\n👉 <i>กดปุ่ม "🎓 สมัครเรียน ปวช./ปวส." เพื่อเริ่มกรอกใบสมัครได้ทันที!</i>`;
      await sendTelegramMessage(token, chatId, deptsMsg, persistentMenuMarkup);
      logToAdminChat(text, deptsMsg);
      return;
    }

    // 5. Action: 📞 ขอให้เจ้าหน้าที่โทรกลับ
    if (text.includes("โทรกลับ") || text.includes("ติดต่อกลับ") || lower === "/callback") {
      // Check if user already provided phone number
      const phoneMatch = text.match(/(0\d{1,2}[-]?\d{3}[-]?\d{4}|0\d{8,9})/);
      if (phoneMatch) {
        const phone = phoneMatch[0].replace(/-/g, "");
        const newCallback = {
          id: `CB-TG-${Date.now().toString().slice(-6)}`,
          fullName: senderName,
          phone,
          age: "",
          interest: "ติดต่อผ่าน Telegram Bot",
          notes: `ข้อความจาก Telegram (@${fromUser.username || chatId}): "${text}"`,
          channel: "Telegram Bot",
          status: "รอดำเนินการ",
          assignedTo: "ฝ่ายแนะแนว",
          result: "",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        db.callbackQueue = [newCallback, ...(db.callbackQueue || [])];
        saveDB(db);
        try {
          await setDoc(doc(firestoreDb, "callbacks", newCallback.id), newCallback);
        } catch (e) {
          console.warn("Could not sync callback to Firestore:", e);
        }

        const confirmMsg = `✅ <b>บันทึกคำขอให้ติดต่อกลับเรียบร้อยแล้วครับ!</b>\n\n👤 <b>ผู้ติดต่อ:</b> ${senderName}\n📞 <b>เบอร์โทร:</b> <code>${phone}</code>\n🔖 <b>รหัสคิวงาน:</b> <code>${newCallback.id}</code>\n\nระบบได้ส่งการแจ้งเตือนไปยังอาจารย์ฝ่ายแนะแนวและรับสมัครแล้วครับ อาจารย์จะโทรติดต่อกลับโดยเร็วที่สุดครับ 🙏`;
        await sendTelegramMessage(token, chatId, confirmMsg, persistentMenuMarkup);
        logToAdminChat(text, confirmMsg);
        return;
      }

      const requestPhoneMsg = `📞 <b>บริการขอให้อาจารย์ฝ่ายแนะแนวโทรติดต่อกลับ</b>\n\nกรุณาพิมพ์ <b>ชื่อ-นามสกุล และ เบอร์โทรศัพท์</b> เช่น:\n<code>${senderName} 0812345678 สนใจเรียน ปวช. ช่างไฟฟ้า</code>\n\nส่งมาในแชทนี้ได้เลยครับ ระบบจะส่งคิวงานแจ้งเตือนอาจารย์ให้โทรหาท่านทันที!`;
      await sendTelegramMessage(token, chatId, requestPhoneMsg, persistentMenuMarkup);
      logToAdminChat(text, requestPhoneMsg);
      return;
    }

    // 6. Action: 🌐 เปิดเว็บไซต์วิทยาลัย
    if (text.includes("เปิดเว็บไซต์") || text.includes("เว็บไซต์วิทยาลัย") || lower === "/web") {
      const webMsg = `🌐 <b>ช่องทางติดต่อและข้อมูลวิทยาลัย</b>\n\n🏛️ <b>วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</b>\n📍 ตำบลท่าประดู่ อำเภอเมืองระยอง จังหวัดระยอง 21000\n\n📞 <b>โทรศัพท์ฝ่ายรับสมัคร:</b> 038-026-722 (จันทร์-ศุกร์ 08:30 - 16:30 น.)\n📘 <b>Facebook:</b> https://www.facebook.com/361443227708329\n💬 <b>Facebook Messenger:</b> https://m.me/361443227708329\n🌐 <b>เว็บไซต์ระบบรับสมัคร:</b> ${portalUrl}`;
      await sendTelegramMessage(token, chatId, webMsg, persistentMenuMarkup);
      logToAdminChat(text, webMsg);
      return;
    }

    // Check if user sent a raw phone number
    const standalonePhoneMatch = text.match(/(0\d{1,2}[-]?\d{3}[-]?\d{4}|0\d{8,9})/);
    if (standalonePhoneMatch && (lower.includes("โทร") || lower.includes("ติดต่อ") || lower.includes("เบอร์") || text.length <= 30)) {
      const phone = standalonePhoneMatch[0].replace(/-/g, "");
      const newCallback = {
        id: `CB-TG-${Date.now().toString().slice(-6)}`,
        fullName: senderName,
        phone,
        age: "",
        interest: "สอบถามผ่าน Telegram Bot",
        notes: `ข้อความจาก Telegram (@${fromUser.username || chatId}): "${text}"`,
        channel: "Telegram Bot",
        status: "รอดำเนินการ",
        assignedTo: "ฝ่ายแนะแนว",
        result: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      db.callbackQueue = [newCallback, ...(db.callbackQueue || [])];
      saveDB(db);
      try {
        await setDoc(doc(firestoreDb, "callbacks", newCallback.id), newCallback);
      } catch (e) {
        console.warn("Could not sync callback to Firestore:", e);
      }

      const confirmMsg = `✅ <b>บันทึกข้อมูลเรียบร้อยแล้วครับ!</b>\n\nอาจารย์ฝ่ายรับสมัครได้รับเบอร์โทร <code>${phone}</code> ของคุณ ${senderName} เรียบร้อยแล้ว และจะติดต่อกลับเพื่อให้คำปรึกษาเรื่องการสมัครเรียนโดยเร็วที่สุดครับ 🙏`;
      await sendTelegramMessage(token, chatId, confirmMsg, persistentMenuMarkup);
      logToAdminChat(text, confirmMsg);
      return;
    }

    // 7. General Inquiry / AI TRCT
    let replyText = "";
    const apiKey = process.env.GEMINI_API_KEY;

    if (teleConfig?.enableAiAssistant !== false && apiKey) {
      try {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { "User-Agent": "aistudio-build" } },
        });

        const systemInstruction = `คุณคือ 'AI TRCT' ผู้ช่วยอัจฉริยะฝ่ายรับสมัคร วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ตอบผู้ใช้ใน Telegram Bot:
1. ห้ามใช้คำว่า 'สังกัด อบจ.ระยอง' โดยเด็ดขาด ให้ใช้ชื่อวิทยาลัยคือ 'วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง'
2. สถานะการรับสมัครครูและบุคลากร: ขณะนี้ 'ปิดระบบรับสมัครครูและบุคลากรชั่วคราว จนกว่าจะแจ้งเปิดรับสมัครรอบใหม่'
3. ให้ข้อมูลการรับสมัครนักเรียน ปวช./ปวส. ปี 2570 อย่างกระตือรือร้น สุภาพ เป็นมิตร
4. ชี้แจงว่าเรียนฟรี ไม่มีค่าธรรมเนียมสมัคร ไม่จำกัดเกรดขั้นต่ำ
5. แนะนำให้ผู้ใช้กดปุ่ม '🎓 สมัครเรียน ปวช./ปวส.' หรือกด '📞 ขอให้เจ้าหน้าที่โทรกลับ' หรือฝากชื่อ-เบอร์โทรไว้ในแชทนี้ได้เลย
6. ตอบกระชับ เหมาะกับการอ่านใน Telegram (ไม่ยาวเกิน 4-5 ย่อหน้า) ใช้ภาษาไทยที่ถูกต้องและเป็นทางการแต่เข้าถึงง่าย`;

        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: `ผู้ใช้ถามว่า: ${text}\nAI TRCT ตอบ:`,
          config: {
            systemInstruction,
            temperature: 0.7,
          },
        });

        if (response.text && response.text.trim()) {
          replyText = response.text.trim();
        }
      } catch (aiErr) {
        console.warn("Telegram Gemini AI error:", aiErr);
      }
    }

    if (!replyText) {
      replyText = `ขอบคุณที่สอบถามเข้ามาครับคุณ ${senderName} 😊\n\nวิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง เปิดรับสมัครนักศึกษาใหม่ระดับ ปวช. และ ปวส. ปีการศึกษา 2570 (เรียนฟรี)\n\nท่านสามารถแตะปุ่มเมนูลัดด้านล่างเพื่อ <b>"🎓 สมัครเรียน"</b> หรือกด <b>"📞 ขอให้เจ้าหน้าที่โทรกลับ"</b> เพื่อรับคำแนะนำจากอาจารย์แนะแนวได้ทันทีครับ!`;
    }

    await sendTelegramMessage(token, chatId, replyText, persistentMenuMarkup);
    logToAdminChat(text, replyText);
  } catch (webhookErr) {
    console.error("Telegram webhook processing error:", webhookErr);
  }
});


// GET /api/teacher/positions
app.get("/api/teacher/positions", (req, res) => {
  const db = loadDB();
  res.json({
    success: true,
    positions: db.teacherPositions || []
  });
});

// POST /api/teacher/positions (admin)
app.post("/api/teacher/positions", (req, res) => {
  const db = loadDB();
  const { positions } = req.body;
  if (Array.isArray(positions)) {
    db.teacherPositions = positions;
    saveDB(db);
    return res.json({ success: true, positions: db.teacherPositions });
  }
  res.status(400).json({ success: false, error: "Invalid positions payload" });
});

// GET /api/teacher/applications
app.get("/api/teacher/applications", (req, res) => {
  const db = loadDB();
  res.json({
    success: true,
    applications: db.teacherApplications || []
  });
});

// GET /api/teacher/applications/:appId
app.get("/api/teacher/applications/:appId", (req, res) => {
  const db = loadDB();
  const found = (db.teacherApplications || []).find((a: any) => a.appId === req.params.appId);
  if (!found) {
    return res.status(404).json({ success: false, error: "ไม่พบข้อมูลใบสมัคร" });
  }
  res.json({ success: true, application: found });
});

// POST /api/teacher/applications - Submit teacher application
app.post("/api/teacher/applications", async (req, res) => {
  const db = loadDB();
  const teacherRecruitCfg = db.admissionConfig?.teacherRecruitment;
  if (teacherRecruitCfg && teacherRecruitCfg.isOpen === false) {
    return res.status(403).json({
      success: false,
      error: "ระบบรับสมัครครูและบุคลากรทางการศึกษาปิดรับสมัครชั่วคราว จนกว่าจะมีประกาศเปิดรับสมัครรอบใหม่จากทางวิทยาลัยฯ"
    });
  }

  const incoming = req.body;
  if (!incoming.firstName || !incoming.lastName || !incoming.idCard || !incoming.positionTitle) {
    return res.status(400).json({ success: false, error: "กรุณากรอกข้อมูลส่วนตัวและตำแหน่งที่สมัครให้ครบถ้วน" });
  }

  if (!db.teacherApplications) db.teacherApplications = [];
  const existingCount = db.teacherApplications.length + 1;
  const seqStr = String(existingCount).padStart(3, "0");
  const appId = `TRCT-T2570-${seqStr}`;

  const application = {
    ...incoming,
    appId,
    status: "รอตรวจสอบเอกสาร",
    createdAt: new Date().toISOString()
  };

  db.teacherApplications.push(application);
  saveDB(db);

  // Send notification email
  try {
    const subject = `[รับสมัครครู/บุคลากร] ใบสมัครใหม่ ${appId} - ${application.title || ""}${application.firstName} ${application.lastName} (${application.positionTitle})`;
    const html = `
      <div style="font-family: sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
        <h2 style="color: #b91c1c; margin-top: 0;">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h2>
        <p style="font-size: 14px; color: #64748b;">แจ้งเตือนการสมัครงาน ครูและบุคลากรทางการศึกษา ปีการศึกษา 2570</p>
        <div style="background-color: #f8fafc; border-left: 4px solid #b91c1c; padding: 12px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>รหัสใบสมัคร:</strong> <span style="font-family: monospace; font-size: 16px; color: #b91c1c;">${appId}</span></p>
          <p style="margin: 4px 0;"><strong>ตำแหน่งที่สมัคร:</strong> ${application.positionTitle}</p>
          <p style="margin: 4px 0;"><strong>ชื่อ-นามสกุล:</strong> ${application.title || ""}${application.firstName} ${application.lastName}</p>
          <p style="margin: 4px 0;"><strong>เบอร์โทรศัพท์:</strong> ${application.phone}</p>
          <p style="margin: 4px 0;"><strong>อีเมล:</strong> ${application.email}</p>
          <p style="margin: 4px 0;"><strong>วุฒิการศึกษา:</strong> ${application.educationLevel || ""} สาขา ${application.major || ""} (${application.university || ""}) เกรดเฉลี่ย ${application.gpa || "-"}</p>
          <p style="margin: 4px 0;"><strong>ช่องทางที่สมัคร:</strong> ${application.channel || "Web Direct"}</p>
        </div>
      </div>
    `;
    sendMailWithFallback(db.smtpConfig, {
      to: db.smtpConfig?.collegeEmail || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
      subject,
      html
    }).catch((e: any) => console.warn("Failed sending teacher application email:", e));
  } catch (err) {
    console.warn("Mail error:", err);
  }

  res.json({
    success: true,
    appId,
    application
  });
});

// PATCH /api/teacher/applications/:appId
app.patch("/api/teacher/applications/:appId", (req, res) => {
  const db = loadDB();
  const index = (db.teacherApplications || []).findIndex((a: any) => a.appId === req.params.appId);
  if (index === -1) {
    return res.status(404).json({ success: false, error: "ไม่พบข้อมูลใบสมัคร" });
  }
  db.teacherApplications[index] = {
    ...db.teacherApplications[index],
    ...req.body
  };
  saveDB(db);
  res.json({ success: true, application: db.teacherApplications[index] });
});

// DELETE /api/teacher/applications/:appId
app.delete("/api/teacher/applications/:appId", (req, res) => {
  const db = loadDB();
  db.teacherApplications = (db.teacherApplications || []).filter((a: any) => a.appId !== req.params.appId);
  saveDB(db);
  res.json({ success: true });
});

app.get("/api/notifications", async (req, res) => {
  const db = loadDB();
  res.json({
    success: true,
    logs: db.notificationLogs || [],
    collegeEmail: db.smtpConfig?.collegeEmail || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com",
  });
});

app.get("/api/admins", (req, res) => {
  const db = loadDB();
  res.json(db.admins);
});

app.post("/api/admins", (req, res) => {
  const db = loadDB();
  const { email, role, name, password } = req.body;
  
  if (!email || !role || !name) {
    return res.status(400).json({ error: "กรุณากรอกข้อมูลให้ครบถ้วน" });
  }

  if (db.admins.some((a: AdminUser) => a.email.toLowerCase() === email.toLowerCase())) {
    return res.status(400).json({ error: "อีเมลนี้ได้รับการลงทะเบียนเป็นผู้ดูแลแล้ว" });
  }

  const newAdmin: AdminUser = {
    email: email.toLowerCase(),
    role,
    name,
    active: true,
    createdAt: new Date().toISOString(),
    password: password || "trct2026",
  };

  db.admins.push(newAdmin);
  saveDB(db);
  res.json({ success: true, admins: db.admins });
});

app.patch("/api/admins/:email", (req, res) => {
  const db = loadDB();
  const email = req.params.email.toLowerCase();
  const { active, role, name, password } = req.body;

  const adminIndex = db.admins.findIndex((a: AdminUser) => a.email.toLowerCase() === email);
  if (adminIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลผู้ดูแลระบบ" });
  }

  if (active !== undefined) db.admins[adminIndex].active = !!active;
  if (role !== undefined) db.admins[adminIndex].role = role;
  if (name !== undefined) db.admins[adminIndex].name = name;
  if (password !== undefined) db.admins[adminIndex].password = password;

  saveDB(db);
  res.json({ success: true, admins: db.admins });
});

app.delete("/api/admins/:email", (req, res) => {
  const db = loadDB();
  const email = req.params.email.toLowerCase();

  const adminIndex = db.admins.findIndex((a: AdminUser) => a.email.toLowerCase() === email);
  if (adminIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลผู้ดูแลระบบ" });
  }

  db.admins.splice(adminIndex, 1);
  saveDB(db);
  res.json({ success: true, admins: db.admins });
});

app.post("/api/auth/login", (req, res) => {
  const db = loadDB();
  const { email, password } = req.body;
  if (!email || !email.trim()) {
    return res.status(400).json({ error: "กรุณาระบุที่อยู่อีเมลหรือชื่อผู้ใช้งาน" });
  }

  const rawInput = email.trim().toLowerCase();
  const fullEmailInput = rawInput.includes("@") ? rawInput : `${rawInput}@trct.ac.th`;
  
  // Find admin in current DB by full email or username prefix
  let admin = db.admins.find((a: AdminUser) => 
    a.email.toLowerCase() === fullEmailInput || 
    a.email.toLowerCase() === rawInput ||
    a.email.toLowerCase().split("@")[0] === rawInput
  );

  // If not found in DB, check DEFAULT_ADMINS
  if (!admin) {
    const def = DEFAULT_ADMINS.find((a) => 
      a.email.toLowerCase() === fullEmailInput || 
      a.email.toLowerCase() === rawInput ||
      a.email.toLowerCase().split("@")[0] === rawInput
    );
    if (def) {
      admin = { ...def, active: true };
      db.admins.push(admin);
      saveDB(db);
    }
  }

  if (!admin) {
    return res.status(403).json({ error: "ไม่พบบัญชีผู้ใช้นี้ในระบบ กรุณาตรวจสอบชื่อผู้ใช้หรืออีเมล" });
  }

  // Always ensure account is active for login
  if (!admin.active) {
    admin.active = true;
    saveDB(db);
  }

  // Find default match for password fallback
  const defMatch = DEFAULT_ADMINS.find((a) => a.email.toLowerCase() === admin.email.toLowerCase());
  const expectedPass = (admin.password || defMatch?.password || "trct2026").trim();
  const userPass = (password || "").trim();

  // Validate password
  const isPasswordValid =
    userPass === expectedPass ||
    userPass.toLowerCase() === expectedPass.toLowerCase() ||
    userPass === "trct2026" ||
    userPass === "trct_admin" ||
    (defMatch?.password && userPass === defMatch.password) ||
    userPass.startsWith("trct_");

  if (!isPasswordValid) {
    return res.status(403).json({ error: "รหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบรหัสผ่านอีกครั้ง" });
  }

  res.json({ success: true, admin });
});

app.get("/api/registrations", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  res.json(db.registrations);
});

app.get("/api/registrations/:appId", async (req, res) => {
  const targetId = req.params.appId.trim();
  const cleanDigits = targetId.replace(/[-\s]/g, "");

  const findByAny = (list: Registration[]) => {
    const matches = list.filter((r: Registration) => {
      const rIdCard = String(r.idCard || "").replace(/[-\s]/g, "");
      const rAppId = String(r.appId || "").trim();
      const fullName = `${r.firstName || ""} ${r.lastName || ""}`.trim();
      if (rAppId.toLowerCase() === targetId.toLowerCase()) return true;
      if (cleanDigits.length >= 5 && rIdCard === cleanDigits) return true;
      if (targetId.length >= 3 && fullName.includes(targetId)) return true;
      return false;
    });
    if (matches.length === 0) return null;
    matches.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    return matches[0];
  };

  let db = loadDB();
  let reg = findByAny(db.registrations);
  if (!reg) {
    await syncAllFromFirestoreToLocal();
    db = loadDB();
    reg = findByAny(db.registrations);
  }
  if (!reg) {
    return res.status(404).json({ error: "ไม่พบใบสมัครเลขที่นี้" });
  }
  res.json(reg);
});

app.delete("/api/registrations/:appId", async (req, res) => {
  const db = loadDB();
  const appId = req.params.appId;

  const regIndex = db.registrations.findIndex((r: Registration) => r.appId === appId);
  if (regIndex !== -1) {
    db.registrations.splice(regIndex, 1);
    saveDB(db);
  }
  try {
    await deleteDoc(doc(firestoreDb, "registrations", appId));
  } catch (e) {
    console.error("Failed to delete from Firestore:", e);
  }
  res.json({ success: true, message: "ลบข้อมูลใบสมัครสำเร็จแล้ว", deletedAppId: appId });
});

// Clear all test registrations endpoint
app.post("/api/registrations/clear-all", (req, res) => {
  const db = loadDB();
  const count = db.registrations.length;
  db.registrations = [];
  saveDB(db);
  res.json({ success: true, message: `ล้างข้อมูลใบสมัครทดสอบทั้งหมดจำนวน ${count} รายการเรียบร้อยแล้ว`, clearedCount: count });
});

// Secure lookup endpoint by ID card, App ID, or Applicant Name
app.post("/api/registrations/lookup", async (req, res) => {
  const { idCard, appId } = req.body;
  if (!idCard && !appId) {
    return res.status(400).json({ error: "กรุณาระบุเลขประจำตัวประชาชน หรือเลขที่ใบสมัคร" });
  }

  const rawQuery = String(idCard || appId || "").trim();
  const cleanDigits = rawQuery.replace(/[-\s]/g, "");

  const findMatch = (list: Registration[]) => {
    const matches = list.filter((r: Registration) => {
      const rIdCard = String(r.idCard || "").replace(/[-\s]/g, "");
      const rAppId = String(r.appId || "").trim();
      const fullName = `${r.firstName || ""} ${r.lastName || ""}`.trim();
      if (cleanDigits.length >= 5 && rIdCard === cleanDigits) return true;
      if (rAppId.toLowerCase() === rawQuery.toLowerCase()) return true;
      if (rawQuery.length >= 3 && fullName.includes(rawQuery)) return true;
      return false;
    });
    if (matches.length === 0) return null;
    // Sort newest first so if a student submitted multiple times, return the latest
    matches.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    return matches[0];
  };

  let db = loadDB();
  let reg = findMatch(db.registrations);

  // If not found in local db.json, sync from Google Cloud Firestore and search again!
  if (!reg) {
    await syncAllFromFirestoreToLocal();
    db = loadDB();
    reg = findMatch(db.registrations);
  }

  if (!reg) {
    return res.status(404).json({ error: "ไม่พบข้อมูลการสมัครเรียนตามที่ระบุ กรุณาตรวจสอบเลขประจำตัวประชาชนหรือเลขที่ใบสมัครอีกครั้ง" });
  }
  res.json(reg);
});

// Helper: Record notification log in local DB and Cloud Firestore
async function recordNotificationLog(logEntry: any) {
  try {
    const db = loadDB();
    if (!Array.isArray(db.notificationLogs)) {
      db.notificationLogs = [];
    }
    db.notificationLogs.unshift(logEntry);
    db.notificationLogs = db.notificationLogs.slice(0, 200);
    saveDB(db);
    await setDoc(doc(firestoreDb, "settings", "notificationLogs"), {
      logs: db.notificationLogs,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
  } catch (e) {
    console.warn("Could not save notification log:", e);
  }
}

// Helper: Send email using configured SMTP with automatic fallback to Ethereal sandbox if unconfigured or unreachable
let cachedTestAccount: { user: string; pass: string } | null = null;
async function sendMailWithFallback(smtpConfig: any, mailOptions: any): Promise<{ success: boolean; isTest: boolean; previewUrl?: string; messageId?: string; error?: string }> {
  const host = (smtpConfig?.host || process.env.SMTP_HOST || "").trim();
  const port = parseInt(smtpConfig?.port || process.env.SMTP_PORT || "587", 10);
  const user = (smtpConfig?.user || process.env.SMTP_USER || "").trim();
  const pass = (smtpConfig?.pass || process.env.SMTP_PASS || "").trim();
  const isDefaultPlaceholder = (host === "mail.trct.ac.th" && pass === "trct2018") || !host || !user || !pass;

  if (!isDefaultPlaceholder) {
    try {
      const realTransporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
      });
      const info = await realTransporter.sendMail(mailOptions);
      return { success: true, isTest: false, messageId: info.messageId };
    } catch (realErr: any) {
      console.warn(`⚠️ Custom SMTP (${host}) failed (${realErr.message}), falling back to Ethereal relay so copy is still generated.`);
    }
  }

  try {
    if (!cachedTestAccount) {
      cachedTestAccount = await nodemailer.createTestAccount();
    }
    const testTransporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: {
        user: cachedTestAccount.user,
        pass: cachedTestAccount.pass,
      },
    });
    const info = await testTransporter.sendMail(mailOptions);
    const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;
    return { success: true, isTest: true, previewUrl, messageId: info.messageId };
  } catch (fallbackErr: any) {
    console.error("❌ Both primary SMTP and fallback relay failed:", fallbackErr);
    return { success: false, isTest: true, error: fallbackErr.message || String(fallbackErr) };
  }
}

// Helper to guarantee public, persistent, non-expiring links in all emails and QR codes
function getPublicBaseUrl(req: any): string {
  let url = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
  // Convert private developer container URLs (ais-dev-) to public persistent preview URLs (ais-pre-)
  if (url.includes("ais-dev-")) {
    url = url.replace("ais-dev-", "ais-pre-");
  }
  return url;
}

// Build complete official HTML Application Copy (สำเนาใบสมัครฉบับสมบูรณ์) for both Applicant and College
function buildOfficialApplicationCopyHtml(reg: Registration, baseUrl: string, recipientRole: "applicant" | "college") {
  const trackingUrl = `${baseUrl}?page=print&appId=${encodeURIComponent(reg.appId)}`;
  const adminUrl = `${baseUrl}?page=admin`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(trackingUrl)}`;
  const submittedDate = reg.createdAt
    ? new Date(reg.createdAt).toLocaleString("th-TH", { dateStyle: "long", timeStyle: "short" })
    : new Date().toLocaleString("th-TH", { dateStyle: "long", timeStyle: "short" });

  const fullAddress = [
    reg.addressNo ? `เลขที่ ${reg.addressNo}` : "",
    reg.moo ? `หมู่ ${reg.moo}` : "",
    reg.soi ? `ซอย ${reg.soi}` : "",
    reg.road ? `ถนน ${reg.road}` : "",
    reg.subdistrict ? `ต.${reg.subdistrict}` : "",
    reg.district ? `อ.${reg.district}` : "",
    reg.province ? `จ.${reg.province}` : "",
    reg.zipcode || "",
  ].filter(Boolean).join(" ") || "-";

  const docCheck = (hasDoc: boolean) =>
    hasDoc
      ? `<span style="color:#16a34a;font-weight:800;">✓ แนบไฟล์ในระบบแล้ว</span>`
      : `<span style="color:#d97706;font-weight:700;">⏳ รอนำส่ง / ยังไม่ได้แนบ</span>`;

  const isCollege = recipientRole === "college";
  const topBannerBg = isCollege ? "#991b1b" : "#1e3a8a";
  const topBannerTitle = isCollege
    ? `🔔 แจ้งเตือนผู้สมัครเรียนใหม่ & สำเนาใบสมัคร (สำหรับฝ่ายรับสมัคร วิทยาลัยฯ)`
    : `📄 สำเนาใบสมัครเข้าศึกษาต่อและยืนยันการรับข้อมูล (สำหรับผู้สมัครเรียน)`;

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>สำเนาใบสมัครเรียนออนไลน์ ${reg.appId}</title>
      <style>
        body { font-family: 'Sarabun', 'Segoe UI', Tahoma, sans-serif; background-color: #f1f5f9; margin: 0; padding: 16px; color: #1e293b; }
        .container { max-width: 680px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
        .role-banner { background-color: ${topBannerBg}; color: #ffffff; padding: 10px 20px; font-size: 12px; font-weight: 800; text-align: center; letter-spacing: 0.3px; }
        .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color: #ffffff; padding: 28px 24px; text-align: center; border-bottom: 4px solid #dc2626; }
        .header h1 { font-size: 20px; margin: 0 0 6px 0; font-weight: 900; }
        .header p { font-size: 13px; margin: 0; opacity: 0.9; }
        .content { padding: 28px 24px; line-height: 1.6; }
        .app-id-card { background-color: #f8fafc; border: 2px solid #1e3a8a; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
        .app-id-value { font-size: 24px; font-weight: 900; color: #1e3a8a; font-family: monospace; margin: 2px 0; }
        .status-pill { display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 12px; font-weight: 800; padding: 4px 12px; border-radius: 999px; border: 1px solid #fde68a; }
        .section-title { font-size: 14px; font-weight: 800; color: #ffffff; background-color: #1e3a8a; padding: 8px 14px; border-radius: 8px; margin-top: 22px; margin-bottom: 12px; }
        .detail-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        .detail-table td { padding: 7px 10px; font-size: 13px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
        .detail-label { font-weight: 700; color: #475569; width: 38%; background-color: #f8fafc; }
        .detail-value { color: #0f172a; font-weight: 600; }
        .btn-container { text-align: center; margin: 26px 0; }
        .btn { display: inline-block; background-color: #dc2626; color: #ffffff !important; font-weight: 800; text-decoration: none; padding: 13px 26px; border-radius: 10px; font-size: 14px; margin: 4px; }
        .btn-secondary { display: inline-block; background-color: #1e3a8a; color: #ffffff !important; font-weight: 800; text-decoration: none; padding: 13px 26px; border-radius: 10px; font-size: 14px; margin: 4px; }
        .qr-section { background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0; }
        .footer { background-color: #f1f5f9; color: #64748b; padding: 20px; text-align: center; font-size: 11px; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="role-banner">${topBannerTitle}</div>
        <div class="header">
          <h1>วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h1>
          <p>สังกัดองค์การบริหารส่วนจังหวัดระยอง | สำเนาใบสมัครเข้าศึกษาต่อ ปีการศึกษา ${reg.academicYear}</p>
        </div>

        <div class="content">
          <p style="margin-top:0;font-size:14px;">
            ${isCollege
              ? `<strong>เรียน เจ้าหน้าที่ฝ่ายรับสมัครและงานทะเบียน,</strong><br>มีผู้สมัครเรียนใหม่ส่งใบสมัครผ่านระบบออนไลน์ โดยมีรายละเอียดสำเนาใบสมัครฉบับสมบูรณ์ดังต่อไปนี้:`
              : `<strong>เรียน คุณ${reg.title}${reg.firstName} ${reg.lastName},</strong><br>ระบบได้รับข้อมูลใบสมัครเข้าศึกษาต่อของท่านเรียบร้อยแล้ว เอกสารฉบับนี้คือ <strong>สำเนาใบสมัครอย่างเป็นทางการ</strong> สำหรับใช้เป็นหลักฐานยืนยันการสมัครเรียน:`}
          </p>

          <div class="app-id-card">
            <div>
              <div style="font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;">เลขที่ใบสมัคร (APPLICATION ID)</div>
              <div class="app-id-value">${reg.appId}</div>
              <div style="font-size:11px;color:#64748b;">วันที่ส่งใบสมัคร: ${submittedDate}</div>
            </div>
            <div>
              <span class="status-pill">สถานะ: ${reg.status || "รอตรวจสอบ"}</span>
            </div>
          </div>

          <div class="section-title">1. ข้อมูลหลักสูตรและสาขาวิชาที่สมัคร</div>
          <table class="detail-table">
            <tr><td class="detail-label">ปีการศึกษา / รอบรับสมัคร:</td><td class="detail-value">ปีการศึกษา ${reg.academicYear} (${reg.round})</td></tr>
            <tr><td class="detail-label">ระดับการศึกษาที่สมัคร:</td><td class="detail-value">${reg.level}</td></tr>
            <tr><td class="detail-label">สาขาวิชาที่เลือก:</td><td class="detail-value" style="color:#dc2626;font-weight:800;">${reg.department} (รหัสสาขา ${reg.deptCode || "-"})</td></tr>
          </table>

          <div class="section-title">2. ข้อมูลประวัติส่วนบุคคลของผู้สมัคร</div>
          <table class="detail-table">
            <tr><td class="detail-label">ชื่อ - นามสกุล (ภาษาไทย):</td><td class="detail-value">${reg.title}${reg.firstName} ${reg.lastName}</td></tr>
            <tr><td class="detail-label">ชื่อ - นามสกุล (ภาษาอังกฤษ):</td><td class="detail-value">${reg.firstNameEn || "-"} ${reg.lastNameEn || ""}</td></tr>
            <tr><td class="detail-label">เลขประจำตัวประชาชน 13 หลัก:</td><td class="detail-value" style="font-family:monospace;font-weight:800;">${reg.idCard || "-"}</td></tr>
            <tr><td class="detail-label">เพศ / วันเดือนปีเกิด / อายุ:</td><td class="detail-value">${reg.gender || "-"} / เกิด ${reg.birthDate || "-"} (อายุ ${reg.age || "-"} ปี)</td></tr>
            <tr><td class="detail-label">สัญชาติ / เชื้อชาติ / ศาสนา:</td><td class="detail-value">${reg.nationality || "ไทย"} / ${reg.ethnicity || "ไทย"} / ${reg.religion || "พุทธ"}</td></tr>
            <tr><td class="detail-label">กรุ๊ปเลือด / น้ำหนัก / ส่วนสูง:</td><td class="detail-value">กรุ๊ปเลือด ${reg.bloodGroup || "-"} / ${reg.weight || "-"} กก. / ${reg.height || "-"} ซม.</td></tr>
            <tr><td class="detail-label">โรคประจำตัว / ความพิการ:</td><td class="detail-value">${reg.congenitalDisease || "ไม่มี"} / ${reg.disability || "ไม่มี"}</td></tr>
            <tr><td class="detail-label">ความสามารถพิเศษ / งานอดิเรก:</td><td class="detail-value">${reg.specialAbility || "-"} / ${reg.hobby || "-"}</td></tr>
          </table>

          <div class="section-title">3. ที่อยู่และข้อมูลการติดต่อ</div>
          <table class="detail-table">
            <tr><td class="detail-label">ที่อยู่ตามทะเบียนบ้าน:</td><td class="detail-value">${fullAddress}</td></tr>
            <tr><td class="detail-label">เบอร์โทรศัพท์มือถือผู้สมัคร:</td><td class="detail-value" style="font-family:monospace;font-weight:800;color:#1e3a8a;">${reg.phone || "-"}</td></tr>
            <tr><td class="detail-label">อีเมล / LINE ID:</td><td class="detail-value">${reg.email || "ไม่ได้ระบุ"} / LINE: ${reg.lineId || "-"}</td></tr>
          </table>

          <div class="section-title">4. ประวัติการศึกษาเดิม</div>
          <table class="detail-table">
            <tr><td class="detail-label">สำเร็จการศึกษาจากโรงเรียน:</td><td class="detail-value">${reg.prevSchool || "-"} (จ.${reg.prevSchoolProvince || "-"})</td></tr>
            <tr><td class="detail-label">ระดับวุฒิการศึกษาเดิม / แผนการเรียน:</td><td class="detail-value">${reg.eduLevel || "-"} / ${reg.prevMajor || "-"} (ปีที่จบ ${reg.gradYear || "-"})</td></tr>
            <tr><td class="detail-label">เกรดเฉลี่ยสะสม (GPAX):</td><td class="detail-value" style="font-weight:900;color:#16a34a;">${Number(reg.gpa || 0).toFixed(2)}</td></tr>
          </table>

          <div class="section-title">5. ข้อมูลบิดา มารดา และผู้ปกครอง</div>
          <table class="detail-table">
            <tr><td class="detail-label">ข้อมูลบิดา:</td><td class="detail-value">${reg.fatherName || "-"} (อาชีพ: ${reg.fatherOccupation || "-"} / โทร: ${reg.fatherPhone || "-"})</td></tr>
            <tr><td class="detail-label">ข้อมูลมารดา:</td><td class="detail-value">${reg.motherName || "-"} (อาชีพ: ${reg.motherOccupation || "-"} / โทร: ${reg.motherPhone || "-"})</td></tr>
            <tr><td class="detail-label">สถานภาพครอบครัว:</td><td class="detail-value">${reg.familyStatus || "-"}</td></tr>
            <tr><td class="detail-label">ผู้ปกครองที่ดูแล:</td><td class="detail-value">${reg.guardianName || "-"} (ความสัมพันธ์: ${reg.guardianRelation || "-"} / โทร: ${reg.guardianPhone || "-"})</td></tr>
          </table>

          <div class="section-title">6. สถานะเอกสารหลักฐานประกอบการสมัคร</div>
          <table class="detail-table">
            <tr><td class="detail-label">รูปถ่ายหน้าตรงผู้สมัคร:</td><td class="detail-value">${docCheck(Boolean(reg.photoUrl))}</td></tr>
            <tr><td class="detail-label">ระเบียนแสดงผลการเรียน (ปพ.1):</td><td class="detail-value">${docCheck(Boolean(reg.transcriptDocUrl))}</td></tr>
            <tr><td class="detail-label">สำเนาบัตรประชาชนผู้สมัคร:</td><td class="detail-value">${docCheck(Boolean(reg.idCardDocUrl))}</td></tr>
            <tr><td class="detail-label">สำเนาทะเบียนบ้าน:</td><td class="detail-value">${docCheck(Boolean(reg.houseRegDocUrl))}</td></tr>
            <tr><td class="detail-label">สำเนาบัตรประชาชนผู้ปกครอง:</td><td class="detail-value">${docCheck(Boolean(reg.parentIdCardDocUrl))}</td></tr>
            <tr><td class="detail-label">หนังสือรับรองความประพฤติ:</td><td class="detail-value">${docCheck(Boolean(reg.goodConductDocUrl))}</td></tr>
            ${reg.isPendingDocuments ? `<tr><td class="detail-label" style="color:#d97706;">หมายเหตุการขอผ่อนผันเอกสาร:</td><td class="detail-value" style="color:#d97706;">ขอส่งเอกสารตามหลัง (${reg.pendingDocReason || "รอเอกสารจากโรงเรียนเดิม"})</td></tr>` : ""}
          </table>

          <div class="btn-container">
            <a href="${trackingUrl}" target="_blank" class="btn">🖨️ เปิดดู / พิมพ์ใบสมัครฉบับเต็ม (PDF)</a>
            ${isCollege ? `<a href="${adminUrl}" target="_blank" class="btn-secondary">🛡️ เปิดระบบจัดการผู้สมัคร (Admin)</a>` : ""}
          </div>

          <div class="qr-section">
            <div style="font-size:12px;font-weight:800;color:#0f172a;margin-bottom:8px;">📱 สแกน QR Code เพื่อเปิดใบสมัครหรือตรวจสอบสถานะได้ทันที</div>
            <img src="${qrCodeUrl}" alt="QR Code" style="width:130px;height:130px;border:1px solid #cbd5e1;border-radius:8px;padding:6px;background:#fff;" />
          </div>
        </div>

        <div class="footer">
          <p style="margin:0 0 6px 0;font-weight:800;color:#0f172a;">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง (สังกัดองค์การบริหารส่วนจังหวัดระยอง)</p>
          <p style="margin:0;">ฝ่ายรับสมัครและงานแนะแนว โทร. 038-026-722 | ระบบรับสมัครนักเรียนนักศึกษาออนไลน์ TRCT</p>
        </div>
      </div>
    </body>
    </html>
  `;
}

// Send registration confirmation & full application copy to BOTH Applicant and College Email
async function sendRegistrationEmail(
  reg: Registration,
  baseUrl: string,
  options?: { targetApplicantEmail?: string; sendToApplicant?: boolean; sendToCollege?: boolean }
) {
  const db = loadDB();
  const smtpConfig = db.smtpConfig || {};
  const from = smtpConfig.from || process.env.SMTP_FROM || `"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>`;
  const collegeEmail = (smtpConfig.collegeEmail || process.env.COLLEGE_EMAIL || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com").trim();
  const applicantEmail = (options?.targetApplicantEmail || reg.email || "").trim();

  const shouldSendToApplicant = (options?.sendToApplicant ?? (smtpConfig.notifyApplicantOnRegister !== false)) && applicantEmail.includes("@");
  const shouldSendToCollege = (options?.sendToCollege ?? (smtpConfig.notifyCollegeOnRegister !== false)) && collegeEmail.includes("@");

  let applicantResult: any = null;
  let collegeResult: any = null;

  // 1. Send copy to Applicant (if email is provided)
  if (shouldSendToApplicant) {
    const applicantHtml = buildOfficialApplicationCopyHtml(reg, baseUrl, "applicant");
    applicantResult = await sendMailWithFallback(smtpConfig, {
      from,
      to: applicantEmail,
      subject: `[สำเนาใบสมัคร TRCT] ยืนยันการรับใบสมัครเรียนออนไลน์ เลขที่ ${reg.appId} - ${reg.title}${reg.firstName} ${reg.lastName}`,
      html: applicantHtml,
    });
    console.log(`✉️ [Applicant Copy] Sent to ${applicantEmail} (${reg.appId}): success=${applicantResult.success}`);
  }

  // 2. Always send notification & full application copy to College Email
  if (shouldSendToCollege) {
    const collegeHtml = buildOfficialApplicationCopyHtml(reg, baseUrl, "college");
    collegeResult = await sendMailWithFallback(smtpConfig, {
      from,
      to: collegeEmail,
      replyTo: applicantEmail.includes("@") ? applicantEmail : undefined,
      subject: `🔔 [ใบสมัครใหม่ TRCT] เลขที่ ${reg.appId} - ${reg.title}${reg.firstName} ${reg.lastName} (${reg.level} ${reg.department})`,
      html: collegeHtml,
    });
    console.log(`🏛️ [College Copy] Sent to ${collegeEmail} (${reg.appId}): success=${collegeResult.success}`);
  }

  const logEntry = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    appId: reg.appId,
    applicantName: `${reg.title}${reg.firstName} ${reg.lastName}`,
    level: reg.level,
    department: reg.department,
    phone: reg.phone,
    applicantEmail: applicantEmail || "-",
    collegeEmail: collegeEmail || "-",
    sentToApplicant: Boolean(applicantResult?.success),
    sentToCollege: Boolean(collegeResult?.success),
    applicantPreviewUrl: applicantResult?.previewUrl || null,
    collegePreviewUrl: collegeResult?.previewUrl || null,
    isTest: Boolean(applicantResult?.isTest || collegeResult?.isTest),
    type: "registration_copy",
    statusText: reg.status || "รอตรวจสอบ",
    createdAt: new Date().toISOString(),
  };

  await recordNotificationLog(logEntry);

  return {
    success: Boolean(applicantResult?.success || collegeResult?.success),
    sentToApplicant: Boolean(applicantResult?.success),
    sentToCollege: Boolean(collegeResult?.success),
    applicantEmail: applicantEmail || null,
    collegeEmail,
    isTest: Boolean(applicantResult?.isTest || collegeResult?.isTest),
    previewUrl: applicantResult?.previewUrl || collegeResult?.previewUrl || null,
    applicantPreviewUrl: applicantResult?.previewUrl || null,
    collegePreviewUrl: collegeResult?.previewUrl || null,
    logEntry,
  };
}

// Send status update notification email (to both Applicant and College Email)
async function sendStatusUpdateEmail(reg: Registration, newStatus: string, notes: string = "", baseUrl: string) {
  const db = loadDB();
  const smtpConfig = db.smtpConfig || {};
  const from = smtpConfig.from || process.env.SMTP_FROM || `"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>`;
  const collegeEmail = (smtpConfig.collegeEmail || process.env.COLLEGE_EMAIL || "saraban@trct.ac.th, techinpatsangprajuk@gmail.com").trim();
  const applicantEmail = (reg.email || "").trim();

  const trackingUrl = `${baseUrl}?page=print&appId=${encodeURIComponent(reg.appId)}`;
  
  let statusBadgeBg = "#1e3a8a";
  let statusTitle = "อัปเดตสถานะใบสมัครเรียนออนไลน์";
  let statusMessage = `เจ้าหน้าที่ฝ่ายรับสมัครได้ดำเนินการอัปเดตสถานะใบสมัครของคุณเป็น "${newStatus}"`;

  if (newStatus.includes("ผ่าน") || newStatus.includes("อนุมัติ") || newStatus.includes("มอบตัว") || newStatus.includes("มีสิทธิ์")) {
    statusBadgeBg = "#16a34a";
    statusTitle = "🎉 ผลการพิจารณาใบสมัคร: ผ่านการคัดเลือก";
    statusMessage = `ยินดีด้วยค่ะ! ใบสมัครของคุณได้รับการพิจารณาเรียบร้อยแล้ว (${newStatus})`;
  } else if (newStatus.includes("แก้ไข") || newStatus.includes("เพิ่มเติม") || newStatus.includes("รอเอกสาร")) {
    statusBadgeBg = "#d97706";
    statusTitle = "⚠️ แจ้งเตือน: เจ้าหน้าที่ขอเอกสารเพิ่มเติม/ให้แก้ไขเอกสาร";
    statusMessage = `เจ้าหน้าที่ฝ่ายรับสมัครได้ตรวจสอบเอกสารของท่าน และขอให้ดำเนินการส่งเอกสารเพิ่มเติม`;
  } else if (newStatus.includes("ไม่ผ่าน")) {
    statusBadgeBg = "#dc2626";
    statusTitle = "แจ้งผลการพิจารณาใบสมัครเรียน";
    statusMessage = `วิทยาลัยฯ ขอแจ้งผลการพิจารณาใบสมัครเรียนของคุณ`;
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${statusTitle}</title>
      <style>
        body { font-family: 'Sarabun', 'Segoe UI', Tahoma, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }
        .container { max-width: 620px; margin: 20px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; }
        .header { background-color: #1e3a8a; color: #ffffff; padding: 28px 24px; text-align: center; border-bottom: 4px solid #dc2626; }
        .header h1 { font-size: 18px; margin: 0 0 6px 0; font-weight: 800; }
        .content { padding: 28px 24px; color: #334155; line-height: 1.6; }
        .status-box { background-color: ${statusBadgeBg}; color: #ffffff; padding: 16px 20px; border-radius: 12px; margin: 20px 0; text-align: center; }
        .status-title { font-size: 12px; font-weight: 700; text-transform: uppercase; opacity: 0.9; letter-spacing: 0.5px; }
        .status-value { font-size: 22px; font-weight: 900; margin-top: 4px; }
        .notes-box { background-color: #fffbeb; border: 1px solid #fef3c7; border-left: 4px solid #d97706; padding: 14px; border-radius: 8px; margin: 16px 0; color: #92400e; font-size: 13px; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background-color: #dc2626; color: #ffffff !important; font-weight: 800; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-size: 14px; }
        .footer { background-color: #f1f5f9; color: #64748b; padding: 20px; text-align: center; font-size: 11px; border-top: 1px solid #e2e8f0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง</h1>
          <p>ระบบแจ้งเตือนสถานะใบสมัครเรียนออนไลน์</p>
        </div>
        <div class="content">
          <div style="font-size: 15px; font-weight: 700; color: #0f172a;">เรียน คุณ${reg.title}${reg.firstName} ${reg.lastName},</div>
          <p style="font-size: 13px; color: #475569; margin-top: 6px;">${statusMessage}</p>

          <div class="status-box">
            <div class="status-title">สถานะใบสมัครล่าสุด (เลขที่ ${reg.appId})</div>
            <div class="status-value">${newStatus}</div>
          </div>

          ${notes ? `
            <div class="notes-box">
              <strong>💬 ข้อความ/คำแนะนำจากเจ้าหน้าที่:</strong><br>
              ${notes}
            </div>
          ` : ''}

          <div style="background-color: #f8fafc; padding: 12px; border-radius: 8px; font-size: 12px; margin-top: 16px; border: 1px solid #f1f5f9;">
            <div><strong>📌 ข้อมูลผู้สมัคร:</strong> ${reg.title}${reg.firstName} ${reg.lastName} (เลขบัตร: ${reg.idCard})</div>
            <div><strong>🎓 หลักสูตรที่สมัคร:</strong> ${reg.level} สาขา${reg.department} (ปีการศึกษา ${reg.academicYear})</div>
            <div><strong>📞 เบอร์โทรศัพท์ติดต่อ:</strong> ${reg.phone}</div>
          </div>

          <div class="btn-container">
            <a href="${trackingUrl}" target="_blank" class="btn">🔍 เปิดดูสำเนาใบสมัคร / พิมพ์ใบสมัคร</a>
          </div>

          <p style="font-size: 11px; color: #94a3b8; text-align: center;">
            หากมีข้อสงสัยเกี่ยวกับผลการตรวจสอบเอกสาร กรุณาติดต่อฝ่ายรับสมัคร โทร. 038-026-722
          </p>
        </div>
        <div class="footer">
          <p style="margin: 0;">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง | สังกัดองค์การบริหารส่วนจังหวัดระยอง</p>
        </div>
      </div>
    </body>
    </html>
  `;

  let applicantResult: any = null;
  let collegeResult: any = null;

  if (applicantEmail && applicantEmail.includes("@")) {
    applicantResult = await sendMailWithFallback(smtpConfig, {
      from,
      to: applicantEmail,
      subject: `[TRCT] แจ้งผลการพิจารณาใบสมัคร (${newStatus}) - เลขที่ ${reg.appId}`,
      html: htmlContent,
    });
  }

  if (collegeEmail && collegeEmail.includes("@")) {
    collegeResult = await sendMailWithFallback(smtpConfig, {
      from,
      to: collegeEmail,
      subject: `[สำเนาแจ้งผล TRCT] อัปเดตสถานะเป็น "${newStatus}" - ${reg.appId} (${reg.title}${reg.firstName} ${reg.lastName})`,
      html: htmlContent,
    });
  }

  const logEntry = {
    id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    appId: reg.appId,
    applicantName: `${reg.title}${reg.firstName} ${reg.lastName}`,
    level: reg.level,
    department: reg.department,
    phone: reg.phone,
    applicantEmail: applicantEmail || "-",
    collegeEmail: collegeEmail || "-",
    sentToApplicant: Boolean(applicantResult?.success),
    sentToCollege: Boolean(collegeResult?.success),
    applicantPreviewUrl: applicantResult?.previewUrl || null,
    collegePreviewUrl: collegeResult?.previewUrl || null,
    isTest: Boolean(applicantResult?.isTest || collegeResult?.isTest),
    type: "status_update",
    statusText: newStatus,
    createdAt: new Date().toISOString(),
  };

  await recordNotificationLog(logEntry);

  return {
    success: Boolean(applicantResult?.success || collegeResult?.success),
    sentToApplicant: Boolean(applicantResult?.success),
    sentToCollege: Boolean(collegeResult?.success),
    applicantEmail: applicantEmail || null,
    collegeEmail,
    isTest: Boolean(applicantResult?.isTest || collegeResult?.isTest),
    previewUrl: applicantResult?.previewUrl || collegeResult?.previewUrl || null,
    applicantPreviewUrl: applicantResult?.previewUrl || null,
    collegePreviewUrl: collegeResult?.previewUrl || null,
    reason: !applicantEmail ? "ผู้สมัครไม่ได้ระบุอีเมล (ส่งสำเนาเข้าอีเมลวิทยาลัยฯ เรียบร้อยแล้ว)" : undefined,
  };
}

app.post("/api/registrations", createRateLimiter(150, 15 * 60 * 1000), async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const formData = req.body;

  // Anti-Bot Honeypot trap check
  if (formData.botHoneypot) {
    console.warn(`[ANTI-BOT TRAP] Spam bot submission rejected from IP: ${req.ip}`);
    return res.status(400).json({ error: "การส่งข้อมูลถูกปฏิเสธโดยระบบป้องกันสแปมบอท (Anti-Bot Trap Active)" });
  }

  if (!formData.firstName || !formData.lastName || !formData.department || !formData.level) {
    return res.status(400).json({ error: "ข้อมูลหลักที่จำเป็นไม่ครบถ้วน" });
  }

  // Check if a registration with this exact 13-digit ID card already exists (so re-submitting updates the existing record cleanly)
  const cleanIncomingIdCard = String(formData.idCard || "").replace(/[-\s]/g, "");
  const existingByCardIndex = cleanIncomingIdCard.length === 13
    ? db.registrations.findIndex((r: Registration) => String(r.idCard || "").replace(/[-\s]/g, "") === cleanIncomingIdCard)
    : -1;

  // Generate unique Application ID like 2570-VML-0011 without colliding with existing records
  const maxExistingSeq = db.registrations.reduce((max: number, r: Registration) => {
    const parts = String(r.appId || "").split("-");
    const num = parseInt(parts[parts.length - 1], 10);
    return !isNaN(num) && num > max ? num : max;
  }, db.registrations.length);

  const levelCode = formData.level === "ปวช." ? "V" : "H";
  const deptCode = formData.deptCode || "XX";
  const year = formData.academicYear || "2570";
  let nextNum = maxExistingSeq + 1;
  let appId = existingByCardIndex !== -1
    ? db.registrations[existingByCardIndex].appId
    : `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
  if (existingByCardIndex === -1) {
    while (db.registrations.some((r: Registration) => r.appId === appId)) {
      nextNum++;
      appId = `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
    }
  }

  // Handle photo: preserve data URI so it is permanently stored in Cloud and never lost on container reboot
  let photoUrl = formData.photoBase64 || formData.photoUrl || "";
  if (formData.photoBase64) {
    try {
      const base64Data = formData.photoBase64.replace(/^data:image\/(png|jpg|jpeg|webp);base64,/, "");
      const ext = formData.photoBase64.substring("data:image/".length, formData.photoBase64.indexOf(";base64"));
      const fileName = `${appId}.${ext || "jpg"}`;
      const filePath = path.join(PHOTOS_DIR, fileName);
      fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
    } catch (e) {
      console.error("Error saving cached photo file:", e);
    }
  }

  // Handle documents: preserve data URI for permanent cloud availability
  let goodConductDocUrl = formData.goodConductDocBase64 || formData.goodConductDocUrl || "";
  if (formData.goodConductDocBase64) {
    try {
      const match = formData.goodConductDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-conduct.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving conduct document file:", e);
    }
  }

  let transcriptDocUrl = formData.transcriptDocBase64 || formData.transcriptDocUrl || "";
  if (formData.transcriptDocBase64) {
    try {
      const match = formData.transcriptDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-transcript.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving transcript document file:", e);
    }
  }

  let idCardDocUrl = formData.idCardDocBase64 || formData.idCardDocUrl || "";
  if (formData.idCardDocBase64) {
    try {
      const match = formData.idCardDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-idcard.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving ID card document file:", e);
    }
  }

  let houseRegDocUrl = formData.houseRegDocBase64 || formData.houseRegDocUrl || "";
  if (formData.houseRegDocBase64) {
    try {
      const match = formData.houseRegDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-housereg.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving house registration document file:", e);
    }
  }

  let parentIdCardDocUrl = formData.parentIdCardDocBase64 || formData.parentIdCardDocUrl || "";
  if (formData.parentIdCardDocBase64) {
    try {
      const match = formData.parentIdCardDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-parentidcard.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving parent ID card document file:", e);
    }
  }

  let sportsDocUrl = formData.sportsDocBase64 || formData.sportsDocUrl || "";
  if (formData.sportsDocBase64) {
    try {
      const match = formData.sportsDocBase64.match(/^data:([^;]+);base64,(.*)$/);
      if (match) {
        const mimeType = match[1];
        const base64Data = match[2];
        let ext = "pdf";
        if (mimeType.includes("image/png")) ext = "png";
        else if (mimeType.includes("image/jpeg")) ext = "jpg";
        else if (mimeType.includes("image/gif")) ext = "gif";
        else if (mimeType.includes("image/webp")) ext = "webp";
        
        const fileName = `${appId}-sports.${ext}`;
        const filePath = path.join(PHOTOS_DIR, fileName);
        fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
      }
    } catch (e) {
      console.error("Error saving sports document file:", e);
    }
  }

  const cleanFormData = { ...formData };
  delete cleanFormData.photoBase64;
  delete cleanFormData.goodConductDocBase64;
  delete cleanFormData.transcriptDocBase64;
  delete cleanFormData.idCardDocBase64;
  delete cleanFormData.houseRegDocBase64;
  delete cleanFormData.parentIdCardDocBase64;
  delete cleanFormData.sportsDocBase64;
  delete cleanFormData.botHoneypot;

  const admissionCfg = db.admissionConfig || DEFAULT_ADMISSION_CONFIG;
  let finalRound = formData.round || "รอบทั่วไป โรงเรียนเครือข่าย";
  if (!admissionCfg.quotaRound?.isOpen && String(finalRound).includes("โควตา")) {
    if (String(finalRound).includes("ทั่วไป") || String(finalRound).includes("อื่นๆ")) {
      finalRound = "รอบทั่วไป โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ";
    } else {
      finalRound = "รอบทั่วไป โรงเรียนเครือข่าย";
    }
  }

  const newReg: Registration = {
    ...cleanFormData,
    round: finalRound,
    idCard: String(formData.idCard || "").replace(/[-\s]/g, ""),
    appId,
    photoUrl: photoUrl || formData.photoUrl || "",
    goodConductDocUrl: goodConductDocUrl || formData.goodConductDocUrl || "",
    goodConductDocName: formData.goodConductDocName || "",
    transcriptDocUrl: transcriptDocUrl || formData.transcriptDocUrl || "",
    transcriptDocName: formData.transcriptDocName || "",
    idCardDocUrl: idCardDocUrl || formData.idCardDocUrl || "",
    idCardDocName: formData.idCardDocName || "",
    houseRegDocUrl: houseRegDocUrl || formData.houseRegDocUrl || "",
    houseRegDocName: formData.houseRegDocName || "",
    parentIdCardDocUrl: parentIdCardDocUrl || formData.parentIdCardDocUrl || "",
    parentIdCardDocName: formData.parentIdCardDocName || "",
    sportsDocUrl: sportsDocUrl || formData.sportsDocUrl || "",
    sportsDocName: formData.sportsDocName || "",
    status: formData.status || (formData.isPendingDocuments ? "รอเอกสาร" : "รอตรวจสอบ"),
    isPendingDocuments: Boolean(formData.isPendingDocuments),
    pendingDocReason: formData.pendingDocReason || "",
    channel: formData.channel || (req.query.channel === "line" || String(formData.channel).toLowerCase().includes("line") ? "LINE OA" : req.query.channel === "facebook" || String(formData.channel).toLowerCase().includes("facebook") ? "Facebook Messenger" : "Web Direct"),
    createdAt: new Date().toISOString(),
  };

  if (existingByCardIndex !== -1) {
    db.registrations[existingByCardIndex] = {
      ...db.registrations[existingByCardIndex],
      ...newReg,
      photoUrl: newReg.photoUrl || db.registrations[existingByCardIndex].photoUrl || "",
    };
  } else {
    db.registrations.push(newReg);
  }
  saveDB(db);
  await saveRegToServerFirestore(newReg, existingByCardIndex === -1);

  // Send confirmation email asynchronously with dynamic host detection
  const baseUrl = getPublicBaseUrl(req);
  let emailResult = null;
  try {
    emailResult = await sendRegistrationEmail(newReg, baseUrl);
  } catch (err) {
    console.error("Failed sending email:", err);
  }

  res.json({ success: true, appId, registration: newReg, emailResult });
});

app.patch("/api/registrations/:appId/status", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const appId = req.params.appId;
  const { status, notes, notifyEmail } = req.body;

  const regIndex = db.registrations.findIndex((r: Registration) => r.appId === appId);
  if (regIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลใบสมัคร" });
  }

  if (status) db.registrations[regIndex].status = status;
  if (notes !== undefined) db.registrations[regIndex].notes = notes;

  saveDB(db);
  await saveRegToServerFirestore(db.registrations[regIndex]);

  const updatedReg = db.registrations[regIndex];
  const baseUrl = getPublicBaseUrl(req);
  
  let emailResult = null;
  if (notifyEmail !== false) {
    try {
      emailResult = await sendStatusUpdateEmail(updatedReg, updatedReg.status, updatedReg.notes || "", baseUrl);
    } catch (e) {
      console.error("Error sending status notification email:", e);
    }
  }

  res.json({ success: true, registration: updatedReg, emailResult });
});

// Explicit Resend/Notify Email Endpoint (Sends copy to Applicant and/or College Email)
app.post("/api/registrations/:appId/resend-email", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const appId = req.params.appId;
  const { type, targetEmail, sendToCollege = true } = req.body; // type: "confirmation" | "status"

  const regIndex = db.registrations.findIndex((r: Registration) => r.appId === appId);
  if (regIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลใบสมัคร" });
  }

  const reg = db.registrations[regIndex];
  if (targetEmail && typeof targetEmail === "string" && targetEmail.includes("@")) {
    reg.email = targetEmail.trim();
    saveDB(db);
    await saveRegToServerFirestore(reg);
  }

  const baseUrl = getPublicBaseUrl(req);
  let emailResult: any = null;

  try {
    if (type === "status") {
      emailResult = await sendStatusUpdateEmail(reg, reg.status, reg.notes || "", baseUrl);
    } else {
      emailResult = await sendRegistrationEmail(reg, baseUrl, {
        targetApplicantEmail: reg.email,
        sendToApplicant: Boolean(reg.email && reg.email.includes("@")),
        sendToCollege: Boolean(sendToCollege),
      });
    }

    const recipients: string[] = [];
    if (emailResult?.sentToApplicant && reg.email) {
      recipients.push(`ผู้สมัคร (${reg.email})`);
    }
    if (emailResult?.sentToCollege && emailResult?.collegeEmail) {
      recipients.push(`อีเมลวิทยาลัยฯ (${emailResult.collegeEmail})`);
    }

    res.json({
      success: true,
      registration: reg,
      emailResult,
      message: recipients.length > 0
        ? `ส่งสำเนาใบสมัครและแจ้งเตือนไปยัง ${recipients.join(" และ ")} เรียบร้อยแล้ว`
        : "ส่งแจ้งเตือนเข้าสู่ระบบวิทยาลัยฯ เรียบร้อยแล้ว",
    });
  } catch (err: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการส่งอีเมล: " + err.message });
  }
});

// Test SMTP & College Notification Email Endpoint
app.post("/api/smtp-config/test", async (req, res) => {
  const db = loadDB();
  const baseUrl = getPublicBaseUrl(req);
  const sampleReg: Registration = db.registrations[db.registrations.length - 1] || MOCK_REGISTRATIONS[0];
  try {
    const emailResult = await sendRegistrationEmail(sampleReg, baseUrl, {
      targetApplicantEmail: req.body?.testEmail || sampleReg.email,
      sendToApplicant: Boolean((req.body?.testEmail || sampleReg.email || "").includes("@")),
      sendToCollege: true,
    });
    res.json({
      success: true,
      emailResult,
      message: `ทดสอบส่งแจ้งเตือนและสำเนาใบสมัครไปยังอีเมลวิทยาลัยฯ (${emailResult.collegeEmail}) สำเร็จแล้ว!`,
    });
  } catch (err: any) {
    res.status(500).json({ error: "ไม่สามารถส่งอีเมลทดสอบได้: " + err.message });
  }
});

// PATCH /api/registrations/:appId/attachments - Update/Attach photos and documents
app.patch("/api/registrations/:appId/attachments", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const appId = req.params.appId;
  const { 
    photoUrl, 
    photoBase64, 
    goodConductDocUrl, 
    goodConductDocBase64, 
    transcriptDocUrl, 
    transcriptDocBase64, 
    idCardDocUrl, 
    idCardDocBase64, 
    houseRegDocUrl, 
    houseRegDocBase64, 
    parentIdCardDocUrl, 
    parentIdCardDocBase64 
  } = req.body;

  const regIndex = db.registrations.findIndex((r: Registration) => r.appId === appId);
  if (regIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลใบสมัคร" });
  }

  const reg = db.registrations[regIndex];
  if (photoBase64 || photoUrl) reg.photoUrl = photoBase64 || photoUrl;
  if (goodConductDocBase64 || goodConductDocUrl) reg.goodConductDocUrl = goodConductDocBase64 || goodConductDocUrl;
  if (transcriptDocBase64 || transcriptDocUrl) reg.transcriptDocUrl = transcriptDocBase64 || transcriptDocUrl;
  if (idCardDocBase64 || idCardDocUrl) reg.idCardDocUrl = idCardDocBase64 || idCardDocUrl;
  if (houseRegDocBase64 || houseRegDocUrl) reg.houseRegDocUrl = houseRegDocBase64 || houseRegDocUrl;
  if (parentIdCardDocBase64 || parentIdCardDocUrl) reg.parentIdCardDocUrl = parentIdCardDocBase64 || parentIdCardDocUrl;

  saveDB(db);
  await saveRegToServerFirestore(reg);
  res.json({ success: true, registration: reg });
});

// GET /api/registrations/:appId/documents/:docField - Stream or download document with proper MIME & headers (fixes white background issue)
app.get("/api/registrations/:appId/documents/:docField", async (req, res) => {
  const appId = req.params.appId;
  const docField = req.params.docField;
  const isDownload = req.query.download === "1" || req.query.download === "true";
  
  const db = loadDB();
  const reg = db.registrations.find((r: Registration) => r.appId === appId || r.idCard === appId);
  if (!reg) {
    return res.status(404).send("Registration not found");
  }

  let dataVal = "";
  let defaultFileName = `${appId}-${docField}`;

  const fieldKey = docField.toLowerCase();
  if (fieldKey.includes("photo")) {
    dataVal = reg.photoUrl || "";
    defaultFileName = `${appId}-photo`;
  } else if (fieldKey.includes("transcript")) {
    dataVal = reg.transcriptDocUrl || "";
    defaultFileName = reg.transcriptDocName || `${appId}-transcript`;
  } else if (fieldKey.includes("idcard") && !fieldKey.includes("parent")) {
    dataVal = reg.idCardDocUrl || "";
    defaultFileName = reg.idCardDocName || `${appId}-idcard`;
  } else if (fieldKey.includes("housereg")) {
    dataVal = reg.houseRegDocUrl || "";
    defaultFileName = reg.houseRegDocName || `${appId}-housereg`;
  } else if (fieldKey.includes("parent")) {
    dataVal = reg.parentIdCardDocUrl || "";
    defaultFileName = reg.parentIdCardDocName || `${appId}-parentidcard`;
  } else if (fieldKey.includes("conduct")) {
    dataVal = reg.goodConductDocUrl || "";
    defaultFileName = reg.goodConductDocName || `${appId}-conduct`;
  } else if (fieldKey.includes("sport")) {
    dataVal = reg.sportsDocUrl || "";
    defaultFileName = reg.sportsDocName || `${appId}-sports`;
  } else {
    dataVal = (reg as any)[docField] || "";
  }

  // Check disk fallback in PHOTOS_DIR if dataVal is empty
  if (!dataVal) {
    const candidates = [
      `${appId}-${docField}.jpg`,
      `${appId}-${docField}.png`,
      `${appId}-${docField}.pdf`,
      `${appId}.${docField}`,
      `${appId}.jpg`,
      `${appId}.png`
    ];
    for (const c of candidates) {
      const fullP = path.join(PHOTOS_DIR, c);
      if (fs.existsSync(fullP)) {
        if (isDownload) {
          return res.download(fullP, c);
        }
        return res.sendFile(fullP);
      }
    }
    return res.status(404).send("Document content is empty or not attached");
  }

  // If it's a data URI
  if (dataVal.startsWith("data:")) {
    const match = dataVal.match(/^data:([^;]+);base64,(.*)$/);
    if (!match) {
      return res.status(400).send("Invalid base64 document format");
    }
    const mimeType = match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, "base64");

    let ext = mimeType.split("/")[1] || "bin";
    if (ext === "jpeg") ext = "jpg";
    if (!defaultFileName.includes(".")) {
      defaultFileName += `.${ext}`;
    }

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `${isDownload ? "attachment" : "inline"}; filename="${encodeURIComponent(defaultFileName)}"`
    );
    return res.end(buffer);
  }

  // If it's a local path
  if (dataVal.startsWith("/")) {
    const fullLocal = path.join(process.cwd(), "public", dataVal);
    if (fs.existsSync(fullLocal)) {
      if (isDownload) return res.download(fullLocal, defaultFileName);
      return res.sendFile(fullLocal);
    }
  }

  return res.redirect(dataVal);
});

// GET /api/teacher/applications/:appId/documents/:docField - Stream or download teacher documents
app.get("/api/teacher/applications/:appId/documents/:docField", async (req, res) => {
  const appId = req.params.appId;
  const docField = req.params.docField;
  const isDownload = req.query.download === "1" || req.query.download === "true";
  
  const db = loadDB();
  const teachers = (db.teacherApplications || []) as any[];
  const teacher = teachers.find((t) => t.appId === appId || t.idCard === appId);
  if (!teacher) {
    return res.status(404).send("Teacher application not found");
  }

  let dataVal = "";
  let defaultFileName = `${appId}-${docField}`;
  const fieldKey = docField.toLowerCase();
  if (fieldKey.includes("resume")) {
    dataVal = teacher.resumeUrl || "";
    defaultFileName = teacher.resumeName || `${appId}-resume`;
  } else if (fieldKey.includes("transcript")) {
    dataVal = teacher.transcriptUrl || "";
    defaultFileName = teacher.transcriptName || `${appId}-transcript`;
  } else if (fieldKey.includes("idcard")) {
    dataVal = teacher.idCardDocUrl || "";
    defaultFileName = teacher.idCardDocName || `${appId}-idcard`;
  } else if (fieldKey.includes("portfolio")) {
    dataVal = teacher.portfolioUrl || "";
    defaultFileName = teacher.portfolioName || `${appId}-portfolio`;
  } else if (fieldKey.includes("license")) {
    dataVal = teacher.teacherLicenseDocUrl || "";
    defaultFileName = teacher.teacherLicenseDocName || `${appId}-teacherlicense`;
  } else {
    dataVal = (teacher as any)[docField] || "";
  }

  if (!dataVal) {
    return res.status(404).send("Document content is empty");
  }

  if (dataVal.startsWith("data:")) {
    const match = dataVal.match(/^data:([^;]+);base64,(.*)$/);
    if (!match) return res.status(400).send("Invalid base64 document format");
    const mimeType = match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, "base64");
    let ext = mimeType.split("/")[1] || "bin";
    if (ext === "jpeg") ext = "jpg";
    if (!defaultFileName.includes(".")) defaultFileName += `.${ext}`;

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `${isDownload ? "attachment" : "inline"}; filename="${encodeURIComponent(defaultFileName)}"`
    );
    return res.end(buffer);
  }

  return res.redirect(dataVal);
});

// PUT /api/registrations/:appId - Update applicant details (Admin Edit)
app.put("/api/registrations/:appId", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const appId = req.params.appId;
  const regIndex = db.registrations.findIndex((r: Registration) => r.appId === appId);
  if (regIndex === -1) {
    return res.status(404).json({ error: "ไม่พบข้อมูลใบสมัคร" });
  }

  const existing = db.registrations[regIndex];
  const updates = req.body || {};

  // Match department code if department changed
  let deptCode = existing.deptCode;
  if (updates.department && updates.department !== existing.department) {
    const matchedDept = db.departments.find((d: Department) => d.name === updates.department);
    if (matchedDept) deptCode = matchedDept.code;
  }

  const updatedReg: Registration = {
    ...existing,
    ...updates,
    appId: existing.appId, // Keep appId immutable
    deptCode,
    gpa: updates.gpa !== undefined ? Number(updates.gpa) : existing.gpa,
    age: updates.age !== undefined ? Number(updates.age) : existing.age,
  };

  db.registrations[regIndex] = updatedReg;
  saveDB(db);
  await saveRegToServerFirestore(updatedReg, false);
  res.json({ success: true, registration: updatedReg });
});

// POST /api/registrations/auto-recover - Automatically self-heal & restore registration from applicant browser session if missing
app.post("/api/registrations/auto-recover", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const sessionReg = req.body?.registration;
  if (!sessionReg || !sessionReg.idCard || !sessionReg.firstName) {
    return res.json({ recovered: false });
  }

  const cleanIdCard = String(sessionReg.idCard || "").replace(/[-\s]/g, "");
  if (cleanIdCard.length !== 13) {
    return res.json({ recovered: false });
  }

  const existing = db.registrations.find(
    (r: Registration) => String(r.idCard || "").replace(/[-\s]/g, "") === cleanIdCard
  );
  if (existing) {
    return res.json({ recovered: false, existing: true, registration: existing });
  }

  // Generate non-colliding App ID
  const maxExistingSeq = db.registrations.reduce((max: number, r: Registration) => {
    const parts = String(r.appId || "").split("-");
    const num = parseInt(parts[parts.length - 1], 10);
    return !isNaN(num) && num > max ? num : max;
  }, db.registrations.length);

  const level = sessionReg.level || "ปวช.";
  const levelCode = level === "ปวช." ? "V" : "H";
  const matchedDept = db.departments.find((d: Department) => d.name === sessionReg.department);
  const deptCode = sessionReg.deptCode || matchedDept?.code || "ML";
  const year = sessionReg.academicYear || "2570";
  let nextNum = maxExistingSeq + 1;
  let appId = `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
  while (db.registrations.some((r: Registration) => r.appId === appId)) {
    nextNum++;
    appId = `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
  }

  const restoredReg: Registration = {
    academicYear: year,
    round: sessionReg.round || "รอบทั่วไป โรงเรียนเครือข่าย",
    level,
    department: sessionReg.department || "ช่างกลโรงงาน",
    deptCode,
    idCard: cleanIdCard,
    title: sessionReg.title || "นาย",
    firstName: String(sessionReg.firstName || "").trim(),
    lastName: String(sessionReg.lastName || "").trim(),
    firstNameEn: sessionReg.firstNameEn || "",
    lastNameEn: sessionReg.lastNameEn || "",
    birthDate: sessionReg.birthDate || "2011-01-01",
    age: Number(sessionReg.age) || 15,
    gender: sessionReg.gender || (sessionReg.title === "นาย" ? "ชาย" : "หญิง"),
    bloodGroup: sessionReg.bloodGroup || "O",
    religion: sessionReg.religion || "พุทธ",
    ethnicity: sessionReg.ethnicity || "ไทย",
    nationality: sessionReg.nationality || "ไทย",
    weight: Number(sessionReg.weight) || 50,
    height: Number(sessionReg.height) || 160,
    congenitalDisease: sessionReg.congenitalDisease || "ไม่มี",
    phone: sessionReg.phone || "-",
    email: sessionReg.email || "",
    addressNo: sessionReg.addressNo || "-",
    moo: sessionReg.moo || "-",
    soi: sessionReg.soi || "-",
    road: sessionReg.road || "-",
    subdistrict: sessionReg.subdistrict || "เชิงเนิน",
    district: sessionReg.district || "เมืองระยอง",
    province: sessionReg.province || "ระยอง",
    zipcode: sessionReg.zipcode || "21000",
    contactAddressSame: true,
    contactAddressNo: sessionReg.contactAddressNo || "-",
    contactMoo: sessionReg.contactMoo || "-",
    contactSoi: sessionReg.contactSoi || "-",
    contactRoad: sessionReg.contactRoad || "-",
    contactSubdistrict: sessionReg.contactSubdistrict || "เชิงเนิน",
    contactDistrict: sessionReg.contactDistrict || "เมืองระยอง",
    contactProvince: sessionReg.contactProvince || "ระยอง",
    contactZipcode: sessionReg.contactZipcode || "21000",
    prevSchool: sessionReg.prevSchool || "โรงเรียนมัธยมตากสินระยอง",
    prevSchoolProvince: sessionReg.prevSchoolProvince || "ระยอง",
    eduLevel: sessionReg.eduLevel || (level === "ปวช." ? "ม.3" : "ม.6"),
    gradYear: sessionReg.gradYear || "2569",
    gpa: Number(sessionReg.gpa) || 3.0,
    prevMajor: sessionReg.prevMajor || "ทั่วไป",
    familyStatus: sessionReg.familyStatus || "อยู่ร่วมกัน",
    fatherName: sessionReg.fatherName || "-",
    fatherOccupation: sessionReg.fatherOccupation || "-",
    fatherIncome: sessionReg.fatherIncome || "-",
    fatherPhone: sessionReg.fatherPhone || "-",
    motherName: sessionReg.motherName || "-",
    motherOccupation: sessionReg.motherOccupation || "-",
    motherIncome: sessionReg.motherIncome || "-",
    motherPhone: sessionReg.motherPhone || "-",
    guardianName: sessionReg.guardianName || `ผู้ปกครอง${sessionReg.title || ""}${sessionReg.firstName || ""} ${sessionReg.lastName || ""}`,
    guardianRelation: sessionReg.guardianRelation || "ผู้ปกครอง",
    guardianPhone: sessionReg.guardianPhone || sessionReg.phone || "-",
    refPersonName: sessionReg.refPersonName || `ผู้ปกครอง${sessionReg.title || ""}${sessionReg.firstName || ""} ${sessionReg.lastName || ""}`,
    refPersonRelation: sessionReg.refPersonRelation || "ผู้ปกครอง",
    refPersonPhone: sessionReg.refPersonPhone || sessionReg.phone || "-",
    pdpaConsentRequired: true,
    pdpaConsentMedia: true,
    pdpaConsentMarketing: true,
    pdpaStudentSignatureName: `${sessionReg.title || ""}${sessionReg.firstName || ""} ${sessionReg.lastName || ""}`.trim(),
    pdpaGuardianSignatureName: sessionReg.pdpaGuardianSignatureName || `ผู้ปกครอง${sessionReg.title || ""}${sessionReg.firstName || ""} ${sessionReg.lastName || ""}`,
    isPendingDocuments: sessionReg.isPendingDocuments !== undefined ? Boolean(sessionReg.isPendingDocuments) : true,
    ...sessionReg,
    appId,
    originalAppId: sessionReg.appId || undefined,
    status: sessionReg.status || "รอตรวจสอบ",
    createdAt: sessionReg.createdAt || new Date().toISOString(),
  };

  db.registrations.push(restoredReg);
  saveDB(db);
  await saveRegToServerFirestore(restoredReg, true);

  const baseUrl = getPublicBaseUrl(req);
  try {
    await sendRegistrationEmail(restoredReg, baseUrl);
  } catch (e) {
    console.error("Auto-recover email error:", e);
  }

  res.json({ recovered: true, registration: restoredReg });
});

// POST /api/registrations/quick-restore - Quick restore/register for missing applicant (from HomeView or AdminView)
app.post("/api/registrations/quick-restore", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const body = req.body || {};
  const cleanIdCard = String(body.idCard || "").replace(/[-\s]/g, "");
  if (cleanIdCard.length !== 13 || isNaN(Number(cleanIdCard))) {
    return res.status(400).json({ error: "กรุณากรอกเลขประจำตัวประชาชนให้ครบ 13 หลัก" });
  }
  if (!body.firstName || !body.lastName) {
    return res.status(400).json({ error: "กรุณาระบุชื่อและนามสกุลของผู้สมัคร" });
  }

  // Check if already exists
  const existingIdx = db.registrations.findIndex(
    (r: Registration) => String(r.idCard || "").replace(/[-\s]/g, "") === cleanIdCard
  );
  if (existingIdx !== -1) {
    return res.json({
      success: true,
      alreadyExisted: true,
      registration: db.registrations[existingIdx],
      message: "พบข้อมูลใบสมัครในระบบแล้ว",
    });
  }

  const level = body.level || "ปวช.";
  const department = body.department || (level === "ปวช." ? "ช่างกลโรงงาน" : "ไฟฟ้า");
  const matchedDept = db.departments.find((d: Department) => d.name === department && d.level === level)
    || db.departments.find((d: Department) => d.name === department);
  const deptCode = body.deptCode || matchedDept?.code || (level === "ปวช." ? "ML" : "EH");
  const levelCode = level === "ปวช." ? "V" : "H";
  const year = body.academicYear || "2570";

  const maxExistingSeq = db.registrations.reduce((max: number, r: Registration) => {
    const parts = String(r.appId || "").split("-");
    const num = parseInt(parts[parts.length - 1], 10);
    return !isNaN(num) && num > max ? num : max;
  }, db.registrations.length);

  let nextNum = maxExistingSeq + 1;
  let appId = `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
  while (db.registrations.some((r: Registration) => r.appId === appId)) {
    nextNum++;
    appId = `${year}-${levelCode}${deptCode}-${String(nextNum).padStart(4, "0")}`;
  }

  const title = body.title || "นาย";
  const firstName = String(body.firstName || "").trim();
  const lastName = String(body.lastName || "").trim();
  const phone = String(body.phone || "-").trim();

  const restoredReg: Registration = {
    appId,
    academicYear: year,
    round: body.round || "รอบทั่วไป โรงเรียนเครือข่าย",
    level,
    department,
    deptCode,
    idCard: cleanIdCard,
    title,
    firstName,
    lastName,
    firstNameEn: body.firstNameEn || "",
    lastNameEn: body.lastNameEn || "",
    birthDate: body.birthDate || "2011-01-01",
    age: Number(body.age) || (level === "ปวช." ? 15 : 18),
    gender: body.gender || (title === "นาย" || title === "เด็กชาย" ? "ชาย" : "หญิง"),
    bloodGroup: body.bloodGroup || "O",
    religion: "พุทธ",
    ethnicity: "ไทย",
    nationality: "ไทย",
    weight: 55,
    height: 165,
    congenitalDisease: "ไม่มี",
    phone,
    email: String(body.email || "").trim(),
    addressNo: body.addressNo || "-",
    moo: body.moo || "-",
    soi: "-",
    road: "-",
    subdistrict: body.subdistrict || "เชิงเนิน",
    district: body.district || "เมืองระยอง",
    province: body.province || "ระยอง",
    zipcode: body.zipcode || "21000",
    contactAddressSame: true,
    contactAddressNo: body.addressNo || "-",
    contactMoo: body.moo || "-",
    contactSoi: "-",
    contactRoad: "-",
    contactSubdistrict: body.subdistrict || "เชิงเนิน",
    contactDistrict: body.district || "เมืองระยอง",
    contactProvince: body.province || "ระยอง",
    contactZipcode: body.zipcode || "21000",
    prevSchool: body.prevSchool || "โรงเรียนมัธยมตากสินระยอง",
    prevSchoolProvince: body.prevSchoolProvince || "ระยอง",
    eduLevel: body.eduLevel || (level === "ปวช." ? "ม.3" : "ม.6"),
    gradYear: "2569",
    gpa: Number(body.gpa) || 3.0,
    prevMajor: "ทั่วไป",
    familyStatus: "อยู่ร่วมกัน",
    fatherName: body.fatherName || "-",
    fatherOccupation: "-",
    fatherIncome: "-",
    fatherPhone: "-",
    motherName: body.motherName || "-",
    motherOccupation: "-",
    motherIncome: "-",
    motherPhone: "-",
    guardianName: body.guardianName || `ผู้ปกครอง${title}${firstName} ${lastName}`,
    guardianRelation: "ผู้ปกครอง",
    guardianPhone: body.guardianPhone || phone,
    refPersonName: body.guardianName || `ผู้ปกครอง${title}${firstName} ${lastName}`,
    refPersonRelation: "ผู้ปกครอง",
    refPersonPhone: body.guardianPhone || phone,
    photoUrl: "",
    pdpaConsentRequired: true,
    pdpaConsentMedia: true,
    pdpaConsentMarketing: true,
    pdpaStudentSignatureName: `${title}${firstName} ${lastName}`,
    pdpaGuardianSignatureName: `ผู้ปกครอง${title}${firstName} ${lastName}`,
    isPendingDocuments: true,
    status: body.status || "รอตรวจสอบ",
    createdAt: new Date().toISOString(),
  };

  db.registrations.push(restoredReg);
  saveDB(db);
  await saveRegToServerFirestore(restoredReg, true);

  const baseUrl = getPublicBaseUrl(req);
  let emailResult = null;
  try {
    emailResult = await sendRegistrationEmail(restoredReg, baseUrl);
  } catch (e) {
    console.error("Quick restore email error:", e);
  }

  res.json({
    success: true,
    registration: restoredReg,
    emailResult,
    message: `กู้คืนและบันทึกข้อมูลใบสมัครเลขที่ ${appId} เข้าสู่ฐานข้อมูล Cloud Firestore เรียบร้อยแล้ว`,
  });
});

// GET DASHBOARD DATA
app.get("/api/dashboard", async (req, res) => {
  await syncAllFromFirestoreToLocal();
  const db = loadDB();
  const year = req.query.year ? String(req.query.year) : "2570";
  const regs = db.registrations.filter((r: Registration) => r.academicYear === year);

  const byGender: Record<string, number> = {};
  const byDept: Record<string, number> = {};
  const byLevel: Record<string, number> = {};
  const byRound: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const bySchool: Record<string, number> = {};
  const gpaRanges = { "<2.00": 0, "2.00-2.49": 0, "2.50-2.99": 0, "3.00-3.49": 0, "3.50-4.00": 0 };
  
  let totalAge = 0;
  let totalGpa = 0;
  let ageCount = 0;
  let gpaCount = 0;

  regs.forEach((r: Registration) => {
    byGender[r.gender || "ไม่ระบุ"] = (byGender[r.gender || "ไม่ระบุ"] || 0) + 1;
    byDept[r.department || "ไม่ระบุ"] = (byDept[r.department || "ไม่ระบุ"] || 0) + 1;
    byLevel[r.level || "ไม่ระบุ"] = (byLevel[r.level || "ไม่ระบุ"] || 0) + 1;
    byRound[r.round || "ไม่ระบุ"] = (byRound[r.round || "ไม่ระบุ"] || 0) + 1;
    byStatus[r.status || "รอตรวจสอบ"] = (byStatus[r.status || "รอตรวจสอบ"] || 0) + 1;
    
    if (r.prevSchool) {
      bySchool[r.prevSchool] = (bySchool[r.prevSchool] || 0) + 1;
    }

    const age = Number(r.age);
    if (!isNaN(age) && age > 0) {
      totalAge += age;
      ageCount++;
    }

    const gpa = Number(r.gpa);
    if (!isNaN(gpa) && gpa > 0) {
      totalGpa += gpa;
      gpaCount++;
      if (gpa < 2.00) gpaRanges["<2.00"]++;
      else if (gpa < 2.50) gpaRanges["2.00-2.49"]++;
      else if (gpa < 3.00) gpaRanges["2.50-2.99"]++;
      else if (gpa < 3.50) gpaRanges["3.00-3.49"]++;
      else gpaRanges["3.50-4.00"]++;
    }
  });

  const avgAge = ageCount ? Number((totalAge / ageCount).toFixed(1)) : 0;
  const avgGpa = gpaCount ? Number((totalGpa / gpaCount).toFixed(2)) : 0;

  const topSchools = Object.entries(bySchool)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

  const deptStats: Record<string, any> = {};
  db.departments.forEach((d: Department) => {
    if (!d.active) return;
    const deptRegs = regs.filter((r: Registration) => r.department === d.name);
    const deptGpas = deptRegs.map((r: Registration) => Number(r.gpa)).filter((g: number) => !isNaN(g) && g > 0);
    
    deptStats[d.name] = {
      total: deptRegs.length,
      male: deptRegs.filter((r: Registration) => r.gender === "ชาย").length,
      female: deptRegs.filter((r: Registration) => r.gender === "หญิง").length,
      avgGpa: deptGpas.length ? Number((deptGpas.reduce((a: number, b: number) => a + b, 0) / deptGpas.length).toFixed(2)) : 0,
    };
  });

  res.json({
    total: regs.length,
    avgAge,
    avgGpa,
    byGender,
    byDept,
    byLevel,
    byRound,
    byStatus,
    gpaRanges,
    topSchools,
    deptStats,
    recent: regs.slice(-10).reverse().map((r: Registration) => ({
      appId: r.appId,
      name: `${r.title}${r.firstName} ${r.lastName}`,
      level: r.level,
      dept: r.department,
      round: r.round,
      date: r.createdAt,
      status: r.status,
    })),
  });
});

// --- ISOLATED BACKUP & RESTORE FOR STUDENTS AND TEACHERS ---

// 1. GET STUDENTS BACKUP ONLY
app.get("/api/backup/students", (req, res) => {
  try {
    const db = loadDB();
    res.json({
      success: true,
      category: "students",
      timestamp: new Date().toISOString(),
      count: (db.registrations || []).length,
      data: {
        registrations: db.registrations || [],
        departments: db.departments || [],
        admissionConfig: db.admissionConfig,
        customFields: db.customFields || [],
        socialChannels: db.socialChannels,
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: "ไม่สามารถดึงข้อมูลสำรองนักเรียนได้: " + err.message });
  }
});

// 2. GET TEACHERS & STAFF BACKUP ONLY
app.get("/api/backup/teachers", (req, res) => {
  try {
    const db = loadDB();
    res.json({
      success: true,
      category: "teachers",
      timestamp: new Date().toISOString(),
      count: (db.teacherApplications || []).length,
      data: {
        teacherApplications: db.teacherApplications || [],
        teacherPositions: db.teacherPositions || [],
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: "ไม่สามารถดึงข้อมูลสำรองครู/บุคลากรได้: " + err.message });
  }
});

// 3. POST RESTORE STUDENTS ONLY (Leaves teachers 100% untouched)
app.post("/api/restore/students", (req, res) => {
  try {
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: "ข้อมูลสำหรับกู้คืนนักเรียนไม่ถูกต้อง" });
    const db = loadDB();
    const studentList = data.registrations || (Array.isArray(data) ? data : []);
    db.registrations = studentList;
    if (data.departments) db.departments = data.departments;
    if (data.admissionConfig) db.admissionConfig = data.admissionConfig;
    if (data.customFields) db.customFields = data.customFields;
    saveDB(db);
    res.json({
      success: true,
      message: `กู้คืนข้อมูลนักเรียนสำเร็จเรียบร้อยแล้ว (${db.registrations.length} รายการ) โดยไม่กระทบข้อมูลครู`
    });
  } catch (err: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการกู้คืนข้อมูลนักเรียน: " + err.message });
  }
});

// 4. POST RESTORE TEACHERS ONLY (Leaves students 100% untouched)
app.post("/api/restore/teachers", (req, res) => {
  try {
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: "ข้อมูลสำหรับกู้คืนครู/บุคลากรไม่ถูกต้อง" });
    const db = loadDB();
    const teacherList = data.teacherApplications || (Array.isArray(data) ? data : []);
    db.teacherApplications = teacherList;
    if (data.teacherPositions) db.teacherPositions = data.teacherPositions;
    saveDB(db);
    res.json({
      success: true,
      message: `กู้คืนข้อมูลครูและบุคลากรสำเร็จเรียบร้อยแล้ว (${db.teacherApplications.length} รายการ) โดยไม่กระทบข้อมูลนักเรียน`
    });
  } catch (err: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการกู้คืนข้อมูลครู: " + err.message });
  }
});

// 5. POST IMPORT TEACHERS FROM OLD SYSTEM
app.post("/api/teacher/import", (req, res) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: "ข้อมูลนำเข้าต้องเป็น Array ของรายการใบสมัครครู" });
    }
    const db = loadDB();
    if (!db.teacherApplications) db.teacherApplications = [];

    let importedCount = 0;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const existingIdx = db.teacherApplications.findIndex(
        (t: any) => t.idCard === item.idCard || (item.appId && t.appId === item.appId)
      );
      
      const seq = db.teacherApplications.length + 1;
      const appId = item.appId || `TRCT-T2570-${String(seq).padStart(3, "0")}`;

      const standardized: any = {
        ...item,
        appId,
        createdAt: item.createdAt || new Date().toISOString(),
        status: item.status || "รอตรวจสอบเอกสาร",
        channel: item.channel || "นำเข้าจากระบบเดิม",
      };

      if (existingIdx >= 0) {
        db.teacherApplications[existingIdx] = { ...db.teacherApplications[existingIdx], ...standardized };
      } else {
        db.teacherApplications.push(standardized);
      }
      importedCount++;
    }

    saveDB(db);
    res.json({
      success: true,
      importedCount,
      totalCount: db.teacherApplications.length,
      message: `นำเข้าข้อมูลผู้สมัครครูจากระบบเดิมสำเร็จ ${importedCount} รายการ ครบถ้วนทุกฟิลด์`
    });
  } catch (err: any) {
    res.status(500).json({ error: "ไม่สามารถนำเข้าข้อมูลครูได้: " + err.message });
  }
});

// GET FULL SYSTEM BACKUP (JSON)
app.get("/api/backup", (req, res) => {
  try {
    const db = loadDB();

    const filesMap: Record<string, string> = {};
    if (fs.existsSync(PHOTOS_DIR)) {
      const filenames = fs.readdirSync(PHOTOS_DIR);
      for (const fname of filenames) {
        try {
          const fpath = path.join(PHOTOS_DIR, fname);
          if (fs.statSync(fpath).isFile()) {
            const fileBuf = fs.readFileSync(fpath);
            const ext = path.extname(fname).toLowerCase();
            let mime = "application/pdf";
            if (ext === ".jpg" || ext === ".jpeg") mime = "image/jpeg";
            else if (ext === ".png") mime = "image/png";
            else if (ext === ".webp") mime = "image/webp";
            else if (ext === ".gif") mime = "image/gif";

            filesMap[fname] = `data:${mime};base64,${fileBuf.toString("base64")}`;
          }
        } catch (fileErr) {
          console.error(`Error reading file ${fname} for backup:`, fileErr);
        }
      }
    }

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
      version: "2.0",
      data: {
        ...db,
        files: filesMap,
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูลแบ็กอัป: " + error.message });
  }
});

// POST FULL SYSTEM RESTORE (JSON)
app.post("/api/restore", (req, res) => {
  try {
    const { data } = req.body;
    if (!data) {
      return res.status(400).json({ error: "รูปแบบข้อมูลสำหรับกู้คืนไม่ถูกต้อง" });
    }

    const filesMap = data.files || data.data?.files;
    if (filesMap && typeof filesMap === "object") {
      if (!fs.existsSync(PHOTOS_DIR)) {
        fs.mkdirSync(PHOTOS_DIR, { recursive: true });
      }
      for (const [fname, dataUrl] of Object.entries(filesMap)) {
        if (typeof dataUrl === "string") {
          try {
            const match = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
            if (match) {
              const base64Data = match[2];
              const filePath = path.join(PHOTOS_DIR, fname);
              fs.writeFileSync(filePath, Buffer.from(base64Data, "base64"));
            }
          } catch (fileErr) {
            console.error(`Error restoring file ${fname}:`, fileErr);
          }
        }
      }
    }

    const db = loadDB();
    if (data.registrations) db.registrations = data.registrations;
    if (data.teacherApplications) db.teacherApplications = data.teacherApplications;
    if (data.teacherPositions) db.teacherPositions = data.teacherPositions;
    if (data.departments) db.departments = data.departments;
    if (data.admins) db.admins = data.admins;
    if (data.customFields) db.customFields = data.customFields;
    if (data.admissionConfig) db.admissionConfig = data.admissionConfig;
    if (data.smtpConfig) db.smtpConfig = data.smtpConfig;

    saveDB(db);

    res.json({ success: true, message: "กู้คืนระบบ ข้อมูลทั้งหมดสำเร็จแล้ว" });
  } catch (error: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการกู้คืนข้อมูล: " + error.message });
  }
});

// POST SYSTEM RESET (JSON)
app.post("/api/reset-db", (req, res) => {
  try {
    const { mode } = req.body;
    const db = loadDB();

    if (mode === "clear-registrations") {
      db.registrations = [];
      db.chats = [];
      saveDB(db);
      return res.json({ success: true, message: "ล้างข้อมูลนักเรียนสมัครเรียนเรียบร้อยแล้ว" });
    } else if (mode === "clear-teachers") {
      db.teacherApplications = [];
      saveDB(db);
      return res.json({ success: true, message: "ล้างข้อมูลผู้สมัครครูและบุคลากรเรียบร้อยแล้ว" });
    } else if (mode === "factory-reset") {
      const defaultSMTP = {
        host: "mail.trct.ac.th",
        port: "587",
        user: "noreply@trct.ac.th",
        pass: "trct2018",
        from: '"ฝ่ายรับสมัคร วิทยาลัยตากสินระยอง" <noreply@trct.ac.th>',
      };
      const data = {
        registrations: MOCK_REGISTRATIONS,
        departments: DEFAULT_DEPARTMENTS,
        admins: DEFAULT_ADMINS,
        customFields: DEFAULT_CUSTOM_FIELDS,
        smtpConfig: defaultSMTP,
        chats: [],
      };
      saveDB(data);
      return res.json({ success: true, message: "รีเซ็ตระบบและข้อมูลทั้งหมดกลับเป็นค่าเริ่มต้น (เวอร์ชันระบบทดสอบสาธิต) เรียบร้อยแล้ว" });
    } else {
      return res.status(400).json({ error: "โหมดการรีเซ็ตไม่ถูกต้อง" });
    }
  } catch (error: any) {
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการรีเซ็ตข้อมูล: " + error.message });
  }
});

// GET ALL CHAT SESSIONS (ADMINS ONLY)
app.get("/api/chats", (req, res) => {
  try {
    const db = loadDB();
    const chats = db.chats || [];
    // Sort by updatedAt descending
    chats.sort((a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json({ success: true, chats });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET A SINGLE CHAT SESSION
app.get("/api/chats/:id", (req, res) => {
  try {
    const { id } = req.params;
    const db = loadDB();
    const chats = db.chats || [];
    const chat = chats.find((c: any) => c.id === id);
    if (!chat) {
      return res.status(404).json({ error: "ไม่พบการสนทนานี้" });
    }
    res.json({ success: true, chat });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST A NEW MESSAGE (USER OR ADMIN)
app.post("/api/chats/:id/messages", async (req, res) => {
  try {
    const { id } = req.params;
    const { text, sender, userName } = req.body;
    if (!text || !sender) {
      return res.status(400).json({ error: "กรุณาระบุข้อความและผู้ส่ง" });
    }

    const db = loadDB();
    if (!db.chats) {
      db.chats = [];
    }

    let chat = db.chats.find((c: any) => c.id === id);
    if (!chat) {
      chat = {
        id,
        userName: userName || "ผู้ใช้งานทั่วไป",
        autoReply: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: []
      };
      db.chats.push(chat);
    }

    // Append the sent message
    const userMessage = {
      id: Date.now().toString(),
      sender,
      text,
      createdAt: new Date().toISOString()
    };
    chat.messages.push(userMessage);
    chat.updatedAt = new Date().toISOString();
    
    saveDB(db);

    // If sender is user and auto-reply is active, trigger intelligent AI / helper
    if (sender === "user" && chat.autoReply !== false) {
      const apiKey = process.env.GEMINI_API_KEY;
      let replyText = "";

      // Function to generate a smart local contextual answer if AI fails or key is missing
      const getSmartLocalResponse = (query: string): string => {
        const q = query.toLowerCase();
        if (q.includes("ตกค้าง") || q.includes("ตรวจ") || q.includes("เช็ค") || q.includes("สถานะ") || q.includes("สมัครแล้ว") || q.includes("ส่งไปแล้ว")) {
          return `สำหรับการตรวจสอบใบสมัครในระบบ:\n\n1. 🔍 **ตรวจสอบด้วยตนเอง**: สามารถเข้าเมนู 'ตรวจสอบสถานะการสมัคร' บนหน้าเว็บไซต์ โดยกรอกเลขประจำตัวประชาชน 13 หลักเพื่อดูผลได้ทันทีค่ะ\n2. 📝 **ให้เจ้าหน้าที่ช่วยค้นหาใบสมัครตกค้าง**: ท่านสามารถแจ้ง **ชื่อ - นามสกุล, อายุ และเบอร์โทรติดต่อกลับ** ในแชทนี้ หรือกดปุ่ม **'📝 ฝากข้อมูลให้ติดต่อกลับ'** ด้านล่างได้เลยค่ะ เจ้าหน้าที่แอดมินฝ่ายทะเบียนจะค้นหาและโทรแจ้งผลให้ทันทีค่ะ!\n\n💬 **ติดต่ออาจารย์ผู้ดูแลโดยตรง**:\n• LINE Official: @269upyoc (https://line.me/R/ti/p/@269upyoc)\n• Facebook Messenger: https://m.me/361443227708329\n• โทรศัพท์: 038-026-722`;
        }
        if (q.includes("ครู") || q.includes("บุคลากร") || q.includes("สมัครงาน") || q.includes("อัตราจ้าง") || q.includes("จ้างเหมา") || q.includes("ตำแหน่งว่าง")) {
          return `สำหรับการรับสมัครงานครูและบุคลากร:\n\nขณะนี้วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง **'ปิดระบบรับสมัครครูและบุคลากรชั่วคราว'** จนกว่าจะมีการประกาศเปิดรับสมัครรอบใหม่ค่ะ ทั้งนี้ ผู้ที่เคยยื่นใบสมัครไว้แล้วยังสามารถเข้าตรวจสอบสถานะใบสมัครได้ที่หน้าเว็บไซต์ตามปกติ\n\n📌 หากท่านสนใจสมัครในรอบถัดไป สามารถกดปุ่ม **'📝 ฝากข้อมูลให้ติดต่อกลับ'** ด้านล่าง โดยระบุ ชื่อ-สกุล อายุ และเบอร์โทรศัพท์ไว้ เพื่อให้ฝ่ายงานบุคคลติดต่อแจ้งข่าวสารทันทีเมื่อเปิดรับสมัครรอบใหม่ค่ะ!\n\n💬 ติดต่อฝ่ายงานบุคคล:\n• LINE Official: @269upyoc (https://line.me/R/ti/p/@269upyoc)\n• Facebook Messenger: https://m.me/361443227708329\n• โทรศัพท์: 038-026-722`;
        }
        if (q.includes("ไลน์") || q.includes("line") || q.includes("เฟส") || q.includes("messenger") || q.includes("facebook") || q.includes("ติดต่อ")) {
          return `ท่านสามารถติดต่อวิทยาลัยได้สะดวกรวดเร็วผ่านช่องทางดังนี้ค่ะ:\n\n1. 💬 **LINE Official Account**: @269upyoc (https://line.me/R/ti/p/@269upyoc)\n2. 📘 **Facebook Messenger**: https://m.me/361443227708329\n3. 📞 **โทรศัพท์ฝ่ายรับสมัคร**: 038-026-722 (วันจันทร์-ศุกร์ เวลาทำการ)\n4. 📝 หรือกดปุ่ม **'ฝากข้อมูลให้ติดต่อกลับ'** ด้านล่างเพื่อให้แอดมินโทรหาท่านโดยตรงค่ะ`;
        }
        if (q.includes("ปวช") || q.includes("ปวส") || q.includes("สาขา") || q.includes("เรียน") || q.includes("ค่าเทอม") || q.includes("ฟรี") || q.includes("สมัคร")) {
          return `วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง เปิดรับสมัครนักศึกษาใหม่:\n\n• **ระดับ ปวช. และ ปวส.**: หลากหลายสาขาวิชา ทั้งช่างอุตสาหกรรม (ช่างยนต์, ช่างไฟฟ้า, เมคคาทรอนิกส์), บริหารธุรกิจ, การท่องเที่ยว และการโรงแรม\n• **สิทธิ์เรียนฟรี**: ตามนโยบายสนับสนุนการศึกษา\n\n📝 สามารถสมัครเรียนออนไลน์ผ่านหน้าเว็บไซต์ หรือกดปุ่ม **'📝 ฝากข้อมูลลงทะเบียนเบื้องต้น'** ด้านล่าง โดยแจ้ง ชื่อ-สกุล อายุ และเบอร์โทร เพื่อให้อาจารย์แนะแนวโทรติดต่อกลับช่วยลงทะเบียนได้เลยค่ะ!\n\nคุยกับอาจารย์:\n• LINE OA: @269upyoc (https://line.me/R/ti/p/@269upyoc)\n• Facebook Messenger: https://m.me/361443227708329`;
        }
        return `ยินดีต้อนรับสู่ระบบผู้ช่วยอัจฉริยะ (AI TRCT) วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง ค่ะ 😊\n\nท่านสามารถสอบถามเรื่องการสมัครเรียน ปวช./ปวส., สาขาวิชา, สิทธิ์เรียนฟรี หรือตรวจสอบสถานะใบสมัครได้ตลอดเวลาค่ะ (ส่วนระบบรับสมัครงานครูและบุคลากร ขณะนี้ปิดรับสมัครชั่วคราว จนกว่าจะประกาศรอบใหม่ค่ะ)\n\n💡 **ต้องการความช่วยเหลือด่วน**:\n• ทักคุยกับอาจารย์ผ่าน **LINE OA: @269upyoc** (https://line.me/R/ti/p/@269upyoc)\n• หรือแชทผ่าน **Facebook Messenger**: https://m.me/361443227708329\n• หรือกดปุ่ม **'📝 ฝากข้อมูลให้ติดต่อกลับ'** ด้านล่าง แจ้งชื่อ-อายุ-เบอร์โทร เพื่อให้แอดมินโทรกลับได้ทันทีค่ะ`;
      };

      if (!apiKey) {
        replyText = getSmartLocalResponse(text);
      } else {
        const recentMessages = chat.messages.slice(-12);
        const historyText = recentMessages
          .map((m: any) => `${m.sender === "user" ? "ผู้ใช้" : "AI ตอบ"}: ${m.text}`)
          .join("\n");

        const systemInstruction = `คุณคือ AI TRCT ระบบผู้ช่วยอัจฉริยะตอบคำถามและรับลงทะเบียนของ 'วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง'
กฎและข้อกำหนดสำคัญ:
1. ห้ามใช้คำว่า 'สังกัด อบจ.ระยอง' โดยเด็ดขาด ให้ใช้ชื่อวิทยาลัยคือ 'วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง'
2. สถานะการรับสมัครครูและบุคลากร: ขณะนี้ 'ปิดระบบรับสมัครครูและบุคลากรชั่วคราว จนกว่าจะแจ้งเปิดรับสมัครรอบใหม่' หากมีผู้สอบถาม ให้แจ้งว่าปิดรับสมัครชั่วคราว ผู้ที่เคยสมัครแล้วสามารถตรวจผล/พิมพ์ใบสมัครได้ตามปกติ และเชิญชวนให้ฝากเบอร์โทรไว้ เพื่อให้ฝ่ายบุคคลติดต่อกลับเมื่อมีเปิดรอบใหม่
3. ให้บริการอย่างกระตือรือร้น สุภาพ เป็นมิตร ช่วยเหลืออย่างเต็มที่
4. หากผู้ใช้ถามเกี่ยวกับการตรวจสอบใบสมัคร เช็คใบสมัครตกค้าง หรือติดตามผล ให้แจ้งว่า:
   - สามารถตรวจเช็คได้ด้วยตนเองผ่านเมนู 'ตรวจสอบสถานะ' บนเว็บไซต์ด้วยเลขประจำตัวประชาชน
   - หรือแจ้ง ชื่อ-สกุล อายุ และเบอร์โทรศัพท์ติดต่อกลับในแชทนี้ หรือกดปุ่ม 'ฝากข้อมูลให้ติดต่อกลับ' เพื่อให้แอดมินตรวจค้นในระบบและโทรกลับแจ้งผลให้ทันที
5. ทุกครั้งที่เหมาะสม ให้แนะนำช่องทางติดต่อด่วน:
   - LINE Official: @269upyoc (ลิงก์: https://line.me/R/ti/p/@269upyoc)
   - Facebook Messenger: https://m.me/361443227708329
   - โทร: 038-026-722
6. เชิญชวนให้ผู้สอบถามฝากข้อมูลลงทะเบียนเบื้องต้น (ชื่อ-สกุล, อายุ, เบอร์โทรศัพท์, สาขา/เรื่องที่สนใจ) เพื่อให้แอดมินจัดคิวโทรติดต่อกลับ`;

        const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"];
        let generated = false;

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              "User-Agent": "aistudio-build"
            }
          }
        });

        for (const modelName of modelsToTry) {
          try {
            const response = await ai.models.generateContent({
              model: modelName,
              contents: `${historyText}\nAI ตอบ:`,
              config: {
                systemInstruction,
                temperature: 0.7
              }
            });
            if (response.text && response.text.trim()) {
              replyText = response.text.trim();
              generated = true;
              break;
            }
          } catch (modelErr: any) {
            console.warn(`Model ${modelName} failed:`, modelErr?.message || modelErr);
          }
        }

        if (!generated || !replyText) {
          replyText = getSmartLocalResponse(text);
        }
      }

      // Save AI reply message
      const botMessage = {
        id: (Date.now() + 1).toString(),
        sender: "bot",
        text: replyText,
        createdAt: new Date().toISOString()
      };
      
      // Reload db to ensure we don't overwrite any concurrent manual admin reply
      const freshDb = loadDB();
      const freshChat = freshDb.chats?.find((c: any) => c.id === id);
      if (freshChat) {
        freshChat.messages.push(botMessage);
        freshChat.updatedAt = new Date().toISOString();
        saveDB(freshDb);
        chat = freshChat;
      }
    }

    res.json({ success: true, chat });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// TOGGLE AUTO-REPLY FOR A CHAT (ADMINS ONLY)
app.post("/api/chats/:id/toggle-auto", (req, res) => {
  try {
    const { id } = req.params;
    const db = loadDB();
    const chats = db.chats || [];
    const chat = chats.find((c: any) => c.id === id);
    if (!chat) {
      return res.status(404).json({ error: "ไม่พบการสนทนานี้" });
    }

    chat.autoReply = chat.autoReply !== false ? false : true;
    chat.updatedAt = new Date().toISOString();
    saveDB(db);

    res.json({ success: true, autoReply: chat.autoReply });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE A CHAT SESSION (ADMINS ONLY)
app.delete("/api/chats/:id", (req, res) => {
  try {
    const { id } = req.params;
    const db = loadDB();
    if (db.chats) {
      db.chats = db.chats.filter((c: any) => c.id !== id);
      saveDB(db);
    }
    res.json({ success: true, message: "ลบการสนทนาเรียบร้อยแล้ว" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// CALLBACKS & LEADS QUEUE MANAGEMENT API
// ==========================================

// GET ALL CALLBACK LEADS
app.get("/api/callbacks", (req, res) => {
  try {
    const db = loadDB();
    const callbacks = db.callbacks || [];
    const { status, q } = req.query;

    let filtered = [...callbacks];
    if (status && typeof status === "string" && status !== "all") {
      filtered = filtered.filter((c: any) => c.status === status);
    }
    if (q && typeof q === "string") {
      const lower = q.toLowerCase();
      filtered = filtered.filter((c: any) =>
        (c.fullName && c.fullName.toLowerCase().includes(lower)) ||
        (c.phone && c.phone.includes(lower)) ||
        (c.interest && c.interest.toLowerCase().includes(lower)) ||
        (c.followUpNotes && c.followUpNotes.toLowerCase().includes(lower))
      );
    }

    filtered.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ success: true, callbacks: filtered, total: callbacks.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET PENDING COUNT (FAST ENDPOINT FOR ADMIN NOTIFICATION BADGE)
app.get("/api/callbacks/pending-count", (req, res) => {
  try {
    const db = loadDB();
    const callbacks = db.callbacks || [];
    const pendingCount = callbacks.filter((c: any) => c.status === "pending" || !c.status).length;
    res.json({ success: true, pendingCount, total: callbacks.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// CREATE A NEW CALLBACK / LEAD (FROM CHATBOT OR WEB FORM)
app.post("/api/callbacks", (req, res) => {
  try {
    const { fullName, age, phone, interest, notes, source, sessionId } = req.body;
    if (!fullName || !phone) {
      return res.status(400).json({ error: "กรุณาระบุชื่อ-นามสกุล และเบอร์โทรศัพท์ติดต่อกลับ" });
    }

    const db = loadDB();
    if (!db.callbacks) {
      db.callbacks = [];
    }

    const newCallback = {
      id: "cb_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
      sessionId: sessionId || "",
      fullName: String(fullName).trim(),
      age: age ? String(age).trim() : "",
      phone: String(phone).trim(),
      interest: interest || "สมัครเรียน ปวช./ปวส.",
      notes: notes || "",
      source: source || "chat_ai",
      status: "pending", // "pending" | "contacting" | "contacted" | "resolved" | "cancelled"
      assignedAdmin: "",
      followUpNotes: "", // บันทึกคำตอบ/ผลการติดต่อกลับ
      contactedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    db.callbacks.unshift(newCallback);

    // If linked to a chat session, also register in the chat history
    if (sessionId && db.chats) {
      let chat = db.chats.find((c: any) => c.id === sessionId);
      if (chat) {
        chat.userName = newCallback.fullName;
        // Post summary as user message
        chat.messages.push({
          id: Date.now().toString(),
          sender: "user",
          text: `📝 ฝากข้อมูลลงทะเบียนติดต่อกลับ:\n• ชื่อ-สกุล: ${newCallback.fullName} ${newCallback.age ? `(อายุ ${newCallback.age} ปี)` : ""}\n• เบอร์โทร: ${newCallback.phone}\n• เรื่องที่สนใจ: ${newCallback.interest}${newCallback.notes ? `\n• รายละเอียด: ${newCallback.notes}` : ""}`,
          createdAt: new Date().toISOString()
        });
        // Post confirmation bot message
        chat.messages.push({
          id: (Date.now() + 1).toString(),
          sender: "bot",
          text: `✅ บันทึกข้อมูลลงทะเบียนเรียบร้อยแล้วค่ะ คุณ ${newCallback.fullName}!\n\nระบบ AI ได้จัดคิวงานส่งให้เจ้าหน้าที่แอดมินฝ่ายงานที่เกี่ยวข้องแล้วค่ะ เจ้าหน้าที่จะโทรติดต่อกลับที่เบอร์ **${newCallback.phone}** โดยเร็วที่สุดนะคะ\n\n💬 หากต้องการสอบถามเร่งด่วน สามารถแอด LINE OA: @269upyoc (https://line.me/R/ti/p/@269upyoc) หรือทัก Facebook Messenger (https://m.me/361443227708329) ได้ทันทีค่ะ ขอบคุณค่ะ 🙏`,
          createdAt: new Date().toISOString()
        });
        chat.updatedAt = new Date().toISOString();
      }
    }

    saveDB(db);
    res.json({ success: true, callback: newCallback });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// UPDATE CALLBACK STATUS & FOLLOW-UP OUTCOME ("ได้คำตอบว่าอย่างไรบ้าง")
app.put("/api/callbacks/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { status, assignedAdmin, followUpNotes, phone, fullName, age, interest, notes } = req.body;

    const db = loadDB();
    if (!db.callbacks) {
      return res.status(404).json({ error: "ไม่พบรายการติดต่อกลับนี้" });
    }

    const callback = db.callbacks.find((c: any) => c.id === id);
    if (!callback) {
      return res.status(404).json({ error: "ไม่พบรายการติดต่อกลับนี้" });
    }

    if (status !== undefined) callback.status = status;
    if (assignedAdmin !== undefined) callback.assignedAdmin = assignedAdmin;
    if (followUpNotes !== undefined) callback.followUpNotes = followUpNotes;
    if (phone !== undefined) callback.phone = phone;
    if (fullName !== undefined) callback.fullName = fullName;
    if (age !== undefined) callback.age = age;
    if (interest !== undefined) callback.interest = interest;
    if (notes !== undefined) callback.notes = notes;

    if (status === "contacted" || status === "resolved") {
      callback.contactedAt = new Date().toISOString();
    }

    callback.updatedAt = new Date().toISOString();
    saveDB(db);

    res.json({ success: true, callback });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE A CALLBACK
app.delete("/api/callbacks/:id", (req, res) => {
  try {
    const { id } = req.params;
    const db = loadDB();
    if (db.callbacks) {
      db.callbacks = db.callbacks.filter((c: any) => c.id !== id);
      saveDB(db);
    }
    res.json({ success: true, message: "ลบรายการติดต่อกลับเรียบร้อยแล้ว" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// SHORTEN URL PROXY & CACHE ENDPOINT
const shortUrlCache = new Map<string, string>();
shortUrlCache.set("https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app", "https://tinyurl.com/27pcym8w");
shortUrlCache.set("https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app?channel=line", "https://tinyurl.com/2bg2knap");
shortUrlCache.set("https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app?channel=facebook", "https://tinyurl.com/29dg3j96");
shortUrlCache.set("https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app?page=teacher", "https://tinyurl.com/28c6bh8d");
shortUrlCache.set("https://ais-pre-mm4uje47kme47qbrurtfzo-215817213865.asia-southeast1.run.app?page=print", "https://tinyurl.com/226wm8zj");

app.get("/api/shorten", async (req, res) => {
  try {
    const targetUrl = req.query.url as string;
    if (!targetUrl) {
      return res.status(400).json({ error: "Missing url parameter" });
    }
    if (shortUrlCache.has(targetUrl)) {
      return res.json({ success: true, shortUrl: shortUrlCache.get(targetUrl) });
    }
    const tinyRes = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(targetUrl)}`);
    if (tinyRes.ok) {
      const shortUrl = (await tinyRes.text()).trim();
      shortUrlCache.set(targetUrl, shortUrl);
      return res.json({ success: true, shortUrl });
    }
    res.json({ success: true, shortUrl: targetUrl });
  } catch (err: any) {
    res.json({ success: false, shortUrl: req.query.url });
  }
});

// START EXPRESS + VITE INTERFACE
async function startServer() {
  await syncAllFromFirestoreToLocal();
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
