// Shared vocabulary. Every user-facing string is an { ar, en } pair.

const L = (ar, en) => ({ ar, en });

/** Verification verdicts. `tone` maps to the .v-* colour classes. */
export const VERDICTS = {
  pending:      { label: L('قيد التحقق', 'Unverified'),          tone: 'pending',      icon: 'clock' },
  supported:    { label: L('مدعوم', 'Supported'),                tone: 'supported',    icon: 'check' },
  inconclusive: { label: L('غير حاسم', 'Inconclusive'),          tone: 'inconclusive', icon: 'wave' },
  contradicted: { label: L('مناقَض', 'Contradicted'),            tone: 'contradicted', icon: 'cross' },
  // Finer-grained outcomes used inside an investigation
  overstated:   { label: L('مبالَغ فيه', 'Overstated'),          tone: 'contradicted', icon: 'cross' },
  direction:    { label: L('الاتجاه مدعوم', 'Direction supported'), tone: 'supported', icon: 'check' },
  open:         { label: L('سؤال مفتوح', 'Open question'),       tone: 'pending',      icon: 'clock' },
  unmeasured:   { label: L('خارج القياس', 'Not measured'),       tone: 'neutral',      icon: 'minus' },
};

/** The three disciplines that are fused. Order is fixed everywhere. */
export const DISCIPLINES = [
  { id: 'osint',  code: 'OSINT',  label: L('ما يُنشر', 'Reported'), icon: 'doc' },
  { id: 'geoint', code: 'GEOINT', label: L('ما يُرصد', 'Observed'), icon: 'scope' },
  { id: 'data',   code: 'DATA',   label: L('ما يُقاس', 'Measured'), icon: 'bars' },
];

export const UI = {
  product: 'FUSION',
  republic: L('جمهورية العراق', 'Republic of Iraq'),
  center: L('مركز الرصد الوطني', 'National Watch Center'),
  nav: {
    watch: L('الرصد العام', 'Global Watch'),
    studio: L('استوديو الدمج', 'Fusion Studio'),
    briefs: L('الإحاطات', 'Briefings'),
    assistant: L('المساعد الرقمي', 'Digital Assistant'),
  },
  clock: {
    watch: L('السبت 12 كانون الأول 2026 · 08:00 بغداد', 'Saturday 12 December 2026 · 08:00 Baghdad'),
    studio: L('السبت 12 كانون الأول 2026 · 08:20 بغداد', 'Saturday 12 December 2026 · 08:20 Baghdad'),
    briefs: L('السبت 12 كانون الأول 2026 · 08:35 بغداد', 'Saturday 12 December 2026 · 08:35 Baghdad'),
    assistant: L('السبت 12 كانون الأول 2026 · 08:45 بغداد', 'Saturday 12 December 2026 · 08:45 Baghdad'),
  },
  ask: L('اسأل المساعد', 'Ask the assistant'),
  home: L('العودة إلى الرصد العام', 'Back to Global Watch'),
  sources: L('المصادر', 'Sources'),
  close: L('إغلاق', 'Close'),
  newTag: L('جديد', 'New'),
};

export { L };
