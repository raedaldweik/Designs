/** Arabic for V9: data, keyed by its English text. */
export const DICT_V9_DATA: Record<string, string> = {
  // the page
  Lineage: 'مسار البيانات',
  'Tables and query': 'الجداول والاستعلام',
  'Record matching': 'مطابقة السجلات',
  'Access and audit': 'الصلاحيات والتدقيق',
  'Ministry systems and scanned files land in Cloud Storage, are read into fields, and are joined in BigQuery, where every page of this app reads them.':
    'تصل أنظمة الوزارات والملفات الممسوحة إلى Cloud Storage، وتُقرأ إلى حقول، ثم تُربط في BigQuery حيث تقرؤها صفحات هذا التطبيق كلها.',
  'Four datasets in BigQuery, and the query that sets the T-1162 bid against nine comparable contracts.':
    'أربع مجموعات بيانات في BigQuery، والاستعلام الذي يقارن عطاء T-1162 بتسعة عقود مماثلة.',
  'One company spelled six ways in Arabic and English, resolved into one record with the identifiers that join it.':
    'شركة واحدة مكتوبة بستّ صيغ بالعربية والإنجليزية، جُمعت في سجل واحد مع المعرّفات التي تربط بينها.',
  'Who may see what, enforced in BigQuery by role, by ministry and by column, and every query logged.':
    'من يحق له رؤية ماذا، تفرضه BigQuery حسب الدور والوزارة والعمود، مع تسجيل كل استعلام.',
  Datasets: 'مجموعات البيانات',
  'Table rows': 'صفوف الجداول',
  Tables: 'الجداول',
  M: 'مليون',

  // lineage
  'Data lineage': 'مسار البيانات',
  'From source to page': 'من المصدر إلى الصفحة',
  'The record followed': 'السجل المتتبَّع',
  'Follow a record': 'تتبّع سجل',
  Landing: 'الاستلام',
  Warehouse: 'المستودع',
  Answering: 'الإجابة',
  'Reading and extraction': 'القراءة والاستخراج',

  // tables and query
  'Datasets and tables': 'مجموعات البيانات والجداول',
  Explorer: 'المستكشف',
  'Read by the price query': 'يقرؤه استعلام الأسعار',
  'property graph': 'رسم بياني للخصائص',
  Size: 'الحجم',
  'Partitioned by': 'مقسَّم حسب',
  'Clustered by': 'مجمَّع حسب',
  Column: 'العمود',
  'Policy tag': 'وسم السياسة',
  Description: 'الوصف',
  'Query editor': 'محرر الاستعلامات',
  Location: 'الموقع',
  'The same query is shown on Ask and Agents, so all three read the same SQL.': 'يظهر الاستعلام نفسه في «اسأل» و«الوكلاء»، فتقرأ الصفحات الثلاث شيفرة SQL ذاتها.',
  'Query results': 'نتائج الاستعلام',
  'Prices in IQD bn a unit; the tables store dinars.': 'الأسعار بمليارات الدنانير للوحدة، وتُخزَّن في الجداول بالدينار.',
  'Unit price as a share of the median of comparable contracts': 'سعر الوحدة نسبةً إلى وسيط العقود المماثلة',
  'Comparable contract': 'عقد مماثل',
  'T-1162 bid': 'عطاء T-1162',
  Job: 'المهمة',
  'Run by': 'نفّذها',
  'billed {b}': 'المحتسَب {b}',
  'Slot time': 'زمن الخانات الحسابية',
  Partitions: 'الأقسام',
  'Prepared in advance: the result and the job statistics were computed from the synthetic data. The query is not run now.':
    'أُعدّ مسبقاً: احتُسبت النتيجة وإحصاءات المهمة من البيانات التجريبية، ولا يُشغَّل الاستعلام الآن.',

  // record matching
  'Six records, one company': 'ستة سجلات لشركة واحدة',
  'Point at a record or an identifier to see what joins them': 'أشِر إلى سجل أو معرّف لترى ما يربط بينها',
  'merged automatically': 'دُمجت تلقائياً',
  'Identifiers that join the records': 'المعرّفات التي تربط السجلات',
  'In {a} of {b} records': 'في {a} من {b} سجلات',
  'How the records were matched': 'كيف طوبقت السجلات',
  'Normalise the names': 'توحيد صيغ الأسماء',
  'Company forms are dropped, letter forms unified and abbreviations expanded.': 'تُحذف صفات الشركة، وتُوحَّد أشكال الحروف، وتُفكّ الاختصارات.',
  becomes: 'تصبح',
  'Read across scripts': 'القراءة عبر الخطّين',
  'Gemini reads لاماسو and Lamassu as one name, and Lamasu and Lammasu as spellings of it.':
    'يقرأ Gemini «لاماسو» و«Lamassu» اسماً واحداً، و«Lamasu» و«Lammasu» صيغتين له.',
  'Compare identifiers': 'مقارنة المعرّفات',
  'Each record must share a registry number, tax number, address or phone with the registry record.':
    'يجب أن يشترك كل سجل مع سجل الشركات في رقم التسجيل أو الرقم الضريبي أو العنوان أو الهاتف.',
  'Score and decide': 'التقييم والقرار',
  'registrations matched this week': 'تسجيلاً طوبق هذا الأسبوع',
  'Written to': 'كُتبت في',
  'Registrations {a} · companies {b}': 'التسجيلات {a} · الشركات {b}',
  'Name scores are illustrative.': 'درجات تشابه الأسماء توضيحية.',

  // access and audit
  Roles: 'الأدوار',
  You: 'أنت',
  'The same query, as this role sees it': 'الاستعلام نفسه كما يراه هذا الدور',
  Query: 'الاستعلام',
  'Row policy ministry_health returns the Ministry of Health’s 3 rows of 5. Names show as initials, phones as their last four digits; accounts are nullified for this role.':
    'تُعيد سياسة الصفوف ministry_health ثلاثة صفوف من خمسة تخص وزارة الصحة. تظهر الأسماء بالأحرف الأولى والهواتف بآخر أربعة أرقام، وتُحجب الحسابات عن هذا الدور.',
  'All 5 rows. Names show as initials and phones as their last four digits; the agents get no bank accounts.':
    'الصفوف الخمسة كلها. تظهر الأسماء بالأحرف الأولى والهواتف بآخر أربعة أرقام، ولا يطّلع الوكلاء على الحسابات المصرفية.',
  'All 5 rows. Names show as initials, phones and accounts as their last four digits. No role in this demo sees full names or numbers.':
    'الصفوف الخمسة كلها. تظهر الأسماء بالأحرف الأولى، والهواتف والحسابات بآخر أربعة أرقام. ولا يرى أي دور في هذا العرض الأسماء أو الأرقام كاملة.',
  'Access denied': 'رُفض الوصول',
  'This role reads aggregate views only: national and ministry totals, with no names, phones or accounts. The attempt is logged.':
    'يقرأ هذا الدور العروض الإجمالية فقط: مجاميع وطنية ووزارية بلا أسماء أو هواتف أو حسابات. وتُسجَّل المحاولة.',
  'Row access by ministry': 'الوصول إلى الصفوف حسب الوزارة',
  'Policy tags': 'وسوم السياسات',
  'Audit log, this morning': 'سجل التدقيق صباح اليوم',
  'Audit log': 'سجل التدقيق',
  'Today since 06:00': 'اليوم منذ 06:00',
};
