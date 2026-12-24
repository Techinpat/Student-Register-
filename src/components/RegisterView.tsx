import React, { useState, useEffect, useRef } from "react";
import { Check, ArrowRight, ArrowLeft, Upload, FileText, BadgeCheck, AlertCircle, Eye, RefreshCw, ShieldCheck, Save, BookmarkCheck } from "lucide-react";
import { Department, CustomField, Registration, formatThaiBirthDateFull } from "../types";
import { saveRegistrationToFirestore } from "../lib/firebase";

const compressImage = (file: File, maxWidth = 900, maxHeight = 900, quality = 0.6): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      if (file.size > 700 * 1024) {
        reject(new Error("สำหรับไฟล์ PDF กรุณาใช้ไฟล์ขนาดไม่เกิน 700KB หรือแนะนำให้ถ่ายภาพเอกสารเป็นไฟล์รูปภาพ (JPG/PNG) ซึ่งระบบจะย่อขนาดให้อัตโนมัติ"));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedBase64 = canvas.toDataURL("image/jpeg", quality);
          resolve(compressedBase64);
        } else {
          resolve(event.target?.result as string);
        }
      };
      img.onerror = () => {
        resolve(event.target?.result as string);
      };
      img.src = event.target?.result as string;
    };
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
};

interface RegisterViewProps {
  initialParams?: Record<string, string>;
  departments: Department[];
  customFields: CustomField[];
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

export default function RegisterView({ initialParams, departments, customFields, onNavigate }: RegisterViewProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successAppId, setSuccessAppId] = useState<string | null>(null);
  const [submissionEmailResult, setSubmissionEmailResult] = useState<any>(null);
  const [copyEmailInput, setCopyEmailInput] = useState("");
  const [sendingCopyEmail, setSendingCopyEmail] = useState(false);
  const [copyEmailMessage, setCopyEmailMessage] = useState<string | null>(null);

  // Form states
  const [botHoneypot, setBotHoneypot] = useState("");
  const [captchaNum1, setCaptchaNum1] = useState(() => Math.floor(Math.random() * 8) + 3);
  const [captchaNum2, setCaptchaNum2] = useState(() => Math.floor(Math.random() * 8) + 2);
  const [captchaUserAnswer, setCaptchaUserAnswer] = useState("");

  const refreshCaptcha = () => {
    setCaptchaNum1(Math.floor(Math.random() * 8) + 3);
    setCaptchaNum2(Math.floor(Math.random() * 8) + 2);
    setCaptchaUserAnswer("");
  };

  const [form, setForm] = useState({
    academicYear: initialParams?.year || "2570",
    round: (initialParams?.round && !initialParams.round.includes("โควตา"))
      ? initialParams.round
      : "รอบทั่วไป โรงเรียนเครือข่าย",
    channel: (initialParams?.channel?.includes("telegram") || initialParams?.utm_source?.includes("telegram"))
      ? "Telegram Bot"
      : (initialParams?.channel?.includes("line") || initialParams?.utm_source?.includes("line"))
      ? "LINE OA"
      : (initialParams?.channel === "facebook" || initialParams?.utm_source === "facebook" || initialParams?.utm_source === "messenger")
      ? "Facebook Messenger"
      : (initialParams?.channel || "Web Direct"),
    level: initialParams?.level || "ปวช.",
    department: initialParams?.dept || "",
    deptCode: initialParams?.deptCode || "",
    title: "นาย",
    firstName: "",
    lastName: "",
    firstNameEn: "",
    lastNameEn: "",
    gender: "ชาย",
    birthDate: "",
    age: 15,
    idCard: "",
    nationality: "ไทย",
    ethnicity: "ไทย",
    religion: "พุทธ",
    congenitalDisease: "",
    bloodGroup: "O",
    weight: "",
    height: "",
    disability: "",
    specialAbility: "",
    hobby: "",
    addressNo: "",
    moo: "",
    soi: "",
    road: "",
    subdistrict: "",
    district: "",
    province: "ระยอง",
    zipcode: "",
    contactAddressSame: true,
    contactAddressNo: "",
    contactMoo: "",
    contactSoi: "",
    contactRoad: "",
    contactSubdistrict: "",
    contactDistrict: "",
    contactProvince: "ระยอง",
    contactZipcode: "",
    phone: "",
    lineId: "",
    email: "",
    nameChangedDetail: "",
    prevSchool: "",
    prevSchoolProvince: "ระยอง",
    eduLevel: "ม.3",
    prevMajor: "",
    gradYear: "2569",
    gpa: "",
    fatherName: "",
    fatherOccupation: "",
    fatherIncome: "",
    fatherPhone: "",
    motherName: "",
    motherOccupation: "",
    motherIncome: "",
    motherPhone: "",
    familyStatus: "อยู่ร่วมกัน",
    livingWith: "อาศัยอยู่กับบิดามารดา",
    guardianName: "",
    guardianRelation: "บิดา",
    guardianPhone: "",
    refPersonName: "",
    refPersonRelation: "",
    refPersonPhone: "",
    customFields: {} as Record<string, any>,
    pdpaConsentRequired: false,
    pdpaConsentMedia: false,
    pdpaConsentMarketing: false,
    pdpaStudentSignatureName: "",
    pdpaGuardianSignatureName: "",
    pdpaMaskingAcknowledged: false,
  });

  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States for Good Conduct Document Upload and Network School lists
  const [goodConductDocBase64, setGoodConductDocBase64] = useState<string | null>(null);
  const [goodConductDocName, setGoodConductDocName] = useState<string | null>(null);
  const conductFileInputRef = useRef<HTMLInputElement>(null);

  const [transcriptDocBase64, setTranscriptDocBase64] = useState<string | null>(null);
  const [transcriptDocName, setTranscriptDocName] = useState<string | null>(null);
  const transcriptFileInputRef = useRef<HTMLInputElement>(null);

  const [idCardDocBase64, setIdCardDocBase64] = useState<string | null>(null);
  const [idCardDocName, setIdCardDocName] = useState<string | null>(null);
  const idCardFileInputRef = useRef<HTMLInputElement>(null);

  const [houseRegDocBase64, setHouseRegDocBase64] = useState<string | null>(null);
  const [houseRegDocName, setHouseRegDocName] = useState<string | null>(null);
  const houseRegFileInputRef = useRef<HTMLInputElement>(null);

  const [parentIdCardDocBase64, setParentIdCardDocBase64] = useState<string | null>(null);
  const [parentIdCardDocName, setParentIdCardDocName] = useState<string | null>(null);
  const parentIdCardFileInputRef = useRef<HTMLInputElement>(null);

  const [sportsDocBase64, setSportsDocBase64] = useState<string | null>(null);
  const [sportsDocName, setSportsDocName] = useState<string | null>(null);
  const sportsFileInputRef = useRef<HTMLInputElement>(null);

  // State for Pending Documents ("รอเอกสาร")
  const [isPendingDocuments, setIsPendingDocuments] = useState(false);
  const [pendingDocReason, setPendingDocReason] = useState("");

  // Draft Save & Restore State
  const DRAFT_STORAGE_KEY = "TRCT_REGISTER_DRAFT_V1";
  const [draftBannerVisible, setDraftBannerVisible] = useState(false);
  const [savedDraftData, setSavedDraftData] = useState<any>(null);
  const [draftToast, setDraftToast] = useState<string | null>(null);
  const [lastAutoSaved, setLastAutoSaved] = useState<string | null>(null);
  const isInitialMount = useRef(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.form) {
          setSavedDraftData(parsed);
          setDraftBannerVisible(true);
        }
      }
    } catch (err) {
      console.error("Failed to parse saved draft:", err);
    }
  }, []);

  const handleSaveDraft = () => {
    try {
      const draftObj = {
        currentStep,
        form,
        schoolSelection,
        customSchoolName,
        birthDay,
        birthMonth,
        birthYearBE,
        isPendingDocuments,
        pendingDocReason,
        photoBase64,
        photoPreview,
        goodConductDocBase64,
        goodConductDocName,
        transcriptDocBase64,
        transcriptDocName,
        idCardDocBase64,
        idCardDocName,
        houseRegDocBase64,
        houseRegDocName,
        parentIdCardDocBase64,
        parentIdCardDocName,
        sportsDocBase64,
        sportsDocName,
        savedAt: new Date().toLocaleString("th-TH", {
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftObj));
      setDraftToast("💾 บันทึกร่างข้อมูลลงบนอุปกรณ์ของคุณเรียบร้อยแล้ว!");
      setTimeout(() => setDraftToast(null), 4000);
    } catch (err) {
      console.error("Draft save error:", err);
      alert("ไม่สามารถบันทึกร่างได้ เนื่องจากขนาดข้อมูลไฟล์แนบอาจเกินความจุของเบราว์เซอร์");
    }
  };

  const handleRestoreDraft = () => {
    if (!savedDraftData) return;
    try {
      if (savedDraftData.form) setForm(savedDraftData.form);
      if (savedDraftData.currentStep) setCurrentStep(savedDraftData.currentStep);
      if (savedDraftData.schoolSelection) setSchoolSelection(savedDraftData.schoolSelection);
      if (savedDraftData.customSchoolName) setCustomSchoolName(savedDraftData.customSchoolName);
      if (savedDraftData.birthDay) setBirthDay(savedDraftData.birthDay);
      if (savedDraftData.birthMonth) setBirthMonth(savedDraftData.birthMonth);
      if (savedDraftData.birthYearBE) setBirthYearBE(savedDraftData.birthYearBE);
      if (savedDraftData.isPendingDocuments !== undefined) setIsPendingDocuments(savedDraftData.isPendingDocuments);
      if (savedDraftData.pendingDocReason) setPendingDocReason(savedDraftData.pendingDocReason);

      if (savedDraftData.photoBase64) setPhotoBase64(savedDraftData.photoBase64);
      if (savedDraftData.photoPreview) setPhotoPreview(savedDraftData.photoPreview);
      if (savedDraftData.goodConductDocBase64) setGoodConductDocBase64(savedDraftData.goodConductDocBase64);
      if (savedDraftData.goodConductDocName) setGoodConductDocName(savedDraftData.goodConductDocName);
      if (savedDraftData.transcriptDocBase64) setTranscriptDocBase64(savedDraftData.transcriptDocBase64);
      if (savedDraftData.transcriptDocName) setTranscriptDocName(savedDraftData.transcriptDocName);
      if (savedDraftData.idCardDocBase64) setIdCardDocBase64(savedDraftData.idCardDocBase64);
      if (savedDraftData.idCardDocName) setIdCardDocName(savedDraftData.idCardDocName);
      if (savedDraftData.houseRegDocBase64) setHouseRegDocBase64(savedDraftData.houseRegDocBase64);
      if (savedDraftData.houseRegDocName) setHouseRegDocName(savedDraftData.houseRegDocName);
      if (savedDraftData.parentIdCardDocBase64) setParentIdCardDocBase64(savedDraftData.parentIdCardDocBase64);
      if (savedDraftData.parentIdCardDocName) setParentIdCardDocName(savedDraftData.parentIdCardDocName);
      if (savedDraftData.sportsDocBase64) setSportsDocBase64(savedDraftData.sportsDocBase64);
      if (savedDraftData.sportsDocName) setSportsDocName(savedDraftData.sportsDocName);

      setDraftBannerVisible(false);
      setDraftToast("📥 โหลดร่างข้อมูลเดิมกลับมาทำรายการต่อเรียบร้อยแล้ว!");
      setTimeout(() => setDraftToast(null), 4000);
    } catch (err) {
      console.error("Error restoring draft:", err);
    }
  };

  const handleClearDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    setDraftBannerVisible(false);
    setSavedDraftData(null);
  };

  const handleConductUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setGoodConductDocBase64(base64);
          setGoodConductDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing conduct file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const handleTranscriptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setTranscriptDocBase64(base64);
          setTranscriptDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing transcript file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const handleIdCardUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setIdCardDocBase64(base64);
          setIdCardDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing ID card file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const handleHouseRegUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setHouseRegDocBase64(base64);
          setHouseRegDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing house registration file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const handleParentIdCardUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setParentIdCardDocBase64(base64);
          setParentIdCardDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing parent ID card file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const handleSportsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์เอกสารห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setSportsDocBase64(base64);
          setSportsDocName(file.name);
        })
        .catch((err) => {
          console.error("Error compressing sports document file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  const NETWORK_SCHOOL_GROUPS = [
    {
      category: "สังกัด สพป. ระยอง เขต 1",
      schools: [
        "โรงเรียนชุมชนวัดบ้านแลง",
        "โรงเรียนชุมชนวัดทับมา",
        "โรงเรียนบ้านบึงต้นชัน",
        "โรงเรียนวัดปทุมาวาส",
        "โรงเรียนวัดห้วงหิน",
        "โรงเรียนชุมชนวัดหนองคอกหมู",
        "โรงเรียนวัดหนองพะวา",
        "โรงเรียนวัดตะพงนอก",
        "โรงเรียนบ้านหนองฆ้อ",
        "โรงเรียนบ้านคลองขนุน",
        "โรงเรียนวัดในไร่",
        "โรงเรียนวัดท่าเรือ",
      ]
    },
    {
      category: "สังกัด สพม. ชลบุรี-ระยอง (มัธยมปลาย)",
      schools: [
        "โรงเรียนบ้านค่าย",
        "โรงเรียนเพรักษมาตาวิทยา",
        "โรงเรียนวัดป่าประดู่",
        "โรงเรียนระยองวิทยาคมปากน้ำ",
      ]
    },
    {
      category: "สังกัดเทศบาลนครระยอง",
      schools: [
        "โรงเรียนนครระยองวิทยาคม (วัดโขดใต้)",
      ]
    },
    {
      category: "สังกัดองค์การบริหารส่วนจังหวัดระยอง",
      schools: [
        "โรงเรียนมัธยมตากสินระยอง",
      ]
    }
  ];

  const ALL_NETWORK_SCHOOLS = NETWORK_SCHOOL_GROUPS.flatMap((g) => g.schools);

  const [schoolSelection, setSchoolSelection] = useState("");
  const [customSchoolName, setCustomSchoolName] = useState("");

  useEffect(() => {
    if (form.prevSchool) {
      if (ALL_NETWORK_SCHOOLS.includes(form.prevSchool)) {
        setSchoolSelection(form.prevSchool);
      } else {
        setSchoolSelection("อื่นๆ");
        setCustomSchoolName(form.prevSchool);
      }
    }
  }, []);

  // Local birth date selection states to prevent selection reset bugs
  const [birthDay, setBirthDay] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthYearBE, setBirthYearBE] = useState("");

  // Background Continuous Auto-save effect
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (currentStep === 7) return; // Don't save draft once successfully registered

    const timer = setTimeout(() => {
      try {
        const hasContent = 
          form.firstName || 
          form.lastName || 
          form.idCard || 
          form.phone || 
          photoBase64 || 
          currentStep > 1;

        if (hasContent) {
          const nowStr = new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
          const draftObj = {
            currentStep,
            form,
            schoolSelection,
            customSchoolName,
            birthDay,
            birthMonth,
            birthYearBE,
            isPendingDocuments,
            pendingDocReason,
            photoBase64,
            photoPreview,
            goodConductDocBase64,
            goodConductDocName,
            transcriptDocBase64,
            transcriptDocName,
            idCardDocBase64,
            idCardDocName,
            houseRegDocBase64,
            houseRegDocName,
            parentIdCardDocBase64,
            parentIdCardDocName,
            sportsDocBase64,
            sportsDocName,
            savedAt: nowStr,
          };
          localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftObj));
          setLastAutoSaved(nowStr);
        }
      } catch (err) {
        console.warn("Autosave draft skipped due to storage limits:", err);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [
    currentStep,
    form,
    schoolSelection,
    customSchoolName,
    birthDay,
    birthMonth,
    birthYearBE,
    isPendingDocuments,
    pendingDocReason,
    photoBase64,
    photoPreview,
    goodConductDocBase64,
    goodConductDocName,
    transcriptDocBase64,
    transcriptDocName,
    idCardDocBase64,
    idCardDocName,
    houseRegDocBase64,
    houseRegDocName,
    parentIdCardDocBase64,
    parentIdCardDocName,
    sportsDocBase64,
    sportsDocName,
  ]);

  // Sync contact address fields from registered address if contactAddressSame is true
  useEffect(() => {
    if (form.contactAddressSame) {
      setForm((prev) => ({
        ...prev,
        contactAddressNo: prev.addressNo,
        contactMoo: prev.moo,
        contactSoi: prev.soi,
        contactRoad: prev.road,
        contactSubdistrict: prev.subdistrict,
        contactDistrict: prev.district,
        contactProvince: prev.province,
        contactZipcode: prev.zipcode,
      }));
    }
  }, [
    form.contactAddressSame,
    form.addressNo,
    form.moo,
    form.soi,
    form.road,
    form.subdistrict,
    form.district,
    form.province,
    form.zipcode,
  ]);

  // Auto-sync guardian & PDPA signature details when livingWith or parent details change
  useEffect(() => {
    setForm((prev) => {
      let updatedGuardianName = prev.guardianName;
      let updatedGuardianPhone = prev.guardianPhone;
      let updatedGuardianRelation = prev.guardianRelation;

      if (prev.livingWith === "อาศัยอยู่กับบิดามารดา" || prev.livingWith === "บิดา") {
        updatedGuardianName = prev.fatherName || prev.guardianName;
        updatedGuardianPhone = prev.fatherPhone || prev.guardianPhone;
        updatedGuardianRelation = "บิดา";
      } else if (prev.livingWith === "มารดา") {
        updatedGuardianName = prev.motherName || prev.guardianName;
        updatedGuardianPhone = prev.motherPhone || prev.guardianPhone;
        updatedGuardianRelation = "มารดา";
      }

      const updatedPdpaGuardian = (!prev.pdpaGuardianSignatureName || prev.pdpaGuardianSignatureName === prev.guardianName)
        ? (updatedGuardianName || prev.pdpaGuardianSignatureName)
        : prev.pdpaGuardianSignatureName;

      const studentFullName = `${prev.title ? prev.title + ' ' : ''}${prev.firstName} ${prev.lastName}`.trim();
      const updatedPdpaStudent = (!prev.pdpaStudentSignatureName || prev.pdpaStudentSignatureName === studentFullName)
        ? (studentFullName || prev.pdpaStudentSignatureName)
        : prev.pdpaStudentSignatureName;

      if (
        updatedGuardianName !== prev.guardianName ||
        updatedGuardianPhone !== prev.guardianPhone ||
        updatedGuardianRelation !== prev.guardianRelation ||
        updatedPdpaGuardian !== prev.pdpaGuardianSignatureName ||
        updatedPdpaStudent !== prev.pdpaStudentSignatureName
      ) {
        return {
          ...prev,
          guardianName: updatedGuardianName,
          guardianPhone: updatedGuardianPhone,
          guardianRelation: updatedGuardianRelation,
          pdpaGuardianSignatureName: updatedPdpaGuardian,
          pdpaStudentSignatureName: updatedPdpaStudent,
        };
      }
      return prev;
    });
  }, [
    form.livingWith,
    form.fatherName,
    form.fatherPhone,
    form.motherName,
    form.motherPhone,
    form.title,
    form.firstName,
    form.lastName,
  ]);

  const handleLivingWithChange = (val: string) => {
    setForm((prev) => {
      let name = prev.guardianName;
      let phone = prev.guardianPhone;
      let rel = prev.guardianRelation;

      if (val === "อาศัยอยู่กับบิดามารดา" || val === "บิดา") {
        name = prev.fatherName;
        phone = prev.fatherPhone;
        rel = "บิดา";
      } else if (val === "มารดา") {
        name = prev.motherName;
        phone = prev.motherPhone;
        rel = "มารดา";
      } else if (val === "ผู้อื่น") {
        if (prev.guardianRelation === "บิดา" || prev.guardianRelation === "มารดา") {
          name = "";
          phone = "";
          rel = "ปู่ย่าตายาย";
        }
      }

      return {
        ...prev,
        livingWith: val,
        guardianName: name,
        guardianPhone: phone,
        guardianRelation: rel,
        pdpaGuardianSignatureName: name || prev.pdpaGuardianSignatureName,
      };
    });
  };

  // Auto-set department from parameters if present
  useEffect(() => {
    if (initialParams?.level) {
      const deptsForLevel = departments.filter((d) => d.level === initialParams.level && d.active);
      const matched = deptsForLevel.find((d) => d.name === initialParams.dept);
      
      setForm((prev) => ({
        ...prev,
        level: initialParams.level || "ปวช.",
        department: matched ? matched.name : (deptsForLevel[0]?.name || ""),
        deptCode: matched ? matched.code : (deptsForLevel[0]?.code || ""),
      }));
    } else {
      // Set first active department of current level
      const deptsForLevel = departments.filter((d) => d.level === form.level && d.active);
      if (deptsForLevel.length > 0 && !form.department) {
        setForm((prev) => ({
          ...prev,
          department: deptsForLevel[0].name,
          deptCode: deptsForLevel[0].code,
        }));
      }
    }
  }, [form.level, departments, initialParams]);

  // Handle department change -> set code
  const handleLevelChange = (level: string) => {
    const filtered = departments.filter((d) => d.level === level && d.active);
    setForm((prev) => ({
      ...prev,
      level,
      department: filtered[0]?.name || "",
      deptCode: filtered[0]?.code || "",
    }));
  };

  const handleDeptChange = (deptName: string) => {
    const matched = departments.find((d) => d.name === deptName && d.level === form.level);
    setForm((prev) => ({
      ...prev,
      department: deptName,
      deptCode: matched ? matched.code : "",
    }));
  };

  // Calculate age when birthDate changes
  useEffect(() => {
    if (form.birthDate) {
      const birth = new Date(form.birthDate);
      if (!isNaN(birth.getTime())) {
        const today = new Date();
        let calculatedAge = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
          calculatedAge--;
        }
        setForm((prev) => ({ ...prev, age: Math.max(calculatedAge, 1) }));
      }
    }
  }, [form.birthDate]);

  // Helper to parse birthDate (YYYY-MM-DD) into day, month, and year (B.E.)
  const parseBirthDate = (dateStr: string) => {
    if (!dateStr) return { day: "", month: "", yearBE: "" };
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return {
          day: d.toString(),
          month: m.toString(),
          yearBE: (y + 543).toString(),
        };
      }
    }
    return { day: "", month: "", yearBE: "" };
  };

  // Helper to change individual parts of the date
  const handleDateChange = (type: 'day' | 'month' | 'year', value: string) => {
    let nextDay = birthDay;
    let nextMonth = birthMonth;
    let nextYear = birthYearBE;

    if (type === 'day') {
      setBirthDay(value);
      nextDay = value;
    } else if (type === 'month') {
      setBirthMonth(value);
      nextMonth = value;
    } else if (type === 'year') {
      setBirthYearBE(value);
      nextYear = value;
    }

    if (nextDay && nextMonth && nextYear) {
      const yearAD = parseInt(nextYear, 10) - 543;
      const monthStr = nextMonth.padStart(2, "0");
      const dayStr = nextDay.padStart(2, "0");
      const combinedDate = `${yearAD}-${monthStr}-${dayStr}`;
      setForm((prev) => ({ ...prev, birthDate: combinedDate }));
    } else {
      setForm((prev) => ({ ...prev, birthDate: "" }));
    }
  };

  // Handle standard input change
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  // Handle custom fields change
  const handleCustomFieldChange = (fieldId: string, value: any) => {
    setForm((prev) => ({
      ...prev,
      customFields: { ...prev.customFields, [fieldId]: value },
    }));
  };

  // Handle file photo upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        alert("ขนาดไฟล์รูปภาพห้ามเกิน 15MB");
        return;
      }
      compressImage(file)
        .then((base64) => {
          setPhotoPreview(base64);
          setPhotoBase64(base64);
        })
        .catch((err) => {
          console.error("Error compressing photo file:", err);
          alert("เกิดข้อผิดพลาดในการประมวลผลไฟล์รูปภาพ กรุณาลองใหม่อีกครั้ง");
        });
    }
  };

  // Steps indicator configuration
  const steps = [
    { num: 1, label: "เลือกหลักสูตร" },
    { num: 2, label: "ความยินยอม PDPA" },
    { num: 3, label: "ข้อมูลส่วนตัว" },
    { num: 4, label: "ประวัติการศึกษา" },
    { num: 5, label: "ครอบครัว & ผู้ปกครอง" },
    { num: 6, label: "ยืนยันใบสมัคร" },
  ];

  const validateStep = (stepNum: number) => {
    setError(null);
    if (stepNum === 1) {
      if (!form.department) {
        setError("กรุณาเลือกสาขาวิชาที่ต้องการสมัคร");
        return false;
      }
    } else if (stepNum === 2) {
      // Step 2 is PDPA Consent Form
      if (!form.pdpaConsentRequired) {
        setError("ท่านต้องติ๊กเลือก 'ยินยอมให้จัดเก็บและประมวลผลข้อมูลส่วนบุคคล' เพื่อใช้ในการสมัครเข้าศึกษาต่อ");
        return false;
      }
      if (!form.pdpaStudentSignatureName.trim()) {
        setError("กรุณาระบุชื่อ-นามสกุลของผู้สมัครเพื่อลงนามความยินยอม");
        return false;
      }
      if (!form.pdpaGuardianSignatureName.trim()) {
        setError("กรุณาระบุชื่อ-นามสกุลของผู้ปกครองร่วมเพื่อลงนามความยินยอมร่วมกัน");
        return false;
      }
    } else if (stepNum === 3) {
      // Step 3 is Personal Information
      if (!form.firstName.trim() || !form.lastName.trim()) {
        setError("กรุณากรอกชื่อจริงและนามสกุลจริงภาษาไทย");
        return false;
      }
      if (!form.birthDate) {
        setError("กรุณาระบุวันเดือนปีเกิด");
        return false;
      }
      if (form.idCard.length !== 13 || isNaN(Number(form.idCard))) {
        setError("กรุณากรอกเลขบัตรประชาชนให้ครบ 13 หลัก และระบุเฉพาะตัวเลข");
        return false;
      }
      if (!form.phone.trim() || form.phone.length < 9) {
        setError("กรุณากรอกเบอร์โทรศัพท์สำหรับติดต่อกลับให้ถูกต้อง");
        return false;
      }
      // บังคับกรอกที่อยู่ตามทะเบียนบ้าน
      if (!form.addressNo.trim()) {
        setError("กรุณากรอกที่อยู่ตามทะเบียนบ้าน: บ้านเลขที่");
        return false;
      }
      if (!form.subdistrict.trim()) {
        setError("กรุณากรอกที่อยู่ตามทะเบียนบ้าน: ตำบล / แขวง");
        return false;
      }
      if (!form.district.trim()) {
        setError("กรุณากรอกที่อยู่ตามทะเบียนบ้าน: อำเภอ / เขต");
        return false;
      }
      if (!form.province.trim()) {
        setError("กรุณากรอกที่อยู่ตามทะเบียนบ้าน: จังหวัด");
        return false;
      }
      if (!form.zipcode.trim() || form.zipcode.length !== 5 || isNaN(Number(form.zipcode))) {
        setError("กรุณากรอกที่อยู่ตามทะเบียนบ้าน: รหัสไปรษณีย์ 5 หลักให้ถูกต้อง");
        return false;
      }
      // บังคับกรอกที่อยู่ที่ติดต่อได้ (กรณีไม่เหมือนทะเบียนบ้าน)
      if (!form.contactAddressSame) {
        if (!form.contactAddressNo.trim()) {
          setError("กรุณากรอกที่อยู่ที่ติดต่อได้: บ้านเลขที่");
          return false;
        }
        if (!form.contactSubdistrict.trim()) {
          setError("กรุณากรอกที่อยู่ที่ติดต่อได้: ตำบล / แขวง");
          return false;
        }
        if (!form.contactDistrict.trim()) {
          setError("กรุณากรอกที่อยู่ที่ติดต่อได้: อำเภอ / เขต");
          return false;
        }
        if (!form.contactProvince.trim()) {
          setError("กรุณากรอกที่อยู่ที่ติดต่อได้: จังหวัด");
          return false;
        }
        if (!form.contactZipcode.trim() || form.contactZipcode.length !== 5 || isNaN(Number(form.contactZipcode))) {
          setError("กรุณากรอกที่อยู่ที่ติดต่อได้: รหัสไปรษณีย์ 5 หลักให้ถูกต้อง");
          return false;
        }
      }
    } else if (stepNum === 4) {
      if (!form.prevSchool.trim()) {
        setError("กรุณากรอกชื่อโรงเรียนเดิม");
        return false;
      }
      if (!isPendingDocuments) {
        if (!transcriptDocBase64) {
          setError("กรุณาอัปโหลดระเบียนแสดงผลการเรียน (ปพ.1) หรือสวิตช์เลือก 'ขอสมัครแบบรอเอกสาร'");
          return false;
        }
        if (!idCardDocBase64) {
          setError("กรุณาอัปโหลดสำเนาบัตรประชาชนผู้สมัคร หรือสวิตช์เลือก 'ขอสมัครแบบรอเอกสาร'");
          return false;
        }
        if (!houseRegDocBase64) {
          setError("กรุณาอัปโหลดสำเนาทะเบียนบ้าน หรือสวิตช์เลือก 'ขอสมัครแบบรอเอกสาร'");
          return false;
        }
        if (!goodConductDocBase64) {
          setError("กรุณาอัปโหลดเอกสารหนังสือรับรองความประพฤติ หรือสวิตช์เลือก 'ขอสมัครแบบรอเอกสาร'");
          return false;
        }
        if (!parentIdCardDocBase64) {
          setError("กรุณาอัปโหลดสำเนาบัตรประชาชนผู้ปกครอง หรือสวิตช์เลือก 'ขอสมัครแบบรอเอกสาร'");
          return false;
        }
      }
      const gpaNum = Number(form.gpa);
      if (!form.gpa || isNaN(gpaNum) || gpaNum < 0 || gpaNum > 4.0) {
        setError("กรุณากรอกเกรดเฉลี่ยสะสม (GPAX) ระหว่าง 0.00 ถึง 4.00 ให้ถูกต้อง");
        return false;
      }
    } else if (stepNum === 5) {
      if (!form.fatherName.trim()) {
        setError("กรุณากรอกชื่อ-นามสกุลจริงของบิดา");
        return false;
      }
      if (!form.motherName.trim()) {
        setError("กรุณากรอกชื่อ-นามสกุลจริงของมารดา");
        return false;
      }
      if (!form.refPersonName.trim()) {
        setError("กรุณากรอกชื่อ-นามสกุล บุคคลอ้างอิงหรือผู้ที่สามารถติดต่อได้");
        return false;
      }
      if (!form.refPersonRelation.trim()) {
        setError("กรุณาระบุความสัมพันธ์กับบุคคลอ้างอิง");
        return false;
      }
      if (!form.refPersonPhone.trim() || form.refPersonPhone.length < 9) {
        setError("กรุณากรอกเบอร์โทรศัพท์บุคคลอ้างอิงให้ถูกต้อง");
        return false;
      }

      // Validate active custom fields that are required
      const missingRequired = customFields
        .filter((cf) => cf.active && cf.required)
        .find((cf) => !form.customFields[cf.id]);
      
      if (missingRequired) {
        setError(`กรุณากรอกข้อมูลฟิลด์เพิ่มเติม: ${missingRequired.label}`);
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const prevStep = () => {
    setError(null);
    setCurrentStep((prev) => prev - 1);
  };

  const handleSubmit = async () => {
    // 1. Anti-Bot Honeypot Trap check
    if (botHoneypot) {
      console.warn("Bot detected via honeypot trap.");
      setError("การส่งข้อมูลล้มเหลวเนื่องจากระบบตรวจพบพฤติกรรมสแปมอัตโนมัติ (Anti-Bot)");
      return;
    }

    // 2. Anti-Bot Math CAPTCHA Challenge check
    const expectedSum = captchaNum1 + captchaNum2;
    if (parseInt(captchaUserAnswer.trim()) !== expectedSum) {
      setError(`คำตอบยืนยันระบบป้องกันบอทไม่ถูกต้อง (${captchaNum1} + ${captchaNum2} = ?) กรุณาลองใหม่อีกครั้ง`);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const payload = {
      ...form,
      isPendingDocuments,
      pendingDocReason,
      status: isPendingDocuments ? "รอเอกสาร" : "รอตรวจสอบ",
      botHoneypot,
      gpa: Number(form.gpa),
      age: Number(form.age),
      photoBase64, // will be parsed server-side
      goodConductDocBase64, // will be parsed server-side
      goodConductDocName,
      transcriptDocBase64,
      transcriptDocName,
      idCardDocBase64,
      idCardDocName,
      houseRegDocBase64,
      houseRegDocName,
      parentIdCardDocBase64,
      parentIdCardDocName,
      sportsDocBase64,
      sportsDocName,
    };

    try {
      const response = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorMsg = "เกิดข้อผิดพลาดในการส่งข้อมูลสมัครเรียน";
        try {
          const errorData = await response.json();
          errorMsg = errorData.error || errorMsg;
        } catch (e) {
          errorMsg = `เกิดข้อผิดพลาดรหัส ${response.status} (ขนาดไฟล์รูปภาพและเอกสารของคุณอาจใหญ่เกินไปทำให้ระบบเซิร์ฟเวอร์ปฏิเสธการอัปโหลด กรุณาลองอัปโหลดรูปภาพที่มีขนาดเล็กลง หรือลองใช้ภาพที่มีขนาดเล็กลง)`;
        }
        throw new Error(errorMsg);
      }

      const result = await response.json();
      if (result.success) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        // Persist permanently to Google Cloud Firestore
        if (result.registration) {
          try {
            await saveRegistrationToFirestore(result.registration);
          } catch (e) {
            console.error("Firestore save error:", e);
          }
        }

        // Store applicant session so it stays remembered across navigation & tabs
        try {
          const applicantObj = result.registration || {
            appId: result.appId,
            idCard: form.idCard,
            title: form.title,
            firstName: form.firstName,
            lastName: form.lastName,
            level: form.level,
            department: form.department,
            academicYear: form.academicYear,
            status: isPendingDocuments ? "รอเอกสาร" : "รอตรวจสอบ",
          };
          localStorage.setItem("trct_applicant_session", JSON.stringify(applicantObj));
          window.dispatchEvent(new Event("trct_applicant_session_changed"));
        } catch (e) {
          console.error("Failed to save applicant session:", e);
        }

        setSuccessAppId(result.appId);
        setSubmissionEmailResult(result.emailResult || null);
        setCopyEmailInput(form.email || "");
        setCurrentStep(7); // Success screen (was 6)
      } else {
        throw new Error(result.error || "เกิดข้อผิดพลาดในการส่งข้อมูลสมัครเรียน");
      }
    } catch (err: any) {
      setError(err.message || "ไม่สามารถเชื่อมต่อเครื่องเซิร์ฟเวอร์หลักได้");
    } finally {
      setLoading(false);
    }
  };

  const handleSendApplicationCopyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!successAppId) return;
    if (!copyEmailInput.trim() || !copyEmailInput.includes("@")) {
      setCopyEmailMessage("⚠️ กรุณาระบุที่อยู่อีเมลที่ถูกต้อง เช่น student@gmail.com");
      return;
    }
    setSendingCopyEmail(true);
    setCopyEmailMessage(null);
    try {
      const res = await fetch(`/api/registrations/${encodeURIComponent(successAppId)}/resend-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "confirmation",
          targetEmail: copyEmailInput.trim(),
          sendToCollege: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.registration) {
          saveRegistrationToFirestore(data.registration).catch(() => {});
        }
        setSubmissionEmailResult(data.emailResult || null);
        setCopyEmailMessage(`✅ ${data.message}`);
      } else {
        setCopyEmailMessage(`❌ ${data.error || "ไม่สามารถส่งสำเนาอีเมลได้"}`);
      }
    } catch (err: any) {
      setCopyEmailMessage("❌ เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSendingCopyEmail(false);
    }
  };

  const filteredDepts = departments.filter((d) => d.level === form.level && d.active);

  // Render Success Screen
  if (currentStep === 7 && successAppId) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12" id="success_panel">
        <div className="bg-white rounded-2xl shadow-xl border border-emerald-100 p-8 text-center space-y-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
            <BadgeCheck className="w-10 h-10" />
          </div>
          <div className="space-y-2">
            <h3 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">ส่งใบสมัครเรียนสำเร็จ!</h3>
            <p className="text-slate-500 font-medium">วิทยาลัยได้รับเอกสารใบสมัครออนไลน์และส่งแจ้งเตือนเข้าสู่อีเมลฝ่ายรับสมัครเรียบร้อยแล้ว</p>
          </div>

          <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-6 max-w-md mx-auto space-y-4">
            <div className="space-y-1">
              <span className="text-xs text-emerald-700/80 uppercase font-black tracking-widest font-mono">เลขที่ใบสมัครอย่างเป็นทางการ</span>
              <div className="text-3xl font-black text-emerald-800 tracking-tight" id="badge_app_id">{successAppId}</div>
            </div>
            <div className="border-t border-emerald-100/80 pt-3 text-left space-y-2 text-sm text-slate-600">
              <div className="flex justify-between"><span className="font-semibold">ผู้สมัคร:</span><span>{form.title}{form.firstName} {form.lastName}</span></div>
              <div className="flex justify-between"><span className="font-semibold">เลขบัตรประชาชน:</span><span className="font-mono font-bold">{form.idCard}</span></div>
              <div className="flex justify-between"><span className="font-semibold">ระดับชั้น:</span><span>{form.level}</span></div>
              <div className="flex justify-between"><span className="font-semibold">สาขาวิชา:</span><span>{form.department}</span></div>
              <div className="flex justify-between"><span className="font-semibold">รอบรับสมัคร:</span><span>{form.round}</span></div>
            </div>
          </div>

          {/* Notification & Application Copy Delivery Status Box */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 max-w-lg mx-auto text-left space-y-3">
            <div className="flex items-start gap-3">
              <span className="text-xl shrink-0">📨</span>
              <div className="space-y-1.5 flex-1">
                <p className="font-extrabold text-blue-950 text-sm">สถานะการแจ้งเตือนและจัดส่งสำเนาใบสมัครอัตโนมัติ</p>
                <div className="space-y-1 text-xs text-slate-700">
                  <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                    <span>✓</span>
                    <span>ส่งแจ้งเตือนและสำเนาใบสมัครเข้าสู่อีเมลของวิทยาลัยฯ ({submissionEmailResult?.collegeEmail || "ฝ่ายรับสมัคร"}) เรียบร้อยแล้ว</span>
                  </div>
                  {(submissionEmailResult?.sentToApplicant || form.email) ? (
                    <div className="flex items-center gap-1.5 text-emerald-700 font-bold">
                      <span>✓</span>
                      <span>ส่งสำเนาใบสมัครฉบับสมบูรณ์พร้อม QR Code ไปยังอีเมลผู้สมัคร ({copyEmailInput || form.email}) เรียบร้อยแล้ว</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-amber-700 font-semibold">
                      <span>ℹ️</span>
                      <span>คุณยังไม่ได้ระบุอีเมลส่วนตัว สามารถกรอกอีเมลด้านล่างเพื่อรับสำเนาใบสมัครเข้ากล่องข้อความได้ทันที</span>
                    </div>
                  )}
                </div>

                {(submissionEmailResult?.applicantPreviewUrl || submissionEmailResult?.previewUrl) && (
                  <div className="pt-1">
                    <a
                      href={submissionEmailResult.applicantPreviewUrl || submissionEmailResult.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 hover:text-blue-900 underline"
                    >
                      🔗 เปิดดูตัวอย่างสำเนาใบสมัครที่ส่งทางอีเมล
                    </a>
                  </div>
                )}
              </div>
            </div>

            <form onSubmit={handleSendApplicationCopyEmail} className="pt-2 border-t border-blue-200/60 space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                📧 รับสำเนาใบสมัครทางอีเมล (หรือส่งซ้ำไปยังอีเมลของคุณและอีเมลวิทยาลัยฯ):
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={copyEmailInput}
                  onChange={(e) => setCopyEmailInput(e.target.value)}
                  placeholder="ระบุอีเมลของคุณ เช่น student@gmail.com"
                  className="flex-1 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingCopyEmail}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-extrabold text-xs rounded-xl transition cursor-pointer shrink-0 disabled:bg-slate-300"
                >
                  {sendingCopyEmail ? "กำลังส่งสำเนา..." : "ส่งสำเนาใบสมัครเข้าอีเมล"}
                </button>
              </div>
              {copyEmailMessage && (
                <p className="text-xs font-bold text-slate-800 pt-1">{copyEmailMessage}</p>
              )}
            </form>
          </div>

          <div className="space-y-3 pt-4">
            <button
              onClick={() => onNavigate("print", { appId: successAppId })}
              className="w-full sm:w-auto px-8 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl shadow-lg shadow-emerald-600/20 transition-all cursor-pointer flex items-center justify-center gap-2 mx-auto"
            >
              <FileText className="w-5 h-5" />
              🖨️ พิมพ์ใบสมัคร / ดาวน์โหลดสำเนาใบสมัคร (PDF)
            </button>
            <button
              onClick={() => onNavigate("home")}
              className="w-full sm:w-auto px-8 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all cursor-pointer mx-auto block"
            >
              กลับไปหน้าแรกวิทยาลัย
            </button>
          </div>

          <div className="text-xs text-slate-400 bg-slate-50 border border-slate-100 rounded-xl p-4 max-w-lg mx-auto">
            💡 <strong>คำแนะนำ:</strong> กรุณาพิมพ์ใบสมัครฉบับนี้ หรือจดจำ/ถ่ายภาพ เลขที่ใบสมัคร 
            เพื่อนำมาแสดงต่อเจ้าหน้าที่ในวันสัมภาษณ์ และวันมอบตัวตามกำหนดการของวิทยาลัยฯ
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6" id="register_wizard">
      {/* Step Indicator */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[600px] px-4">
          {steps.map((s, idx) => (
            <div key={s.num} className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shadow-sm transition-all duration-200 ${
                    currentStep === s.num
                      ? "bg-red-600 text-white ring-4 ring-red-100"
                      : currentStep > s.num
                      ? "bg-emerald-500 text-white"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {currentStep > s.num ? <Check className="w-4 h-4" /> : s.num}
                </div>
                <span
                  className={`text-sm font-semibold transition-colors duration-200 ${
                    currentStep === s.num ? "text-slate-800 font-bold" : "text-slate-400"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {idx < steps.length - 1 && <div className="h-0.5 w-10 sm:w-16 bg-slate-100"></div>}
            </div>
          ))}
        </div>
      </div>

      {/* Main Form container */}
      <div className="bg-white rounded-2xl shadow-md border border-slate-100 overflow-hidden">
        {/* Draft Restoration Banner */}
        {draftBannerVisible && savedDraftData && (
          <div className="bg-amber-500 text-slate-900 px-6 py-4 border-b border-amber-600 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-inner">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 font-black text-sm">
                <span>📂</span> พบร่างข้อมูลใบสมัครที่เคยบันทึกไว้เมื่อ {savedDraftData.savedAt}
              </div>
              <p className="text-xs text-amber-950 font-medium">
                ท่านต้องการดึงข้อมูลร่างเดิมเพื่อทำรายการต่อ หรือเริ่มต้นกรอกข้อมูลใหม่?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-black rounded-lg shadow-sm transition cursor-pointer flex items-center gap-1"
              >
                📥 ดึงข้อมูลร่างเดิม
              </button>
              <button
                type="button"
                onClick={handleClearDraft}
                className="px-3 py-1.5 bg-amber-600/30 hover:bg-amber-600/50 text-amber-950 text-xs font-bold rounded-lg transition cursor-pointer"
              >
                ลบและกรอกใหม่
              </button>
            </div>
          </div>
        )}

        {/* Toast Feedback */}
        {draftToast && (
          <div className="bg-emerald-600 text-white px-6 py-3 border-b border-emerald-700 font-bold text-xs sm:text-sm flex items-center gap-2 animate-fade-in shadow-md">
            <BookmarkCheck className="w-5 h-5 shrink-0" />
            <span>{draftToast}</span>
          </div>
        )}

        <div className="bg-gradient-to-r from-red-600 to-red-800 text-white px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="text-lg font-extrabold tracking-tight">
              ขั้นตอนที่ {currentStep}: {steps[currentStep - 1]?.label}
            </h4>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <p className="text-red-100 text-xs sm:text-sm font-medium">
                วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง สังกัด อบจ.ระยอง
              </p>
              {lastAutoSaved && (
                <span className="inline-flex items-center gap-1 text-[11px] bg-white/15 text-emerald-200 px-2 py-0.5 rounded-md font-medium border border-white/10">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  บันทึกร่างอัตโนมัติแล้ว ({lastAutoSaved}) ข้อมูลไม่หายเมื่อสลับหน้า
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveDraft}
              className="self-start sm:self-center px-4 py-2 bg-white/15 hover:bg-white/25 active:bg-white/30 text-white text-xs sm:text-sm font-bold rounded-xl border border-white/20 flex items-center gap-2 transition cursor-pointer backdrop-blur-sm shrink-0 shadow-sm"
              title="บันทึกข้อมูลร่างไว้ทำต่อภายหลัง"
            >
              💾 บันทึกร่างข้อมูล (Save Draft)
            </button>
          </div>
        </div>

        <div className="p-8">
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-700">
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
              <div className="text-sm font-bold">{error}</div>
            </div>
          )}

          {/* STEP 1: SELECT CURRICULUM */}
          {currentStep === 1 && (
            <div className="space-y-6" id="form_step_1">
              {/* Social Referral Welcome Banner */}
              {form.channel === "LINE OA" && (
                <div className="bg-gradient-to-r from-emerald-50 via-green-50 to-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 shadow-sm animate-fade-in">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold text-xl shrink-0 shadow-md">
                    💬
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-emerald-950">
                        ยินดีต้อนรับผู้สมัครจาก LINE Official Account
                      </h4>
                      <span className="text-[10px] font-black px-2 py-0.5 bg-emerald-600 text-white rounded-full">
                        LINE CONNECTED
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                      ระบบได้เชื่อมต่อการสมัครผ่าน LINE OA วิทยาลัยเทคโนโลยีตากสินระยอง เรียบร้อยแล้ว กรุณากรอกแบบฟอร์มเพื่อยืนยันสิทธิ์รอบทั่วไป 2570
                    </p>
                  </div>
                </div>
              )}

              {form.channel === "Facebook Messenger" && (
                <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-blue-50 border-2 border-blue-400 rounded-2xl p-4 sm:p-5 flex items-center gap-3.5 shadow-sm animate-fade-in">
                  <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-xl shrink-0 shadow-md">
                    📘
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-blue-950">
                        ยินดีต้อนรับผู้สมัครจาก Facebook Messenger
                      </h4>
                      <span className="text-[10px] font-black px-2 py-0.5 bg-blue-600 text-white rounded-full">
                        MESSENGER CONNECTED
                      </span>
                    </div>
                    <p className="text-xs text-blue-800 leading-relaxed font-medium">
                      ระบบได้เชื่อมต่อการสมัครผ่านแฟนเพจวิทยาลัยเทคโนโลยีตากสินระยอง เรียบร้อยแล้ว กรุณากรอกแบบฟอร์มเพื่อยืนยันสิทธิ์รอบทั่วไป 2570
                    </p>
                  </div>
                </div>
              )}

              {/* Active Admission Round Announcement Banner */}
              <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shrink-0 shadow-sm">
                    🟢
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-extrabold text-slate-900">
                        เปิดรับสมัครรอบทั่วไป (2 พ.ย. 69 – 28 ก.พ. 70)
                      </h4>
                      <span className="text-[10px] font-black px-2 py-0.5 bg-emerald-600 text-white rounded-full">
                        ACTIVE
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      วิทยาลัยฯ ได้ปิดรับสมัครรอบโควตาไว้ชั่วคราว และเปิดระบบรับสมัคร <strong>รอบทั่วไป ปีการศึกษา 2570</strong> ทุกสาขาวิชา ทั้ง ปวช. และ ปวส. ตลอด 24 ชั่วโมง
                    </p>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1.5 bg-white border border-emerald-200 px-3 py-1.5 rounded-xl text-[11px] font-bold text-slate-500">
                  <span>🔒 รอบโควตา:</span>
                  <span className="text-amber-700 font-extrabold">ปิดรับสมัครชั่วคราว</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">ปีการศึกษาที่เข้าศึกษา</label>
                  <select
                    name="academicYear"
                    value={form.academicYear}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="2570">2570</option>
                    <option value="2571">2571</option>
                    <option value="2572">2572</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-slate-700">รอบการรับสมัคร *</label>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      🟢 รอบทั่วไปกำลังเปิดรับ
                    </span>
                  </div>
                  <select
                    name="round"
                    value={form.round}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-emerald-300 bg-white p-3 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="รอบทั่วไป โรงเรียนเครือข่าย">
                      🟢 1. รอบทั่วไป โรงเรียนเครือข่าย (เปิดรับสมัคร: 2 พ.ย. 69 – 28 ก.พ. 70) [แนะนำ]
                    </option>
                    <option value="รอบทั่วไป โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ">
                      🟢 2. รอบทั่วไป โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ (เปิดรับสมัคร: 2 พ.ย. 69 – 28 ก.พ. 70)
                    </option>
                    <option value="รอบโควตา โรงเรียนเครือข่าย" disabled className="text-slate-400 bg-slate-100">
                      🔒 3. รอบโควตา โรงเรียนเครือข่าย (ปิดรับสมัครชั่วคราว)
                    </option>
                    <option value="รอบโควตา โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ" disabled className="text-slate-400 bg-slate-100">
                      🔒 4. รอบโควตา โรงเรียนทั่วไป / อื่นๆ ทั่วประเทศ (ปิดรับสมัครชั่วคราว)
                    </option>
                  </select>
                  <p className="text-[11px] text-slate-500 font-medium">
                    💡 ระบบเปิดรับสมัครรอบทั่วไป ตั้งแต่วันที่ 2 พ.ย. 2569 ถึง 28 ก.พ. 2570
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">ระดับการศึกษาที่สมัคร</label>
                  <div className="flex gap-4">
                    {["ปวช.", "ปวส."].map((lvl) => (
                      <label
                        key={lvl}
                        className={`flex-1 flex items-center justify-center p-3.5 border rounded-xl cursor-pointer transition-all ${
                          form.level === lvl
                            ? "border-red-600 bg-red-50/50 text-red-700 font-extrabold"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="level_radio"
                          checked={form.level === lvl}
                          onChange={() => handleLevelChange(lvl)}
                          className="sr-only"
                        />
                        {lvl === "ปวช." ? "ปวช. (หลักสูตร 3 ปี)" : "ปวส. (หลักสูตร 2 ปี)"}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">สาขาวิชาหลักที่เลือกสมัคร</label>
                  <select
                    name="department"
                    value={form.department}
                    onChange={(e) => handleDeptChange(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    {filteredDepts.length === 0 ? (
                      <option value="">ไม่มีวิชาที่เปิดรับสมัครในขณะนี้</option>
                    ) : (
                      filteredDepts.map((d) => (
                        <option key={d.code} value={d.name}>
                          {d.name} (รหัสสาขา: {d.code})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {form.department && (
                <div className="bg-slate-50 border border-slate-150 rounded-xl p-4 flex justify-between items-center text-sm">
                  <div>
                    <span className="font-bold text-slate-700">สรุปข้อมูลหลักสูตร:</span>{" "}
                    <span className="text-red-600 font-extrabold">{form.level} {form.department}</span>
                  </div>
                  <div className="bg-slate-200 px-3 py-1 rounded-md text-xs font-bold text-slate-600 font-mono">
                    DEP_CODE: {form.deptCode}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: PERSONAL DETAILS */}
          {currentStep === 3 && (
            <div className="space-y-6" id="form_step_2">
              {/* Photo upload */}
              <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-slate-100">
                <div className="relative group">
                  <div className="w-28 h-36 bg-slate-100 rounded-xl border border-slate-200 overflow-hidden flex items-center justify-center shadow-sm">
                    {photoPreview ? (
                      <img src={photoPreview} alt="Student Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center p-3">
                        <Upload className="w-8 h-8 text-slate-400 mx-auto mb-1" />
                        <span className="text-[10px] text-slate-400 font-medium leading-none block">รูปหน้าตรง 1-1.5 นิ้ว</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2 text-center sm:text-left flex-1">
                  <h6 className="font-bold text-slate-800">รูปถ่ายผู้สมัครเรียน (รูปหน้าตรงเครื่องแบบนร./นศ.)</h6>
                  <p className="text-xs text-slate-400 leading-normal max-w-md">
                    กรุณาใช้รูปถ่ายหน้าตรง สุภาพ พื้นหลังสีฟ้าหรือสีขาว เป็นไฟล์นามสกุล JPG หรือ PNG ขนาดห้ามเกิน 2MB เพื่อใช้ในการพิมพ์บัตรเข้าห้องสอบ
                  </p>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    type="button"
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 transition cursor-pointer"
                  >
                    เลือกไฟล์รูปถ่าย
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Name Details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">คำนำหน้าชื่อ <span className="text-red-500">*</span></label>
                  <select
                    name="title"
                    value={form.title}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="นาย">นาย</option>
                    <option value="นางสาว">นางสาว</option>
                    <option value="เด็กชาย">เด็กชาย</option>
                    <option value="เด็กหญิง">เด็กหญิง</option>
                    <option value="Mr.">Mr. (นาย)</option>
                    <option value="Miss">Miss (นางสาว)</option>
                    <option value="Mrs.">Mrs. (นาง)</option>
                    <option value="Ms.">Ms. (นางสาว)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">ชื่อจริง (ภาษาไทย) <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    name="firstName"
                    value={form.firstName}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="ไม่ต้องใส่คำนำหน้า"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">นามสกุล (ภาษาไทย) <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    name="lastName"
                    value={form.lastName}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">First Name (English)</label>
                  <input
                    type="text"
                    name="firstNameEn"
                    value={form.firstNameEn}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="e.g. SOMWANG"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">Last Name (English)</label>
                  <input
                    type="text"
                    name="lastNameEn"
                    value={form.lastNameEn}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="e.g. TANGJAI"
                  />
                </div>
              </div>

              {/* Name Changed Detail */}
              <div className="space-y-1.5">
                <label className="text-sm font-bold text-slate-700">ข้อมูลการเปลี่ยนชื่อ-นามสกุล (ระบุหากเคยมีการเปลี่ยนชื่อหรือนามสกุลมาก่อน - ไม่บังคับกรอก)</label>
                <input
                  type="text"
                  name="nameChangedDetail"
                  value={form.nameChangedDetail}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  placeholder="เช่น เปลี่ยนชื่อจากสมพงษ์ เป็นสมหวัง เมื่อปี พ.ศ. 2565 / หากไม่เคยเปลี่ยนให้เว้นว่างไว้"
                />
              </div>

              {/* ID Card, BirthDate, Age, Blood */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">เลขบัตรประจำตัวประชาชน <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    name="idCard"
                    maxLength={13}
                    value={form.idCard}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none font-mono"
                    placeholder="13 หลักเฉพาะตัวเลข"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">วัน/เดือน/ปีเกิด (พ.ศ.) <span className="text-red-500">*</span></label>
                  <div className="grid grid-cols-3 gap-1">
                    <select
                      value={birthDay}
                      onChange={(e) => handleDateChange('day', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none bg-white font-medium"
                    >
                      <option value="">วัน</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>

                    <select
                      value={birthMonth}
                      onChange={(e) => handleDateChange('month', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none bg-white font-medium"
                    >
                      <option value="">เดือน</option>
                      {[
                        "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
                        "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
                      ].map((mName, idx) => (
                        <option key={idx + 1} value={idx + 1}>{mName}</option>
                      ))}
                    </select>

                    <select
                      value={birthYearBE}
                      onChange={(e) => handleDateChange('year', e.target.value)}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none bg-white font-medium"
                    >
                      <option value="">ปี พ.ศ.</option>
                      {Array.from({ length: 70 }, (_, i) => {
                        const yr = new Date().getFullYear() + 543 - i;
                        return yr;
                      }).map((yr) => (
                        <option key={yr} value={yr}>{yr}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">อายุ (ปี)</label>
                  <input
                    type="number"
                    name="age"
                    value={form.age}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none bg-slate-50 text-slate-500 font-bold"
                    readOnly
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">เพศ</label>
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="ชาย">ชาย</option>
                    <option value="หญิง">หญิง</option>
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </div>
              </div>

              {/* Nationality, Ethnicity, Religion */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">สัญชาติ</label>
                  <input
                    type="text"
                    name="nationality"
                    value={form.nationality}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="เช่น ไทย"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">เชื้อชาติ</label>
                  <input
                    type="text"
                    name="ethnicity"
                    value={form.ethnicity}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="เช่น ไทย"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">ศาสนา</label>
                  <select
                    name="religion"
                    value={form.religion}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="พุทธ">พุทธ</option>
                    <option value="คริสต์">คริสต์</option>
                    <option value="อิสลาม">อิสลาม</option>
                    <option value="ฮินดู">ฮินดู</option>
                    <option value="ซิกข์">ซิกข์</option>
                    <option value="ไม่มี">ไม่มีศาสนา</option>
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </div>
              </div>

              {/* Blood, Weight, Height, Congenital Disease */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">กรุ๊ปเลือด</label>
                  <select
                    name="bloodGroup"
                    value={form.bloodGroup}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="O">O</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="AB">AB</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">น้ำหนัก (กก.)</label>
                  <input
                    type="number"
                    name="weight"
                    value={form.weight}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">ส่วนสูง (ซม.)</label>
                  <input
                    type="number"
                    name="height"
                    value={form.height}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">โรคประจำตัว (ถ้ามี)</label>
                  <input
                    type="text"
                    name="congenitalDisease"
                    value={form.congenitalDisease}
                    onChange={handleChange}
                    placeholder="เช่น โรคหอบหืด (เว้นว่างได้)"
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Phone, Line, Email */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">เบอร์โทรศัพท์มือถือ <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none font-bold text-red-700"
                    placeholder="e.g. 0812345678"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">LINE ID</label>
                  <input
                    type="text"
                    name="lineId"
                    value={form.lineId}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">อีเมล</label>
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    placeholder="somname@example.com"
                  />
                </div>
              </div>
              {/* Talents and Hobbies */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <h6 className="font-bold text-slate-800 text-sm">ความสามารถพิเศษและงานอดิเรก</h6>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ความสามารถพิเศษ (ถ้ามี)</label>
                    <input
                      type="text"
                      name="specialAbility"
                      value={form.specialAbility}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      placeholder="เช่น เล่นดนตรี, วาดภาพ, กีฬาฟุตบอล, เขียนโปรแกรม"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">งานอดิเรก (ถ้ามี)</label>
                    <input
                      type="text"
                      name="hobby"
                      value={form.hobby}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      placeholder="เช่น อ่านหนังสือ, ถ่ายภาพ, ปลูกต้นไม้, เล่นบอร์ดเกม"
                    />
                  </div>
                </div>
              </div>

              {/* Address details */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <h6 className="font-bold text-slate-800 text-sm">ข้อมูลที่อยู่ตามทะเบียนบ้าน</h6>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">บ้านเลขที่ <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="addressNo"
                      value={form.addressNo}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">หมู่ที่</label>
                    <input
                      type="text"
                      name="moo"
                      value={form.moo}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ซอย</label>
                    <input
                      type="text"
                      name="soi"
                      value={form.soi}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ถนน</label>
                    <input
                      type="text"
                      name="road"
                      value={form.road}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ตำบล / แขวง <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="subdistrict"
                      value={form.subdistrict}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">อำเภอ / เขต <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="district"
                      value={form.district}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">จังหวัด <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="province"
                      value={form.province}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">รหัสไปรษณีย์ <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="zipcode"
                      value={form.zipcode}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Contact Address details */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h6 className="font-bold text-slate-800 text-sm">ข้อมูลที่อยู่ที่ติดต่อได้</h6>
                  <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 select-none hover:bg-slate-50 transition">
                    <input
                      type="checkbox"
                      name="contactAddressSame"
                      checked={form.contactAddressSame}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((prev) => {
                          const updated = { ...prev, contactAddressSame: checked };
                          if (checked) {
                            // Sync fields immediately
                            updated.contactAddressNo = prev.addressNo;
                            updated.contactMoo = prev.moo;
                            updated.contactSoi = prev.soi;
                            updated.contactRoad = prev.road;
                            updated.contactSubdistrict = prev.subdistrict;
                            updated.contactDistrict = prev.district;
                            updated.contactProvince = prev.province;
                            updated.contactZipcode = prev.zipcode;
                          }
                          return updated;
                        });
                      }}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-500 w-4 h-4"
                    />
                    <span>ใช้ที่อยู่เดียวกันกับทะเบียนบ้าน</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">บ้านเลขที่ {!form.contactAddressSame && <span className="text-red-500">*</span>}</label>
                    <input
                      type="text"
                      name="contactAddressNo"
                      value={form.contactAddressNo}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">หมู่ที่</label>
                    <input
                      type="text"
                      name="contactMoo"
                      value={form.contactMoo}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ซอย</label>
                    <input
                      type="text"
                      name="contactSoi"
                      value={form.contactSoi}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ถนน</label>
                    <input
                      type="text"
                      name="contactRoad"
                      value={form.contactRoad}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ตำบล / แขวง {!form.contactAddressSame && <span className="text-red-500">*</span>}</label>
                    <input
                      type="text"
                      name="contactSubdistrict"
                      value={form.contactSubdistrict}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">อำเภอ / เขต {!form.contactAddressSame && <span className="text-red-500">*</span>}</label>
                    <input
                      type="text"
                      name="contactDistrict"
                      value={form.contactDistrict}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">จังหวัด {!form.contactAddressSame && <span className="text-red-500">*</span>}</label>
                    <input
                      type="text"
                      name="contactProvince"
                      value={form.contactProvince}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">รหัสไปรษณีย์ {!form.contactAddressSame && <span className="text-red-500">*</span>}</label>
                    <input
                      type="text"
                      name="contactZipcode"
                      value={form.contactZipcode}
                      onChange={handleChange}
                      disabled={form.contactAddressSame}
                      className={`w-full rounded-xl border border-slate-255 p-2.5 text-xs focus:border-red-500 focus:outline-none font-mono ${form.contactAddressSame ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-white'}`}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: PDPA CONSENT */}
          {currentStep === 2 && (
            <div className="space-y-6" id="form_step_pdpa">
              {/* Header notice */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-950 text-white rounded-2xl p-6 border border-slate-800 shadow-md space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">⚖️</span>
                  <div>
                    <h5 className="font-extrabold tracking-tight text-amber-400">ประกาศความคุ้มครองข้อมูลส่วนบุคคล (PDPA)</h5>
                    <p className="text-[11px] text-slate-400">วิทยาลัยเทคโนโลยีและอาชีวศึกษาตากสินระยอง สังกัด อบจ.ระยอง</p>
                  </div>
                </div>
                <div className="text-xs text-slate-300 leading-relaxed border-t border-slate-800/80 pt-3 space-y-2">
                  <p>
                    วิทยาลัยฯ ตระหนักถึงความสำคัญของการคุ้มครองข้อมูลส่วนบุคคลของนักเรียนและผู้ปกครองเป็นสำคัญที่สุด อาศัยอำนาจตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) ร่วมกับประมวลกฎหมายแพ่งและพาณิชย์ จึงเรียนชี้แจงเพื่อขอความยินยอมในการจัดเก็บ ประมวลผล และใช้งานข้อมูลของท่านตามเกณฑ์อายุ
                  </p>
                  <div className="bg-slate-900/60 p-3 rounded-lg border border-slate-800/60 space-y-1 text-[11px]">
                    <div className="flex justify-between border-b border-slate-800/50 pb-1 font-bold">
                      <span className="text-slate-400">เกณฑ์อายุผู้สมัคร</span>
                      <span className="text-amber-400">รูปแบบการให้ความยินยอมทางกฎหมาย</span>
                    </div>
                    <div className="flex justify-between py-1 text-slate-300">
                      <span>• อายุต่ำกว่า 10 ปีบริบูรณ์</span>
                      <span className="text-red-400 font-bold">ต้องได้รับการลงนามโดย ผู้ปกครอง เท่านั้น</span>
                    </div>
                    <div className="flex justify-between py-1 text-slate-300">
                      <span>• อายุ 11 - 19 ปีบริบูรณ์</span>
                      <span className="text-amber-300 font-bold">ต้องได้รับความยินยอมร่วมกัน ทั้งนักเรียน และ ผู้ปกครอง</span>
                    </div>
                    <div className="flex justify-between py-1 text-slate-300">
                      <span>• อายุ 20 ปีขึ้นไป (บรรลุนิติภาวะ)</span>
                      <span className="text-emerald-400 font-bold">นักศึกษา ให้ความยินยอมและลงชื่อด้วยตนเองได้</span>
                    </div>
                  </div>
                  <div className="bg-amber-500/10 text-amber-200 p-2.5 rounded-lg border border-amber-500/20 text-[11px] text-center font-bold">
                    🎯 ระบบประมวลผลอายุผู้สมัครจากข้อมูลวันเกิดแล้ว: อายุของคุณในขณะนี้คือ <span className="text-amber-300 underline text-sm font-extrabold">{form.age}</span> ปี
                  </div>
                </div>
              </div>

              {/* Privacy Notice Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
                <h6 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5 border-b pb-2">
                  <span>📋</span> 1. ประกาศความเป็นส่วนตัว (Privacy Notice)
                </h6>
                <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
                  <div>
                    <strong className="text-slate-800">วัตถุประสงค์ในการเก็บรวบรวมข้อมูล:</strong>
                    <p className="mt-0.5">ใช้ในการตรวจสอบคุณสมบัติของผู้สมัคร, จัดการสอบคัดเลือก, จัดทำผลสอบการศึกษา, ประสานงานติดต่อแจ้งข้อมูลสิทธิ์การเข้าศึกษา, การคัดเลือกเข้าศึกษา และปฏิบัติตามกฎระเบียบข้อบังคับขององค์การบริหารส่วนจังหวัดระยองและกระทรวงศึกษาธิการ</p>
                  </div>
                  <div>
                    <strong className="text-slate-800">ระยะเวลาจัดเก็บข้อมูล:</strong>
                    <p className="mt-0.5">กรณีสมัครเรียนและได้รับคัดเลือกเข้าศึกษา วิทยาลัยฯ จะจัดเก็บรักษาข้อมูลตลอดระยะเวลาที่ศึกษาอยู่ และจัดเก็บอย่างปลอดภัยในตู้ล็อกมิดชิดและระเบียบฐานข้อมูลอิเล็กทรอนิกส์ที่มีสิทธิ์จำกัดเข้าถึง สำหรับผู้ที่ไม่ผ่านการคัดเลือก วิทยาลัยฯ จะทำลายข้อมูลอย่างสมบูรณ์ภายใน 1 ปีหลังจากสิ้นสุดขั้นตอนประกาศผลสอบ</p>
                  </div>
                </div>
              </div>

              {/* Consent Choices */}
              <div className="space-y-4">
                <h6 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5 border-b pb-2">
                  <span>✔️</span> 2. การให้ความยินยอมแยกส่วนตามความต้องการ (Consent Checklist)
                </h6>

                <div className="space-y-3">
                  {/* Choice 1: Mandatory */}
                  <div className={`p-4 border rounded-xl transition-all ${form.pdpaConsentRequired ? 'bg-emerald-50/40 border-emerald-300' : 'bg-white border-slate-200'}`}>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        name="pdpaConsentRequired"
                        checked={form.pdpaConsentRequired}
                        onChange={(e) => setForm(prev => ({ ...prev, pdpaConsentRequired: e.target.checked }))}
                        className="w-5 h-5 text-red-600 border-slate-300 rounded focus:ring-red-500 mt-0.5"
                      />
                      <div>
                        <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                          <span>[จำเป็น - Required]</span> ยินยอมให้จัดเก็บ ประมวลผลข้อมูลส่วนตัวและเอกสารราชการ
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-normal">
                          ยินยอมให้วิทยาลัยฯ จัดเก็บ ประมวลผล และเปิดเผยข้อมูลส่วนบุคคลที่ระบุในใบสมัครเพื่อวัตถุประสงค์ในการพิจารณาตรวจสอบคุณสมบัติคัดเลือกเข้าศึกษา (สัญญาก่อนเข้าศึกษาและพิจารณาสิทธิ์)
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* Choice 2: Optional PR */}
                  <div className={`p-4 border rounded-xl transition-all ${form.pdpaConsentMedia ? 'bg-blue-50/30 border-blue-200' : 'bg-white border-slate-200'}`}>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        name="pdpaConsentMedia"
                        checked={form.pdpaConsentMedia}
                        onChange={(e) => setForm(prev => ({ ...prev, pdpaConsentMedia: e.target.checked }))}
                        className="w-5 h-5 text-red-600 border-slate-300 rounded focus:ring-red-500 mt-0.5"
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <span>[ทางเลือก - Optional]</span> ยินยอมการถ่ายภาพนิ่ง วิดีโอ และการประชาสัมพันธ์สถาบัน
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-normal">
                          ยินยอมให้วิทยาลัยฯ ถ่ายภาพนิ่ง บันทึกวิดีโอ หรือสื่อมัลติมีเดียของผู้สมัคร เพื่อนำไปเผยแพร่เป็นภาพประชาสัมพันธ์กิจกรรม ข่าวสารเด่น หรือจัดทำสื่อสังคมออนไลน์ของวิทยาลัย
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* Choice 3: Optional Marketing */}
                  <div className={`p-4 border rounded-xl transition-all ${form.pdpaConsentMarketing ? 'bg-blue-50/30 border-blue-200' : 'bg-white border-slate-200'}`}>
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        name="pdpaConsentMarketing"
                        checked={form.pdpaConsentMarketing}
                        onChange={(e) => setForm(prev => ({ ...prev, pdpaConsentMarketing: e.target.checked }))}
                        className="w-5 h-5 text-red-600 border-slate-300 rounded focus:ring-red-500 mt-0.5"
                      />
                      <div>
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <span>[ทางเลือก - Optional]</span> ยินยอมให้แจ้งข่าวสารการศึกษา ทุน และโควตาเรียนดี
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-normal">
                          ยินยอมให้วิทยาลัยฯ หรือหน่วยงานในสังกัด อบจ.ระยอง ส่งข้อความ SMS จดหมาย หรือข้อมูลประชาสัมพันธ์แนะนำหลักสูตรใหม่ โควตาพิเศษ หรือทุนการศึกษาที่นักเรียนมีสิทธิ์ได้รับ
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Sensitive Masking Advice */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-3">
                <h6 className="font-extrabold text-amber-900 text-sm flex items-center gap-1.5 border-b pb-2">
                  <span>💡</span> 3. คำแนะนำในการเซ็นและส่งเอกสารแนบ (Sensitive Data Masking)
                </h6>
                <div className="text-xs text-amber-800 space-y-2 leading-relaxed">
                  <p>
                    วิทยาลัยฯ มีมาตรการคุ้มครองข้อมูลอ่อนไหวตามกฎหมาย แนะนำให้ผู้สมัครทำการ <strong>"ขีดฆ่า" (Masking) หรือปิดทึบข้อมูลอ่อนไหว</strong> ที่แสดงบนสำเนาเอกสาร เช่น **ศาสนา, เชื้อชาติ, หรือหมู่โลหิต** บนภาพสำเนาบัตรประชาชน หรือสำเนาทะเบียนบ้าน ก่อนนำส่งอัปโหลดหรือยื่นแก่สถาบันเพื่อความปลอดภัย
                  </p>
                  <label className="flex items-center gap-2 mt-2 cursor-pointer font-bold bg-amber-100/50 p-2 rounded-lg border border-amber-200/50 w-fit">
                    <input
                      type="checkbox"
                      name="pdpaMaskingAcknowledged"
                      checked={form.pdpaMaskingAcknowledged}
                      onChange={(e) => setForm(prev => ({ ...prev, pdpaMaskingAcknowledged: e.target.checked }))}
                      className="w-4 h-4 text-amber-600 border-amber-300 rounded focus:ring-amber-500"
                    />
                    <span className="text-[11px]">รับทราบคำแนะนำความปลอดภัยในการ Masking เอกสารแล้ว</span>
                  </label>
                </div>
              </div>

              {/* Legal signature Sign-off based on age */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
                <h6 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5 border-b pb-2">
                  <span>✍️</span> 4. ลงนามยืนยันให้ความยินยอมตามสิทธิ์ (Legal Signature Panel)
                </h6>

                <div className="space-y-4">
                  <div className="p-3 bg-amber-50 text-amber-800 text-xs rounded-xl font-bold border border-amber-100">
                    ตามกฎหมายคุ้มครองข้อมูลส่วนบุคคล (PDPA) สำหรับผู้สมัครประเภทผู้เยาว์ ต้องได้รับความยินยอมร่วมกันทั้งจากตัวผู้สมัคร (นักเรียน) และบิดามารดาหรือผู้ใช้อำนาจปกครอง (ผู้ปกครอง) ร่วมลงลายมือชื่อดิจิทัล
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-extrabold text-slate-700">1. ผู้สมัครลงนามยินยอม (ชื่อ-นามสกุล นักเรียน) <span className="text-red-500">*</span></label>
                        {form.firstName && (
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, pdpaStudentSignatureName: `${prev.title ? prev.title + ' ' : ''}${prev.firstName} ${prev.lastName}`.trim() }))}
                            className="text-[10px] text-blue-600 font-bold hover:underline"
                          >
                            ⚡ ดึงชื่อผู้สมัคร
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        name="pdpaStudentSignatureName"
                        value={form.pdpaStudentSignatureName}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-slate-250 p-3 text-sm focus:border-red-500 focus:outline-none bg-white font-bold"
                        placeholder="กรอกชื่อ-นามสกุลผู้สมัคร"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-extrabold text-slate-700">2. ผู้ปกครองลงนามร่วมยินยอม (ชื่อ-นามสกุล ผู้ปกครอง) <span className="text-red-500">*</span></label>
                        {(form.guardianName || form.fatherName || form.motherName) && (
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, pdpaGuardianSignatureName: prev.guardianName || prev.fatherName || prev.motherName }))}
                            className="text-[10px] text-blue-600 font-bold hover:underline"
                          >
                            ⚡ ดึงชื่อผู้ปกครอง
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        name="pdpaGuardianSignatureName"
                        value={form.pdpaGuardianSignatureName}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-slate-250 p-3 text-sm focus:border-red-500 focus:outline-none bg-white font-bold"
                        placeholder="กรอกชื่อ-นามสกุลผู้ปกครอง"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: EDUCATIONAL HISTORY */}
          {currentStep === 4 && (
            <div className="space-y-6" id="form_step_3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">โรงเรียน / สถานศึกษาเดิมที่จบ <span className="text-red-500">*</span></label>
                  <select
                    value={schoolSelection}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSchoolSelection(val);
                      if (val === "อื่นๆ") {
                        setForm((prev) => ({ ...prev, prevSchool: customSchoolName }));
                      } else {
                        setForm((prev) => ({ ...prev, prevSchool: val }));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="">-- เลือกโรงเรียน / สถานศึกษาเดิม --</option>
                    {NETWORK_SCHOOL_GROUPS.map((group) => (
                      <optgroup key={group.category} label={group.category}>
                        {group.schools.map((sch) => (
                          <option key={sch} value={sch}>{sch}</option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="อื่นๆ">อื่นๆ (ระบุด้วยตนเองด้านล่าง)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">จังหวัดที่สถานศึกษาเดิมตั้งอยู่</label>
                  <input
                    type="text"
                    name="prevSchoolProvince"
                    value={form.prevSchoolProvince}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  />
                </div>

                {schoolSelection === "อื่นๆ" && (
                  <div className="space-y-1.5 md:col-span-2 animate-fade-in">
                    <label className="text-sm font-bold text-slate-700">ระบุชื่อโรงเรียนเดิมเพิ่มเติม <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      value={customSchoolName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomSchoolName(val);
                        setForm((prev) => ({ ...prev, prevSchool: val }));
                      }}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                      placeholder="กรุณากรอกชื่อเต็มของโรงเรียนเดิม"
                      required
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-slate-700">วุฒิการศึกษาเดิมที่สำเร็จ</label>
                  <select
                    name="eduLevel"
                    value={form.eduLevel}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                  >
                    <option value="ม.3">ม.3 (ระดับมัธยมศึกษาปีที่ 3)</option>
                    <option value="ม.6">ม.6 (ระดับมัธยมศึกษาปีที่ 6)</option>
                    <option value="ปวช.">ปวช. (ประกาศนียบัตรวิชาชีพ)</option>
                    <option value="อื่นๆ">อื่นๆ</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">แผนการเรียน/สาขาวิชาเดิม</label>
                    <input
                      type="text"
                      name="prevMajor"
                      value={form.prevMajor}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                      placeholder="เช่น วิทย์-คณิต / ทั่วไป"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700">ปีการศึกษาที่จบ (พ.ศ.)</label>
                    <input
                      type="text"
                      name="gradYear"
                      value={form.gradYear}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-red-50/50 border border-red-100 rounded-2xl p-6 space-y-4 mt-6">
                <div className="space-y-1">
                  <label className="text-base font-black text-slate-800">เกรดเฉลี่ยสะสม (GPAX) <span className="text-red-500">*</span></label>
                  <p className="text-xs text-slate-400">กรุณากรอกเกรดเฉลี่ยสะสมตามใบ ปพ.1</p>
                </div>
                <input
                  type="text"
                  name="gpa"
                  value={form.gpa}
                  onChange={handleChange}
                  className="w-32 rounded-xl border-2 border-red-200 focus:border-red-600 bg-white p-3.5 text-center font-black text-2xl text-red-700 focus:outline-none"
                  placeholder="0.00"
                />
              </div>

              {/* Document Upload Section */}
              <div className="space-y-4 mt-6">
                <div className="border-b border-slate-100 pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h5 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                      <span>📁</span> เอกสารประกอบการสมัครเรียน (อัปโหลดขนาดไม่เกิน 5MB ต่อไฟล์)
                    </h5>
                    <p className="text-xs text-slate-400 mt-1">กรุณาขีดคร่อมปิดข้อมูลอ่อนไหว (ศาสนา/กรุ๊ปเลือด) บนสำเนาบัตรประชาชนและทะเบียนบ้านก่อนส่ง</p>
                  </div>
                  {isPendingDocuments && (
                    <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1 rounded-full border border-amber-200 self-start sm:self-auto">
                      ⏳ สถานะ: ยื่นสมัครแบบรอเอกสาร
                    </span>
                  )}
                </div>

                {/* Option for Applicants whose documents are pending / not ready */}
                <div className={`p-4 sm:p-5 rounded-2xl border transition-all ${isPendingDocuments ? 'bg-amber-50/90 border-amber-300 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isPendingDocuments}
                      onChange={(e) => setIsPendingDocuments(e.target.checked)}
                      className="w-5 h-5 text-amber-600 border-amber-300 rounded focus:ring-amber-500 mt-0.5 shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900">
                          📌 ขอสมัครเรียนแบบ <span className="text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-lg border border-amber-300 font-black">"รอเอกสาร"</span> (กรณีเอกสารยังไม่พร้อม / รอรับ ปพ.1 จากโรงเรียนเดิม)
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        หากท่านยังได้รับเอกสารไม่ครบถ้วน (เช่น อยู่ระหว่างรอใบ ปพ.1 หรือเอกสารจากโรงเรียนเดิม) ท่านสามารถทำเครื่องหมายช่องนี้เพื่อยื่นสมัครล่วงหน้าได้เลย และนำส่งเอกสารจริงในวันสอบสัมภาษณ์หรือวันรายงานตัว
                      </p>
                    </div>
                  </label>

                  {isPendingDocuments && (
                    <div className="mt-4 pt-3 border-t border-amber-200/80 space-y-2.5 animate-fade-in">
                      <label className="text-xs font-bold text-amber-950 block">
                        เหตุผลหรือรายละเอียดเอกสารที่ยังไม่พร้อมส่งในขณะนี้ (ระบุเพื่อแจ้งเจ้าหน้าที่):
                      </label>
                      <input
                        type="text"
                        value={pendingDocReason}
                        onChange={(e) => setPendingDocReason(e.target.value)}
                        placeholder="เช่น รอทางโรงเรียนเดิมออกใบ ปพ.1 ในช่วงปลายเดือนมีนาคม"
                        className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-xs text-slate-800 focus:border-amber-600 focus:outline-none"
                      />
                      <div className="flex items-center gap-2 text-[11px] text-amber-900 font-bold bg-amber-100/70 p-2.5 rounded-xl border border-amber-200/60">
                        <span className="text-sm">ℹ️</span>
                        <span>ระบบข้ามการบังคับอัปโหลดเอกสารชั่วคราว สามารถกดถัดไปเพื่อยื่นใบสมัครได้ทันที</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Slot 1: Transcript */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">
                        1. ระเบียนแสดงผลการเรียน (ปพ.1) {!isPendingDocuments ? <span className="text-red-500">*</span> : <span className="text-amber-600 font-normal">(รอแนบภายหลังได้)</span>}
                      </label>
                      <p className="text-[10px] text-slate-400">ภาพถ่ายหรือไฟล์ PDF ใบแสดงผลการเรียนที่จบหลักสูตร</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={transcriptFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleTranscriptUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {transcriptDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{transcriptDocName || "ปพ.1 อัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setTranscriptDocBase64(null);
                              setTranscriptDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์ ปพ.1</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slot 2: Applicant ID Card */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">
                        2. สำเนาบัตรประชาชนผู้สมัคร {!isPendingDocuments ? <span className="text-red-500">*</span> : <span className="text-amber-600 font-normal">(รอแนบภายหลังได้)</span>}
                      </label>
                      <p className="text-[10px] text-slate-400">กรุณาขีดคร่อมหรือปิดทึบข้อมูลศาสนาและกรุ๊ปเลือด</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={idCardFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleIdCardUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {idCardDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{idCardDocName || "บัตรประชาชนอัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setIdCardDocBase64(null);
                              setIdCardDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์สำเนาบัตร ปชช.</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slot 3: House Registration */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">
                        3. สำเนาทะเบียนบ้าน {!isPendingDocuments ? <span className="text-red-500">*</span> : <span className="text-amber-600 font-normal">(รอแนบภายหลังได้)</span>}
                      </label>
                      <p className="text-[10px] text-slate-400">สำเนาหน้าที่มีชื่อผู้สมัครและหน้าแรกของทะเบียนบ้าน</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={houseRegFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleHouseRegUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {houseRegDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{houseRegDocName || "ทะเบียนบ้านอัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setHouseRegDocBase64(null);
                              setHouseRegDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์ทะเบียนบ้าน</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slot 4: Good Conduct Document */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">
                        4. หนังสือรับรองความประพฤติ / ใบเกียรติบัตร {!isPendingDocuments ? <span className="text-red-500">*</span> : <span className="text-amber-600 font-normal">(รอแนบภายหลังได้)</span>}
                      </label>
                      <p className="text-[10px] text-slate-400">หนังสือรับรองความประพฤติจากโรงเรียนเดิม ใบเกียรติบัตร หรือหลักฐานแสดงความประพฤติดี</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={conductFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleConductUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {goodConductDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{goodConductDocName || "รับรองความประพฤติอัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setGoodConductDocBase64(null);
                              setGoodConductDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์รับรองความประพฤติ</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slot 5: Parent ID Card */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">
                        5. สำเนาบัตรประชาชนผู้ปกครอง {!isPendingDocuments ? <span className="text-red-500">*</span> : <span className="text-amber-600 font-normal">(รอแนบภายหลังได้)</span>}
                      </label>
                      <p className="text-[10px] text-slate-400">ขีดคร่อมหรือปิดทึบข้อมูลศาสนาและกรุ๊ปเลือดของผู้ปกครอง</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={parentIdCardFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleParentIdCardUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {parentIdCardDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{parentIdCardDocName || "บัตร ปชช. ผู้ปกครองอัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setParentIdCardDocBase64(null);
                              setParentIdCardDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์บัตร ปชช. ผู้ปกครอง</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Slot 6: Sports / Athlete Evidence */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 flex flex-col justify-between md:col-span-2">
                    <div className="space-y-0.5">
                      <label className="text-xs font-black text-slate-800">6. เอกสารหลักฐานผลงานด้านกีฬา / ความสามารถพิเศษ <span className="text-xs text-slate-400 font-normal">(ถ้ามี - สำหรับผู้สมัครที่เป็นนักกีฬา)</span></label>
                      <p className="text-[10px] text-slate-400">ใบเกียรติบัตรแข่งขันกีฬา หนังสือรับรองสมาคม/ชมรม/โรงเรียน หรือหลักฐานผลงานด้านกีฬาที่เกี่ยวข้อง</p>
                    </div>
                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-3 bg-white hover:bg-slate-50/50 transition relative group min-h-[90px] cursor-pointer">
                      <input
                        ref={sportsFileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleSportsUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      {sportsDocBase64 ? (
                        <div className="text-center space-y-1.5 z-20">
                          <div className="mx-auto w-8 h-8 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                            <Check className="w-4 h-4" />
                          </div>
                          <p className="text-[10px] font-black text-slate-800 line-clamp-1">{sportsDocName || "หลักฐานกีฬาอัปโหลดแล้ว"}</p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              setSportsDocBase64(null);
                              setSportsDocName(null);
                            }}
                            className="text-[9px] text-red-600 font-bold hover:underline relative z-30"
                          >
                            ลบและเลือกใหม่
                          </button>
                        </div>
                      ) : (
                        <div className="text-center">
                          <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1 group-hover:scale-110 transition duration-200" />
                          <p className="text-[11px] font-bold text-slate-600">เลือกไฟล์หลักฐานผลงานด้านกีฬา</p>
                          <p className="text-[9px] text-slate-400">PDF, JPG, PNG (สูงสุด 15MB - ไม่บังคับแนบ)</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: FAMILY & GUARDIAN */}
          {currentStep === 5 && (
            <div className="space-y-6" id="form_step_4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Father Info */}
                <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-3">
                  <h6 className="font-extrabold text-blue-900 text-sm border-b border-slate-200 pb-2">ข้อมูลบิดา</h6>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600">ชื่อ-นามสกุล บิดา <span className="text-red-500">*</span></label>
                      <input
                        type="text"
                        name="fatherName"
                        value={form.fatherName}
                        onChange={handleChange}
                        className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600">อาชีพ</label>
                        <input
                          type="text"
                          name="fatherOccupation"
                          value={form.fatherOccupation}
                          onChange={handleChange}
                          className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600">รายได้เฉลี่ยต่อเดือน</label>
                        <input
                          type="text"
                          name="fatherIncome"
                          value={form.fatherIncome}
                          onChange={handleChange}
                          className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600">เบอร์โทรศัพท์บิดา</label>
                      <input
                        type="text"
                        name="fatherPhone"
                        value={form.fatherPhone}
                        onChange={handleChange}
                        className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Mother Info */}
                <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-3">
                  <h6 className="font-extrabold text-red-900 text-sm border-b border-slate-200 pb-2">ข้อมูลมารดา</h6>
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600">ชื่อ-นามสกุล มารดา <span className="text-red-500">*</span></label>
                      <input
                        type="text"
                        name="motherName"
                        value={form.motherName}
                        onChange={handleChange}
                        className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600">อาชีพ</label>
                        <input
                          type="text"
                          name="motherOccupation"
                          value={form.motherOccupation}
                          onChange={handleChange}
                          className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-slate-600">รายได้เฉลี่ยต่อเดือน</label>
                        <input
                          type="text"
                          name="motherIncome"
                          value={form.motherIncome}
                          onChange={handleChange}
                          className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-600">เบอร์โทรศัพท์มารดา</label>
                      <input
                        type="text"
                        name="motherPhone"
                        value={form.motherPhone}
                        onChange={handleChange}
                        className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Family Status & Guardian */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700">สถานภาพครอบครัว (ของบิดามารดา)</label>
                    <select
                      name="familyStatus"
                      value={form.familyStatus}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-slate-250 bg-white p-3 text-xs font-medium focus:border-red-500 focus:outline-none"
                    >
                      <option value="อยู่ร่วมกัน">บิดามารดาอยู่ร่วมกัน</option>
                      <option value="หย่าร้าง">บิดามารดาหย่าร้าง</option>
                      <option value="แยกกันอยู่">บิดามารดาแยกกันอยู่</option>
                      <option value="บิดาถึงแก่กรรม">บิดาถึงแก่กรรม</option>
                      <option value="มารดาถึงแก่กรรม">มารดาถึงแก่กรรม</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-black text-slate-700">ผู้สมัครอาศัยอยู่กับใคร? (เพื่อกำหนดผู้ปกครอง) <span className="text-red-500">*</span></label>
                    <select
                      value={form.livingWith}
                      onChange={(e) => handleLivingWithChange(e.target.value)}
                      className="w-full rounded-xl border border-blue-300 bg-blue-50/50 p-3 text-xs font-extrabold text-blue-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="อาศัยอยู่กับบิดามารดา">👨‍👩‍👦 อาศัยอยู่กับบิดามารดา (ใช้ข้อมูลบิดามารดาอัตโนมัติ)</option>
                      <option value="บิดา">👨 อาศัยอยู่กับบิดา (ใช้ข้อมูลบิดาเป็นผู้ปกครอง)</option>
                      <option value="มารดา">👩 อาศัยอยู่กับมารดา (ใช้ข้อมูลมารดาเป็นผู้ปกครอง)</option>
                      <option value="ผู้อื่น">👵 อาศัยอยู่กับผู้อื่น / ญาติ (ระบุข้อมูลผู้ปกครองแยก)</option>
                    </select>
                  </div>
                </div>

                {/* Conditional Guardian Details View */}
                {form.livingWith !== "ผู้อื่น" ? (
                  <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-950 space-y-1">
                    <div className="font-black flex items-center gap-1.5 text-emerald-800">
                      <span>✅</span> ระบบเลือกและดึงข้อมูลผู้ปกครองจาก {form.livingWith === "มารดา" ? "มารดา" : "บิดา"} ให้อัตโนมัติ (ไม่ต้องกรอกข้อมูลซ้ำ)
                    </div>
                    <div className="text-slate-700 font-medium pt-1 flex flex-wrap gap-x-6 gap-y-1">
                      <div>ชื่อผู้ปกครอง: <span className="font-bold text-slate-900">{form.guardianName || (form.livingWith === "มารดา" ? form.motherName : form.fatherName) || "-(ยังไม่ได้ระบุชื่อบิดา/มารดาด้านบน)-"}</span></div>
                      <div>ความสัมพันธ์: <span className="font-bold text-slate-900">{form.guardianRelation}</span></div>
                      {form.guardianPhone && <div>เบอร์โทรติดต่อ: <span className="font-bold text-slate-900">{form.guardianPhone}</span></div>}
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 animate-fade-in">
                    <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <span>✍️</span> กรุณากรอกข้อมูลผู้ปกครองเพิ่มเติม (เนื่องจากไม่ได้อาศัยอยู่กับบิดามารดา)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">ชื่อ-นามสกุล ผู้ปกครอง <span className="text-red-500">*</span></label>
                        <input
                          type="text"
                          name="guardianName"
                          value={form.guardianName}
                          onChange={handleChange}
                          placeholder="กรอกชื่อ-นามสกุล ผู้ปกครอง"
                          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-red-500 focus:outline-none bg-white font-medium"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">ความสัมพันธ์ <span className="text-red-500">*</span></label>
                        <select
                          name="guardianRelation"
                          value={form.guardianRelation}
                          onChange={handleChange}
                          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-red-500 focus:outline-none bg-white font-medium"
                        >
                          <option value="ปู่ย่าตายาย">ปู่ย่าตายาย</option>
                          <option value="ลุงป้าน้าอา">ลุงป้าน้าอา</option>
                          <option value="พี่น้อง">พี่น้อง</option>
                          <option value="อื่นๆ">อื่นๆ</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[11px] font-bold text-slate-700">เบอร์โทรศัพท์ติดต่อผู้ปกครอง</label>
                        <input
                          type="text"
                          name="guardianPhone"
                          value={form.guardianPhone}
                          onChange={handleChange}
                          placeholder="เบอร์โทรศัพท์ติดต่อผู้ปกครอง"
                          className="w-full rounded-lg border border-slate-300 p-2.5 text-xs focus:border-red-500 focus:outline-none bg-white font-medium"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Reference Person Section */}
              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <div className="border-b border-slate-200 pb-2">
                  <h6 className="font-extrabold text-teal-900 text-sm">ข้อมูลบุคคลอ้างอิง (ผู้ที่สามารถติดต่อได้นอกเหนือจากสมาชิกในครอบครัว) <span className="text-red-500">*</span></h6>
                  <p className="text-[11px] text-slate-500">กรุณาระบุข้อมูลบุคคลอ้างอิงที่สามารถติดต่อได้จริง 1 คนนอกครอบครัว</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ชื่อ-นามสกุล บุคคลอ้างอิง <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="refPersonName"
                      value={form.refPersonName}
                      onChange={handleChange}
                      placeholder="เช่น นายสมบูรณ์ ดีใจ"
                      className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">ความสัมพันธ์ <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="refPersonRelation"
                      value={form.refPersonRelation}
                      onChange={handleChange}
                      placeholder="เช่น เพื่อนบ้าน / ครูประจำชั้นเดิม / ญาติห่างๆ"
                      className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-600">เบอร์โทรศัพท์ติดต่อ <span className="text-red-500">*</span></label>
                    <input
                      type="text"
                      name="refPersonPhone"
                      value={form.refPersonPhone}
                      onChange={handleChange}
                      placeholder="e.g. 0812345678"
                      className="w-full rounded-lg border border-slate-250 bg-white p-2.5 text-xs focus:border-red-500 focus:outline-none font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* DYNAMIC CUSTOM FIELDS */}
              {customFields.filter((cf) => cf.active).length > 0 && (
                <div className="bg-amber-50/40 border border-amber-100 rounded-2xl p-6 space-y-4">
                  <h6 className="font-extrabold text-amber-900 text-sm border-b border-amber-200 pb-2">
                    📝 ข้อมูลเพิ่มเติมตามที่วิทยาลัยกำหนด
                  </h6>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {customFields
                      .filter((cf) => cf.active)
                      .map((cf) => (
                        <div key={cf.id} className="space-y-2 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                          <label className="text-xs font-extrabold text-slate-800 block">
                            {cf.label}{" "}
                            {cf.required && <span className="text-red-600 font-bold">*</span>}
                          </label>

                          {cf.type === "text" && (
                            <input
                              type="text"
                              value={form.customFields[cf.id] || ""}
                              onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                              className="w-full rounded-xl border border-slate-250 bg-white p-3 text-sm focus:outline-none focus:border-red-500"
                              required={cf.required}
                            />
                          )}

                          {cf.type === "number" && (
                            <input
                              type="number"
                              value={form.customFields[cf.id] || ""}
                              onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                              className="w-full rounded-xl border border-slate-250 bg-white p-3 text-sm focus:outline-none focus:border-red-500"
                              required={cf.required}
                            />
                          )}

                          {(cf.type === "select" || cf.type === "checkbox" || cf.options) && (
                            <div className="space-y-2">
                              {/* If options are available or if boolean choice, show dual-choice buttons (e.g. สนใจ vs ไม่สนใจ) */}
                              {((cf.options && cf.options.length <= 4) || cf.type === "checkbox" || cf.id === "cf_pc_spec") ? (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {(cf.options || ["สนใจ", "ไม่สนใจ"]).map((opt) => (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() => handleCustomFieldChange(cf.id, opt)}
                                      className={`px-4 py-2.5 rounded-xl border text-xs font-extrabold transition flex items-center gap-1.5 ${
                                        form.customFields[cf.id] === opt || (opt === "สนใจ" && form.customFields[cf.id] === true)
                                          ? opt === "สนใจ"
                                            ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                            : opt === "ไม่สนใจ"
                                            ? "bg-slate-700 text-white border-slate-700 shadow-sm"
                                            : "bg-red-600 text-white border-red-600 shadow-sm"
                                          : "bg-slate-50 text-slate-700 border-slate-250 hover:border-slate-300"
                                      }`}
                                    >
                                      {opt === "สนใจ" && "🟢 "}
                                      {opt === "ไม่สนใจ" && "🔴 "}
                                      {opt}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <select
                                  value={form.customFields[cf.id] || ""}
                                  onChange={(e) => handleCustomFieldChange(cf.id, e.target.value)}
                                  className="w-full rounded-xl border border-slate-250 bg-white p-3 text-sm focus:outline-none focus:border-red-500 font-bold"
                                  required={cf.required}
                                >
                                  <option value="">-- กรุณาเลือก --</option>
                                  {cf.options?.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 6: REVIEW DETAILS */}
          {currentStep === 6 && (
            <div className="space-y-6" id="form_step_5">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex gap-3 text-amber-800">
                <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
                <div className="text-xs sm:text-sm">
                  <strong>โปรดอ่านคำเตือน:</strong> กรุณาตรวจสอบข้อมูลและตัวสะกดทั้งหมดให้ถูกต้องครบถ้วน
                  ก่อนที่จะกดยืนยันการสมัครใบสมัคร หากตรวจสอบแล้วพบข้อมูลผิดพลาดภายหลัง 
                  ผู้สมัครจะต้องติดต่อขอยื่นแก้ไขกับฝ่ายทะเบียนโดยตรงที่ห้องทะเบียนเท่านั้น
                </div>
              </div>

              {/* Course & Student Header */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-4">
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                    <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2">ข้อมูลหลักสูตรที่สมัคร</h6>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600">
                      <div><span className="font-semibold">ปีการศึกษา:</span> {form.academicYear}</div>
                      <div><span className="font-semibold">รอบที่สมัคร:</span> {form.round}</div>
                      <div><span className="font-semibold">ระดับชั้น:</span> {form.level}</div>
                      <div><span className="font-semibold">สาขาวิชา:</span> {form.department}</div>
                      <div><span className="font-semibold">รหัสสาขาวิชา:</span> {form.deptCode}</div>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                    <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2">ข้อมูลส่วนตัวผู้สมัคร</h6>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600">
                      <div className="col-span-2"><span className="font-semibold">ชื่อ-นามสกุล:</span> {form.title}{form.firstName} {form.lastName}</div>
                      {form.nameChangedDetail && (
                        <div className="col-span-2"><span className="font-semibold text-red-600">ประวัติการเปลี่ยนชื่อ-สกุล:</span> {form.nameChangedDetail}</div>
                      )}
                      <div className="col-span-2"><span className="font-semibold">English Name:</span> {form.firstNameEn || "-"} {form.lastNameEn || "-"}</div>
                      <div><span className="font-semibold">บัตรประชาชน:</span> <span className="font-mono">{form.idCard}</span></div>
                      <div><span className="font-semibold">วันเกิด:</span> {formatThaiBirthDateFull(form.birthDate)} ({form.age} ปี)</div>
                      <div><span className="font-semibold">เบอร์โทรศัพท์:</span> {form.phone}</div>
                      <div><span className="font-semibold">อีเมล:</span> {form.email || "-"}</div>
                      <div className="col-span-2"><span className="font-semibold">ที่อยู่ตามทะเบียนบ้าน:</span> {form.addressNo} {form.moo && `หมู่ ${form.moo}`} {form.soi && `ซอย ${form.soi}`} {form.road && `ถนน ${form.road}`} ต.{form.subdistrict} อ.{form.district} จ.{form.province} {form.zipcode}</div>
                      <div className="col-span-2">
                        <span className="font-semibold">ที่อยู่ที่ติดต่อได้:</span>{" "}
                        {form.contactAddressSame ? (
                          <span className="text-emerald-700 font-bold">ใช้ที่อยู่เดียวกันกับทะเบียนบ้าน</span>
                        ) : (
                          <span>{form.contactAddressNo} {form.contactMoo && `หมู่ ${form.contactMoo}`} {form.contactSoi && `ซอย ${form.contactSoi}`} {form.contactRoad && `ถนน ${form.contactRoad}`} ต.{form.contactSubdistrict} อ.{form.contactDistrict} จ.{form.contactProvince} {form.contactZipcode}</span>
                        )}
                      </div>
                      <div className="col-span-2 sm:col-span-1"><span className="font-semibold">ความสามารถพิเศษ:</span> {form.specialAbility || "-"}</div>
                      <div className="col-span-2 sm:col-span-1"><span className="font-semibold">งานอดิเรก:</span> {form.hobby || "-"}</div>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                    <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2">ข้อมูลครอบครัว & บุคคลอ้างอิง</h6>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-slate-600">
                      <div><span className="font-semibold">บิดา:</span> {form.fatherName}</div>
                      <div><span className="font-semibold">อาชีพ:</span> {form.fatherOccupation || "-"}</div>
                      <div><span className="font-semibold">มารดา:</span> {form.motherName}</div>
                      <div><span className="font-semibold">อาชีพ:</span> {form.motherOccupation || "-"}</div>
                      <div><span className="font-semibold">สถานภาพสมรสผู้ปกครอง:</span> {form.familyStatus}</div>
                      <div><span className="font-semibold">ผู้ปกครองระบุ:</span> {form.guardianName ? `${form.guardianName} (${form.guardianRelation})` : "บิดา / มารดา"}</div>
                      <div className="col-span-2 border-t border-dashed border-slate-200 mt-2 pt-2">
                        <span className="font-semibold text-teal-800">👤 บุคคลอ้างอิงนอกครอบครัว:</span> {form.refPersonName} ({form.refPersonRelation}) - <span className="font-semibold">เบอร์ติดต่อ:</span> {form.refPersonPhone}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                    <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2 flex items-center gap-1">⚖️ สถานะความยินยอม PDPA & ลายเซ็น</h6>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm text-slate-600">
                      <div>
                        <span className="font-semibold text-slate-500">ความยินยอมเก็บรวบรวมข้อมูล:</span>{" "}
                        <span className="font-bold text-emerald-600">✓ ยินยอม (Mandatory)</span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">ความยินยอมเผยแพร่ภาพ/สื่อ:</span>{" "}
                        <span className={form.pdpaConsentMedia ? "font-bold text-emerald-600" : "font-bold text-slate-400"}>
                          {form.pdpaConsentMedia ? "✓ ยินยอม (Optional)" : "✗ ไม่ยินยอม"}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">ความยินยอมรับข่าวสาร/สิทธิพิเศษ:</span>{" "}
                        <span className={form.pdpaConsentMarketing ? "font-bold text-emerald-600" : "font-bold text-slate-400"}>
                          {form.pdpaConsentMarketing ? "✓ ยินยอม (Optional)" : "✗ ไม่ยินยอม"}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500">รับทราบคำแนะนำขีดฆ่าเอกสาร:</span>{" "}
                        <span className={form.pdpaMaskingAcknowledged ? "font-bold text-emerald-600" : "font-bold text-slate-400"}>
                          {form.pdpaMaskingAcknowledged ? "✓ รับทราบ" : "✗ ยังไม่รับทราบ"}
                        </span>
                      </div>
                      {form.pdpaStudentSignatureName && (
                        <div className="col-span-2 bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-100 flex justify-between items-center">
                          <span className="font-semibold text-slate-700">✍️ ลงนามโดยผู้สมัคร (นักเรียน/นักศึกษา):</span>
                          <span className="font-black text-slate-800 underline decoration-slate-400 font-mono text-sm sm:text-base">{form.pdpaStudentSignatureName}</span>
                        </div>
                      )}
                      {form.pdpaGuardianSignatureName && (
                        <div className="col-span-2 bg-emerald-50/40 p-2.5 rounded-xl border border-emerald-100 flex justify-between items-center">
                          <span className="font-semibold text-slate-700">✍️ ลงนามร่วมโดยผู้ใช้อำนาจปกครอง (ผู้ปกครอง):</span>
                          <span className="font-black text-slate-800 underline decoration-slate-400 font-mono text-sm sm:text-base">{form.pdpaGuardianSignatureName}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Photo and Education */}
                <div className="space-y-4">
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 flex flex-col items-center justify-center">
                    <div className="w-24 h-32 bg-slate-200 border rounded-xl overflow-hidden shadow-sm">
                      {photoPreview ? (
                        <img src={photoPreview} alt="Preview Final" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-slate-200 text-[10px] text-slate-400 font-bold">ไม่มีรูปถ่าย</div>
                      )}
                    </div>
                    <span className="text-xs text-slate-500 font-semibold mt-3">รูปภาพผู้สมัครเรียน</span>
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                    <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2">ประวัติการศึกษาเดิม</h6>
                    <div className="space-y-1.5 text-xs text-slate-600">
                      <div><span className="font-semibold">จบจากโรงเรียน:</span> {form.prevSchool}</div>
                      <div><span className="font-semibold">จังหวัด:</span> {form.prevSchoolProvince}</div>
                      <div><span className="font-semibold">วุฒิที่จบ:</span> {form.eduLevel}</div>
                      <div><span className="font-semibold">เกรดเฉลี่ย (GPAX):</span> <span className="text-red-600 font-black text-sm">{form.gpa}</span></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Custom fields review */}
              {Object.keys(form.customFields).length > 0 && (
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-6 space-y-3">
                  <h6 className="font-extrabold text-blue-950 text-sm border-b pb-2">คำตอบฟิลด์เพิ่มเติมจากทางวิทยาลัย</h6>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
                    {customFields
                      .filter((cf) => cf.active && form.customFields[cf.id] !== undefined)
                      .map((cf) => (
                        <div key={cf.id} className="flex justify-between border-b border-dashed border-slate-200 pb-1.5">
                          <span className="font-medium text-slate-500">{cf.label}:</span>
                          <span className="font-bold text-slate-800">
                            {cf.type === "checkbox" ? (form.customFields[cf.id] ? "ใช่ / ยินยอม" : "ไม่") : String(form.customFields[cf.id])}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Anti-Bot Verification Box & Honeypot */}
              <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-amber-400" />
                    <h6 className="font-black text-white text-sm">ระบบยืนยันความปลอดภัยป้องกันบอท (Anti-Bot Verification)</h6>
                  </div>
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 font-mono px-2 py-0.5 rounded-md">Protection Active</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-300">
                      เพื่อป้องกันบอทและโปรแกรมสแปมอัตโนมัติ กรุณาคำนวณและกรอกผลลัพธ์ของสมการตัวเลขด้านล่าง:
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      <div className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-2 font-mono text-lg font-black text-amber-400 tracking-wider flex items-center gap-2">
                        <span>{captchaNum1}</span>
                        <span>+</span>
                        <span>{captchaNum2}</span>
                        <span>=</span>
                        <span className="text-white font-bold">?</span>
                      </div>
                      <button
                        type="button"
                        onClick={refreshCaptcha}
                        className="p-2 text-slate-400 hover:text-amber-400 bg-slate-800 hover:bg-slate-700 rounded-xl border border-slate-700 transition"
                        title="เปลี่ยนโจทย์ตัวเลขใหม่"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-200">
                      กรอกคำตอบสมการเพื่อยืนยันว่าเป็นมนุษย์ <span className="text-amber-400">*</span>
                    </label>
                    <input
                      type="number"
                      value={captchaUserAnswer}
                      onChange={(e) => setCaptchaUserAnswer(e.target.value)}
                      placeholder="กรอกคำตอบตัวเลขที่นี่"
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-sm text-white font-bold placeholder-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                      required
                    />
                  </div>
                </div>

                {/* Invisible Honeypot Trap Field (Invisible to human, bots usually auto-fill) */}
                <input
                  type="text"
                  name="website_hp"
                  value={botHoneypot}
                  onChange={(e) => setBotHoneypot(e.target.value)}
                  className="hidden pointer-events-none opacity-0 absolute -z-50"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer controls */}
        <div className="bg-slate-50 border-t border-slate-100 px-8 py-4 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            {currentStep > 1 && (
              <button
                onClick={prevStep}
                className="px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-xl border border-slate-200 flex items-center gap-1.5 transition cursor-pointer text-xs sm:text-sm"
                disabled={loading}
              >
                <ArrowLeft className="w-4 h-4" /> ย้อนกลับ
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveDraft}
              className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-extrabold rounded-xl flex items-center gap-1.5 transition cursor-pointer text-xs sm:text-sm shadow-xs"
              title="บันทึกข้อมูลร่างไว้ทำต่อภายหลัง"
            >
              💾 บันทึกร่างข้อมูล (Save Draft)
            </button>
          </div>

          {currentStep < 6 ? (
            <button
              onClick={nextStep}
              className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl shadow-md flex items-center gap-1.5 transition cursor-pointer text-xs sm:text-sm"
            >
              ขั้นตอนถัดไป <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-extrabold text-base rounded-xl shadow-lg flex items-center gap-1.5 transition cursor-pointer"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" /> กำลังส่งใบสมัคร...
                </>
              ) : (
                <>
                  <FileText className="w-5 h-5" /> ส่งเอกสารยืนยันการสมัครเรียน 📝
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
