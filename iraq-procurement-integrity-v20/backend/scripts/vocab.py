"""Bilingual word lists the data generator builds titles and company names from. All of it is invented."""

# What each ministry buys: (English, Arabic). "{p}" is the place.
ITEMS = {
    "moe": [
        ("33/11 kV substation, {p}", "محطة ثانوية 33/11 ك.ف، {p}"),
        ("Distribution transformers, {p}", "محولات توزيع، {p}"),
        ("11 kV feeder rehabilitation, {p}", "تأهيل مغذيات 11 ك.ف، {p}"),
        ("Gas turbine spare parts, {p}", "قطع غيار توربينات غازية، {p}"),
        ("Underground cable supply, {p}", "تجهيز قابلوات أرضية، {p}"),
        ("Smart meters, {p}", "عدادات ذكية، {p}"),
        ("Overhead line maintenance, {p}", "صيانة خطوط هوائية، {p}"),
        ("Switchgear panels, {p}", "لوحات قواطع، {p}"),
        ("Power station fuel handling, {p}", "منظومة مناولة وقود محطة كهرباء، {p}"),
    ],
    "moh": [
        ("Medical consumables, {p} health directorate", "مستلزمات طبية، دائرة صحة {p}"),
        ("Dialysis machines, {p}", "أجهزة غسل الكلى، {p}"),
        ("Hospital generators, {p}", "مولدات مستشفيات، {p}"),
        ("Laboratory analysers, {p}", "أجهزة تحليل مختبرية، {p}"),
        ("Ambulances, {p}", "سيارات إسعاف، {p}"),
        ("Primary care centre fit-out, {p}", "تأثيث مركز رعاية أولية، {p}"),
        ("Oxygen plant, {p}", "معمل أوكسجين، {p}"),
        ("Pharmaceutical cold storage, {p}", "مخازن مبردة للأدوية، {p}"),
        ("Operating theatre equipment, {p}", "تجهيزات صالات العمليات، {p}"),
        ("Hospital cleaning services, {p}", "خدمات تنظيف المستشفيات، {p}"),
    ],
    "mot": [
        ("Rail track renewal, {p}", "تجديد سكة حديد، {p}"),
        ("Port handling equipment, {p}", "معدات مناولة الموانئ، {p}"),
        ("Airport lighting, {p}", "إنارة مطار، {p}"),
        ("Bus fleet maintenance, {p}", "صيانة أسطول الحافلات، {p}"),
        ("Signalling system, {p}", "منظومة إشارات، {p}"),
        ("Passenger terminal works, {p}", "أعمال محطة مسافرين، {p}"),
        ("Dredging services, {p}", "خدمات كري وحفر، {p}"),
        ("Weighbridge stations, {p}", "محطات وزن، {p}"),
    ],
    "moch": [
        ("Road resurfacing, {p}", "إكساء طرق، {p}"),
        ("Bridge maintenance, {p}", "صيانة جسور، {p}"),
        ("Housing complex infrastructure, {p}", "بنى تحتية لمجمع سكني، {p}"),
        ("Sewer network extension, {p}", "توسعة شبكة مجاري، {p}"),
        ("Municipal building, {p}", "بناية بلدية، {p}"),
        ("Street lighting, {p}", "إنارة شوارع، {p}"),
        ("Dual carriageway section, {p}", "مقطع طريق بممرين، {p}"),
        ("Storm drainage, {p}", "تصريف مياه الأمطار، {p}"),
        ("Asphalt plant supply, {p}", "تجهيز معمل إسفلت، {p}"),
    ],
    "motr": [
        ("Grain silo maintenance, {p}", "صيانة سايلو حبوب، {p}"),
        ("Food basket transport, {p}", "نقل مفردات السلة الغذائية، {p}"),
        ("Rice supply, {p} warehouses", "تجهيز رز، مخازن {p}"),
        ("Warehouse racking, {p}", "رفوف مخازن، {p}"),
        ("Fumigation services, {p}", "خدمات تعفير، {p}"),
        ("Sugar supply, {p} warehouses", "تجهيز سكر، مخازن {p}"),
        ("Cooking oil supply, {p}", "تجهيز زيت طعام، {p}"),
    ],
    "moo": [
        ("Pipeline section replacement, {p}", "استبدال مقطع أنبوب، {p}"),
        ("Wellhead equipment, {p}", "معدات رؤوس الآبار، {p}"),
        ("Depot fire-fighting system, {p}", "منظومة إطفاء مستودع، {p}"),
        ("Pump station overhaul, {p}", "تأهيل محطة ضخ، {p}"),
        ("Product tankers, {p}", "صهاريج منتجات نفطية، {p}"),
        ("Corrosion protection, {p}", "حماية من التآكل، {p}"),
        ("Metering skids, {p}", "منظومات قياس، {p}"),
        ("Refinery laboratory supplies, {p}", "تجهيزات مختبر مصفى، {p}"),
    ],
    "mowr": [
        ("Irrigation canal lining, {p}", "تبطين قناة ري، {p}"),
        ("Pumping station maintenance, {p}", "صيانة محطة ضخ، {p}"),
        ("Regulator gates, {p}", "بوابات نواظم، {p}"),
        ("River dredging, {p}", "كري نهر، {p}"),
        ("Drainage pumps, {p}", "مضخات بزل، {p}"),
        ("Excavators for canal works, {p}", "حفارات لأعمال القنوات، {p}"),
        ("Flood embankment repair, {p}", "ترميم سداد فيضانية، {p}"),
    ],
    "moc": [
        ("Fibre backbone section, {p}", "مقطع شبكة ألياف ضوئية، {p}"),
        ("Exchange power systems, {p}", "منظومات طاقة للبدالات، {p}"),
        ("Postal sorting equipment, {p}", "معدات فرز بريدي، {p}"),
        ("Microwave links, {p}", "وصلات مايكروويف، {p}"),
        ("Data centre cooling, {p}", "تبريد مركز بيانات، {p}"),
    ],
    "moed": [
        ("School furniture, {p}", "أثاث مدرسي، {p}"),
        ("Classroom block, {p}", "جناح صفوف دراسية، {p}"),
        ("School rehabilitation, {p}", "تأهيل مدرسة، {p}"),
        ("Textbook printing, {p} directorate", "طباعة كتب منهجية، مديرية {p}"),
        ("Science laboratory kits, {p}", "حقائب مختبرات علوم، {p}"),
        ("School water coolers, {p}", "برادات ماء للمدارس، {p}"),
        ("Computer rooms, {p}", "قاعات حاسوب، {p}"),
        ("School sanitation units, {p}", "مجاميع صحية للمدارس، {p}"),
    ],
    "moim": [
        ("Cement plant spare parts, {p}", "قطع غيار معمل سمنت، {p}"),
        ("Fertiliser plant catalyst, {p}", "عوامل مساعدة لمعمل أسمدة، {p}"),
        ("Factory boilers, {p}", "مراجل معمل، {p}"),
        ("Industrial raw materials, {p}", "مواد أولية صناعية، {p}"),
        ("Production line overhaul, {p}", "تأهيل خط إنتاجي، {p}"),
    ],
    "moa": [
        ("Veterinary vaccines, {p}", "لقاحات بيطرية، {p}"),
        ("Seed supply, {p}", "تجهيز بذور، {p}"),
        ("Sprinkler irrigation sets, {p}", "منظومات ري بالرش، {p}"),
        ("Grain dryers, {p}", "مجففات حبوب، {p}"),
        ("Tractors, {p}", "ساحبات زراعية، {p}"),
        ("Pesticide supply, {p}", "تجهيز مبيدات، {p}"),
    ],
    "mohe": [
        ("University laboratory equipment, {p}", "أجهزة مختبرات جامعية، {p}"),
        ("Lecture hall block, {p}", "بناية قاعات دراسية، {p}"),
        ("Student housing maintenance, {p}", "صيانة أقسام داخلية، {p}"),
        ("Library systems, {p}", "أنظمة مكتبات، {p}"),
        ("Campus network, {p}", "شبكة حرم جامعي، {p}"),
        ("Teaching hospital furniture, {p}", "أثاث مستشفى تعليمي، {p}"),
    ],
}

# Company names: first word, second word, and a trade by sector.
NAME_A = [
    ("Ufuq", "أفق"), ("Nakheel", "نخيل"), ("Jisr", "جسر"), ("Wahat", "واحة"), ("Qimam", "قمم"), ("Manar", "منار"),
    ("Darb", "درب"), ("Sada", "صدى"), ("Burj", "برج"), ("Rawabi", "روابي"), ("Shams", "شمس"), ("Najmat", "نجمة"),
    ("Diyar", "ديار"), ("Ard", "أرض"), ("Bab", "باب"), ("Sahl", "سهل"), ("Nahr", "نهر"), ("Tall", "تل"),
    ("Rukn", "ركن"), ("Dhilal", "ظلال"), ("Mawj", "موج"), ("Fajr", "فجر"), ("Noor", "نور"), ("Riyah", "رياح"),
    ("Sawahil", "سواحل"), ("Hadaiq", "حدائق"), ("Abraj", "أبراج"), ("Jinan", "جنان"), ("Maysam", "ميسم"), ("Bayariq", "بيارق"),
    ("Asas", "أساس"), ("Imad", "عماد"), ("Rafid", "رافد"), ("Sanabil", "سنابل"), ("Qawafil", "قوافل"), ("Masar", "مسار"),
    ("Marafi", "مرافئ"), ("Thimar", "ثمار"), ("Afaq", "آفاق"), ("Rimal", "رمال"),
]
NAME_B = [
    ("Dijla", "دجلة"), ("Al-Furat", "الفرات"), ("Al-Shatt", "الشط"), ("Babil", "بابل"), ("Al-Janoub", "الجنوب"), ("Al-Shamal", "الشمال"),
    ("Al-Ahwar", "الأهوار"), ("Al-Hadar", "الحضر"), ("Al-Khaleej", "الخليج"), ("Al-Nahrain", "النهرين"), ("Sumer", "سومر"), ("Akkad", "أكد"),
    ("Al-Rafidain", "الرافدين"), ("Al-Badia", "البادية"), ("Al-Sahra", "الصحراء"), ("Al-Wadi", "الوادي"), ("Al-Jazira", "الجزيرة"), ("Al-Gharraf", "الغراف"),
    ("Al-Zab", "الزاب"), ("Hamrin", "حمرين"), ("Sinjar", "سنجار"), ("Al-Mashriq", "المشرق"), ("Al-Madain", "المدائن"), ("Ur", "أور"),
    ("Uruk", "أوروك"), ("Al-Wasat", "الوسط"), ("Al-Diyar", "الديار"), ("Al-Iraq", "العراق"), ("Al-Sawad", "السواد"), ("Al-Thaghr", "الثغر"),
]
TRADE = {
    "moe": [("Electrical Works", "للأعمال الكهربائية"), ("Power Engineering", "لهندسة الطاقة"), ("Energy Supplies", "لتجهيزات الطاقة")],
    "moh": [("Medical Supplies", "للتجهيزات الطبية"), ("Medical Systems", "للأنظمة الطبية"), ("Scientific Bureau", "المكتب العلمي")],
    "mot": [("Transport Services", "لخدمات النقل"), ("Logistics", "للخدمات اللوجستية"), ("Marine Works", "للأعمال البحرية")],
    "moch": [("Contracting", "للمقاولات"), ("Construction", "للإنشاءات"), ("Roads and Bridges", "للطرق والجسور")],
    "motr": [("General Trading", "للتجارة العامة"), ("Food Supplies", "للمواد الغذائية"), ("Storage and Transport", "للخزن والنقل")],
    "moo": [("Oil Services", "للخدمات النفطية"), ("Industrial Supplies", "للتجهيزات الصناعية"), ("Pipeline Works", "لأعمال الأنابيب")],
    "mowr": [("Water Works", "لأعمال المياه"), ("Irrigation Contracting", "لمقاولات الري"), ("Pumps and Plant", "للمضخات والمعدات")],
    "moc": [("Communications", "للاتصالات"), ("Technology", "للتقنيات"), ("Networks", "للشبكات")],
    "moed": [("School Supplies", "للتجهيزات المدرسية"), ("Furniture", "للأثاث"), ("Building Works", "لأعمال البناء")],
    "moim": [("Industries", "للصناعات"), ("Technical Supplies", "للتجهيزات الفنية"), ("Machinery", "للمكائن")],
    "moa": [("Agricultural Supplies", "للتجهيزات الزراعية"), ("Agricultural Services", "للخدمات الزراعية"), ("Veterinary Supplies", "للتجهيزات البيطرية")],
    "mohe": [("Laboratory Supplies", "للتجهيزات المختبرية"), ("Educational Systems", "للأنظمة التعليمية"), ("General Contracting", "للمقاولات العامة")],
}

# Capital projects by ministry: (kind, English, Arabic).
PROJECTS = {
    "moe": [("substation", "132 kV substation, {p}", "محطة تحويل 132 ك.ف، {p}"), ("line", "Transmission line, {p}", "خط نقل، {p}"), ("plant", "Power station unit, {p}", "وحدة توليد، {p}")],
    "moh": [("hospital", "General hospital, {p}", "مستشفى عام، {p}"), ("clinic", "Primary care centres, {p}", "مراكز رعاية أولية، {p}"), ("hospital", "Specialist centre, {p}", "مركز تخصصي، {p}")],
    "mot": [("rail", "Rail line section, {p}", "مقطع خط سكة، {p}"), ("port", "Port berth works, {p}", "أعمال رصيف ميناء، {p}"), ("airport", "Airport apron, {p}", "ساحة وقوف طائرات، {p}")],
    "moch": [("road", "Highway section, {p}", "مقطع طريق سريع، {p}"), ("bridge", "River bridge, {p}", "جسر نهري، {p}"), ("housing", "Housing complex, {p}", "مجمع سكني، {p}"), ("sewer", "Sewer network, {p}", "شبكة مجاري، {p}")],
    "motr": [("silo", "Grain silo, {p}", "سايلو حبوب، {p}"), ("warehouse", "Central warehouses, {p}", "مخازن مركزية، {p}")],
    "moo": [("pipeline", "Product pipeline, {p}", "أنبوب منتجات، {p}"), ("depot", "Storage depot, {p}", "مستودع خزن، {p}"), ("pumping", "Pump station, {p}", "محطة ضخ، {p}")],
    "mowr": [("water", "Water treatment units, {p}", "وحدات معالجة مياه، {p}"), ("pumping", "Irrigation pumping station, {p}", "محطة ضخ إروائية، {p}"), ("canal", "Main canal lining, {p}", "تبطين قناة رئيسة، {p}")],
    "moc": [("fibre", "Fibre network, {p}", "شبكة ألياف ضوئية، {p}"), ("exchange", "Exchange building, {p}", "بناية بدالة، {p}")],
    "moed": [("school", "Primary school, 18 classrooms, {p}", "مدرسة ابتدائية 18 صفاً، {p}"), ("school", "Secondary school, {p}", "مدرسة ثانوية، {p}"), ("school", "School complex, {p}", "مجمع مدارس، {p}")],
    "moim": [("factory", "Factory rehabilitation, {p}", "تأهيل معمل، {p}"), ("factory", "Production line, {p}", "خط إنتاجي، {p}")],
    "moa": [("pivots", "Pivot irrigation scheme, {p}", "مشروع ري محوري، {p}"), ("silo", "Seed storage, {p}", "مخازن بذور، {p}")],
    "mohe": [("campus", "University college building, {p}", "بناية كلية جامعية، {p}"), ("campus", "Student housing, {p}", "أقسام داخلية، {p}")],
}

DISTRICTS = [
    ("Al-Markaz", "المركز"), ("Al-Sinaa", "الصناعة"), ("Al-Jamia", "الجامعة"), ("Al-Askari", "العسكري"), ("Al-Muallimin", "المعلمين"),
    ("Al-Salam", "السلام"), ("Al-Nasr", "النصر"), ("Al-Zahra", "الزهراء"), ("Al-Wahda", "الوحدة"), ("Al-Andalus", "الأندلس"),
]

METHOD_AR = {
    "Open tender": "مناقصة عامة",
    "Limited invitation": "مناقصة محدودة",
    "Direct invitation": "دعوة مباشرة",
    "Single source": "العطاء الواحد",
    "Direct purchase orders": "أوامر شراء مباشرة",
}
