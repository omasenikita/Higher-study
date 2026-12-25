import type {
  CategoryId,
  DifficultyTier,
  EducationalCategory,
  LanguageCode,
  LanguageOption,
  PerformanceBand,
  StandardizedEvaluationReport,
  StudentPersonaProfile,
} from '../types/domain';

export const HERO_CAMPUS_IMAGE = '/src/assets/images/student_hero_campus_1798004399769.jpg';
const AVATAR_CONFUSED = '/src/assets/images/persona_confused_student_1798004398093.jpg';
const AVATAR_CAREER = '/src/assets/images/persona_career_student_1798004400444.jpg';
const AVATAR_PARENT = '/src/assets/images/persona_parent_student_1798004400933.jpg';

export const BOOTSTRAP_ADMIN_EMAIL = 'nainashahane013@gmail.com';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', regionHint: 'Pan-India' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', regionHint: 'North & Central' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', regionHint: 'Maharashtra' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', regionHint: 'Karnataka' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', regionHint: 'Tamil Nadu' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', regionHint: 'Andhra & Telangana' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', regionHint: 'West Bengal' },
  { code: 'or', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', regionHint: 'Odisha' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', regionHint: 'Kerala' },
];

export const LANGUAGE_MAP: Record<LanguageCode, LanguageOption> = SUPPORTED_LANGUAGES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<LanguageCode, LanguageOption>
);

export const EDUCATIONAL_CATEGORIES: EducationalCategory[] = [
  {
    id: 'science_medical',
    label: 'Science and Medical',
    shortLabel: 'Medical & Science',
    description: 'Clinical degrees, allied health sciences, life sciences, and NEET pathways.',
    courses: [
      'MBBS',
      'BDS',
      'BAMS',
      'BHMS',
      'BPT',
      'B.Sc Nursing',
      'Pharmacy',
      'Biotechnology',
      'B.Sc',
      'Medical PG',
      'MD and MS',
      'NEET UG and NEET PG',
    ],
    sampleExams: ['NEET UG', 'NEET PG', 'MHT CET (PCB)', 'CUET UG'],
  },
  {
    id: 'engineering_tech',
    label: 'Engineering and Technology',
    shortLabel: 'Engineering & Tech',
    description: 'Core engineering, computer science, AI, data science, and state/national exams.',
    courses: [
      'B.Tech',
      'B.E.',
      'Computer Science Engineering',
      'Artificial Intelligence',
      'Data Science',
      'Mechanical Engineering',
      'Civil Engineering',
      'Electrical Engineering',
      'Electronics Engineering',
      'Information Technology',
    ],
    sampleExams: ['JEE Main', 'JEE Advanced', 'MHT CET', 'KCET', 'WBJEE', 'TNEA'],
  },
  {
    id: 'management_commerce',
    label: 'Management and Commerce',
    shortLabel: 'Mgmt & Commerce',
    description: 'Business degrees, accounting credentials, finance careers, and B-school admissions.',
    courses: ['BBA', 'MBA', 'B.Com', 'M.Com', 'CA', 'CS', 'Banking and Finance'],
    sampleExams: ['CAT', 'CMAT', 'MAH MBA CET', 'MAT', 'CUET'],
  },
  {
    id: 'arts_other',
    label: 'Arts and Other Courses',
    shortLabel: 'Arts & Others',
    description: 'Law, design, architecture, media, hospitality, teaching, and diploma programs.',
    courses: [
      'BA',
      'MA',
      'Law',
      'LLB',
      'Journalism',
      'Hotel Management',
      'Design',
      'Architecture',
      'Education',
      'Diploma Courses',
    ],
    sampleExams: ['CLAT', 'AILET', 'NATA', 'NID DAT', 'CUET', 'NCHMCT JEE'],
  },
];

export const CATEGORY_MAP: Record<CategoryId, EducationalCategory> = EDUCATIONAL_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, EducationalCategory>
);

export const DIFFICULTY_TIERS: Array<{
  tier: DifficultyTier;
  description: string;
}> = [
  {
    tier: 'Beginner',
    description: 'Straightforward questions on eligibility, basic fees, and course overview.',
  },
  {
    tier: 'Intermediate',
    description: 'Follow-ups on entrance exams, cutoffs, hostels, scholarships, and placements.',
  },
  {
    tier: 'Advanced',
    description: 'Challenging comparisons, quota nuances, low-score backups, and parent conflicts.',
  },
];

export const STUDENT_PERSONAS: StudentPersonaProfile[] = [
  {
    id: 'confused',
    label: 'Confused Student',
    studentName: 'Priyanka Shahane',
    trait: 'Unsure which course or college fits best and needs simple, step-by-step guidance.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Kore',
  },
  {
    id: 'curious',
    label: 'Curious Student',
    studentName: 'Priyanka Shahane',
    trait: 'Asks multiple structured follow-up questions on eligibility, fees, and documents.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Zephyr',
  },
  {
    id: 'budget_conscious',
    label: 'Budget-Conscious Student',
    studentName: 'Priyanka Shahane',
    trait: 'Focused on affordable government/private fee comparisons, scholarships, and loans.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Zephyr',
  },
  {
    id: 'career_focused',
    label: 'Career-Focused Student',
    studentName: 'Priyanka Shahane',
    trait: 'Probes placement percentages, recruiter types, internships, and career growth.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Kore',
  },
  {
    id: 'comparison',
    label: 'Comparison Student',
    studentName: 'Priyanka Shahane',
    trait: 'Compares two colleges, AIQ vs State Quota, or private vs government trade-offs.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Kore',
  },
  {
    id: 'parent_influenced',
    label: 'Parent-Influenced Student',
    studentName: 'Priyanka Shahane',
    trait: 'Balances personal career interests with parents’ preferences on safety and fees.',
    avatarUrl: AVATAR_CONFUSED,
    initials: 'PS',
    voiceName: 'Zephyr',
  },
];

export const EVALUATION_RUBRIC: Array<{
  key: keyof StandardizedEvaluationReport['criteria'];
  label: string;
  maxMarks: number;
  description: string;
}> = [
  {
    key: 'courseKnowledge',
    label: 'Course Knowledge',
    maxMarks: 20,
    description: 'Depth and clarity on subjects, specialisations, duration, and career pathways.',
  },
  {
    key: 'collegeKnowledge',
    label: 'College Knowledge',
    maxMarks: 20,
    description: 'Accuracy on government vs private options, approvals, accreditation, and campus fit.',
  },
  {
    key: 'admissionProcessKnowledge',
    label: 'Admission Process Knowledge',
    maxMarks: 20,
    description: 'Eligibility, entrance exams, AIQ vs State Quota, CAP rounds, management quota, and documents.',
  },
  {
    key: 'communicationSkills',
    label: 'Communication Skills',
    maxMarks: 15,
    description: 'Empathy, active listening, tone, simplicity of language, and structured guidance.',
  },
  {
    key: 'accuracyOfInformation',
    label: 'Accuracy of Information',
    maxMarks: 15,
    description: 'Factual correctness without inventing dates, fees, cutoffs, or guaranteed placements.',
  },
  {
    key: 'problemSolvingSkills',
    label: 'Problem-Solving Skills',
    maxMarks: 10,
    description: 'Handling low scores, tight budgets, missed deadlines, and family disagreements.',
  },
];

export const DOMAIN_KEYWORDS: Array<{ id: string; label: string; keywords: string[] }> = [
  {
    id: 'course_info',
    label: 'Course Information',
    keywords: ['course', 'duration', 'syllabus', 'subject', 'specialisation', 'specialization', 'branch', 'stream', 'curriculum'],
  },
  {
    id: 'eligibility',
    label: 'Eligibility Criteria',
    keywords: ['eligible', 'eligibility', 'percentage', '12th', 'criteria', 'age', 'marks', 'qualifying', 'pcm', 'pcb'],
  },
  {
    id: 'exams',
    label: 'Entrance Exams',
    keywords: ['neet', 'jee', 'cet', 'cat', 'cmat', 'clat', 'cuet', 'nata', 'exam', 'cutoff', 'rank', 'score', 'compulsory'],
  },
  {
    id: 'colleges',
    label: 'College Selection',
    keywords: ['college', 'university', 'campus', 'location', 'naac', 'aicte', 'nmc', 'ugc', 'approval', 'accreditation', 'hostel'],
  },
  {
    id: 'govt_private',
    label: 'Govt vs Private',
    keywords: ['government', 'govt', 'private', 'deemed', 'semi-government', 'autonomous', 'public'],
  },
  {
    id: 'admission_process',
    label: 'Admission Procedure',
    keywords: ['admission', 'process', 'procedure', 'application', 'apply', 'form', 'direct', 'management quota', 'merit'],
  },
  {
    id: 'fees',
    label: 'Fees & Scholarships',
    keywords: ['fee', 'fees', 'tuition', 'scholarship', 'loan', 'concession', 'budget', 'cost', 'installment', 'financial'],
  },
  {
    id: 'documents',
    label: 'Documents Required',
    keywords: ['document', 'documents', 'marksheet', 'certificate', 'domicile', 'caste', 'aadhaar', 'migration', 'transfer', 'income'],
  },
  {
    id: 'dates',
    label: 'Important Dates',
    keywords: ['date', 'dates', 'deadline', 'schedule', 'last date', 'timeline', 'month', 'registration open', 'reporting'],
  },
  {
    id: 'counselling',
    label: 'Counselling Process',
    keywords: ['counselling', 'counseling', 'cap', 'round', 'quota', 'state quota', 'all india', 'aiq', 'allotment', 'choice filling'],
  },
  {
    id: 'career',
    label: 'Career Opportunities',
    keywords: ['career', 'opportunity', 'opportunities', 'higher studies', 'pg', 'abroad', 'job role', 'government job'],
  },
  {
    id: 'placements',
    label: 'Placements & Scope',
    keywords: ['placement', 'placements', 'package', 'salary', 'internship', 'recruiter', 'company', 'scope', 'future'],
  },
];

export function detectDomainsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const item of DOMAIN_KEYWORDS) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      hits.push(item.label);
    }
  }
  return hits;
}

export function getPerformanceStyle(level: PerformanceBand | string): {
  text: string;
  bg: string;
  bar: string;
  range: string;
} {
  switch (level) {
    case 'Excellent':
      return { text: 'text-[#047857]', bg: 'bg-[#ECFDF5]', bar: 'bg-[#047857]', range: '90–100' };
    case 'Very Good':
      return { text: 'text-[#D94E2A]', bg: 'bg-[#FFF1ED]', bar: 'bg-[#D94E2A]', range: '75–89' };
    case 'Good':
      return { text: 'text-[#B45309]', bg: 'bg-[#FFFBEB]', bar: 'bg-[#B45309]', range: '60–74' };
    case 'Needs Improvement':
      return { text: 'text-[#C2410C]', bg: 'bg-[#FFF7ED]', bar: 'bg-[#C2410C]', range: '40–59' };
    default:
      return { text: 'text-[#B91C1C]', bg: 'bg-[#FEF2F2]', bar: 'bg-[#B91C1C]', range: '<40' };
  }
}

export function pickRandomScenario(categories: EducationalCategory[] = EDUCATIONAL_CATEGORIES): {
  categoryId: CategoryId;
  courseName: string;
  difficulty: DifficultyTier;
  persona: StudentPersonaProfile;
} {
  const pool = categories.length > 0 ? categories : EDUCATIONAL_CATEGORIES;
  const cat = pool[Math.floor(Math.random() * pool.length)];
  const courseList = cat.courses.length > 0 ? cat.courses : ['General Counselling'];
  const courseName = courseList[Math.floor(Math.random() * courseList.length)];
  const tiers: DifficultyTier[] = ['Beginner', 'Intermediate', 'Advanced'];
  const difficulty = tiers[Math.floor(Math.random() * tiers.length)];
  const persona = STUDENT_PERSONAS[Math.floor(Math.random() * STUDENT_PERSONAS.length)];
  return { categoryId: cat.id, courseName, difficulty, persona };
}

export function generateShortCode(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const chars = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-${num}${chars}`;
}
