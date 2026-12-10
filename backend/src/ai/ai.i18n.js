// Multilingual answer dictionaries and language detection for EthioBiz AI.
// Supported languages: English (en), Amharic (am), Afaan Oromoo (om).
// Language is detected from the question; every report answer is then
// rendered in the same language.

const ETB_SUFFIX = { en: "ETB", am: "ብር", om: "Birr" };

// Convert an amount into a localized currency string.
function formatETB(amount, lang = "en") {
  const value = Number(amount || 0).toLocaleString("en-US");
  return `${value} ${ETB_SUFFIX[lang] || ETB_SUFFIX.en}`;
}

// ---------------------------------------------------------------------
// Language detection
// ---------------------------------------------------------------------

// Common Afaan Oromoo words that identify a Latin-script question.
const OROMO_MARKERS = [
  /\bakkam\b/i,
  /\bakkam(itti| bultan)\b/i,
  /\bnagaan\b/i,
  /\bhar'a\b/i,
  /\bkaleessa\b/i,
  /\bji'a\b/i,
  /\bji'a kanaa?\b/i,
  /\btorban\b/i,
  /\bwaggaa\b/i,
  /\bgurgurtaa\b/i,
  /\gbaasii\b/i,
  /\bkuusaa\b/i,
  /\boomishaa?\b/i,
  /\bbu'aa\b/i,
  /\bgalatoomaa\b/i,
  /\bmee\b/i,
  /\bnagaatti\b/i,
  /\bdaldalaa\b/i,
  /\bbarbaadda\b/i,
  /\bwaliigalaa\b/i,
  /\bdhuftan\b/i,
  /\bliqii\b/i,
];

function detectLanguage(message) {
  const text = String(message || "");

  // Ge'ez script (Amharic and Ethiopic letters).
  if (/[\u1200-\u137F]/.test(text)) {
    return "am";
  }

  if (OROMO_MARKERS.some((marker) => marker.test(text))) {
    return "om";
  }

  return "en";
}

// ---------------------------------------------------------------------
// Answer dictionaries
// ---------------------------------------------------------------------

const STRINGS = {
  en: {
    periodPrefix: "Period",
    allData: "Period: All recorded data",
    range: (label, start, end) =>
      `Period: ${label} (${start} to ${end})`,

    overviewTitle: "Here is your business overview:",
    overviewNote:
      "Note: Sales and expenses reflect the selected period. Inventory and outstanding credit show current figures.",
    totalSales: "Total sales",
    grossProfit: "Gross profit",
    totalExpenses: "Total expenses",
    netProfit: "Net profit/loss",
    totalProducts: "Total products",
    lowStockProducts: "Low-stock products",
    inventoryValue: "Inventory value",
    outstandingCredit: "Outstanding credit",

    inventoryReportTitle: "Your inventory report:",
    productDetails: "Product details:",
    category: "Category",
    quantity: "Quantity",
    costPrice: "Cost price",
    sellingPrice: "Selling price",
    status: "Status",
    inStock: "IN STOCK",
    outOfStock: "OUT OF STOCK",
    lowStock: "LOW STOCK",
    remaining: "remaining",
    outOfStockTitle: "These products are out of stock:",
    outOfStockNone: "Good news! You currently have no out-of-stock products.",
    lowStockTitle: "These products need restocking:",
    lowStockNone: "Your inventory is healthy! You currently have no low-stock products.",
    productProfit: (name, amount, unit) =>
      `Your gross profit on each ${name} is ${amount} per ${unit}, before other business expenses.`,
    noProducts: "No products found.",

    expenseReportTitle: "Your expense report:",
    expenseCategoryTitle: (category) => `Your ${category} expense report:`,
    totalSpentOn: (category) => `Total spent on ${category}`,
    expenseCount: "Number of expenses",
    expensesByCategory: "Expenses by category:",
    noExpenses: "No expenses recorded.",

    performanceTitle: "Your financial performance:",
    salesReportTitle: "Your sales report:",
    salesCount: "Number of sales",

    unknown:
      "I could not identify your question. You can ask about sales, profit, expenses, inventory, or your overall business performance.",

    conversation: {
      greeting:
        "Hello! 👋 Welcome to EthioBiz AI.\n\nHow can I help you manage your business today?",
      thanks: "You're welcome! 😊 I'm happy to help you understand your business.",
      bye: "Goodbye! 👋 Keep growing your business. I'll be here whenever you need help.",
      who: "I'm EthioBiz AI, your business assistant. I help you understand your business performance using your recorded data.",
      capabilities:
        "I can help you with:\n\n📊 Sales reports\n💰 Profit and loss analysis\n🧾 Expense reports\n📦 Inventory and stock analysis\n📈 Overall business performance\n\nAsk me a question about any of these areas!",
      help: "Here are some questions you can ask:\n\n• Show me my sales report\n• How much profit did I make?\n• Show me my expenses\n• How is my inventory?\n• Give me my business overview\n\nYou can also say Hello or ask what I can do.",
    },
  },

  am: {
    periodPrefix: "ጊዜ",
    allData: "ጊዜ፦ ሁሉም የተመዘገበ መረጃ",
    range: (label, start, end) => `ጊዜ፦ ${label} (${start} እስከ ${end})`,

    overviewTitle: "የንግድዎ አጠቃላይ እይታ፦",
    overviewNote:
      "ማስታወሻ፦ ሽያጭና ወጪዎች ለተመረጠው ጊዜ ብቻ ናቸው። ክምችትና ያልተከፈለ ብድር የአሁኑን ሁኔታ ያሳያሉ።",
    totalSales: "ጠቅላላ ሽያጭ",
    grossProfit: "ጠቅላላ ትርፍ",
    totalExpenses: "ጠቅላላ ወጪዎች",
    netProfit: "የተጣራ ትርፍ/ኪሳራ",
    totalProducts: "ጠቅላላ ምርቶች",
    lowStockProducts: "ዝቅተኛ የክምችት ምርቶች",
    inventoryValue: "የክምችት እሴት",
    outstandingCredit: "ያልተከፈለ ብድር",

    inventoryReportTitle: "የክምችትዎ ሪፖርት፦",
    productDetails: "የምርት ዝርዝር፦",
    category: "ምድብ",
    quantity: "ብዛት",
    costPrice: "የግዢ ዋጋ",
    sellingPrice: "የሽያጭ ዋጋ",
    status: "ሁኔታ",
    inStock: "በክምችት ውስጥ",
    outOfStock: "ከክምችት ወጥቷል",
    lowStock: "ዝቅተኛ ክምችት",
    remaining: "የቀረ",
    outOfStockTitle: "እነዚህ ምርቶች ከክምችት ወጥተዋል፦",
    outOfStockNone: "መልካም ዜና! በአሁኑ ጊዜ ከክምችት የወጡ ምርቶች የሉም።",
    lowStockTitle: "እነዚህ ምርቶች መተኪያ ያስፈልጋቸዋል፦",
    lowStockNone: "የክምችትዎ ጤናማ ነው! በአሁኑ ጊዜ ዝቅተኛ የክምችት ምርቶች የሉም።",
    productProfit: (name, amount, unit) =>
      `በእያንዳንዱ ${name} ላይ ያለዎት ትርፍ ${amount} በአንድ ${unit} ነው፣ ከሌሎች የንግድ ወጪዎች በፊት።`,
    noProducts: "ምርቶች አልተገኙም።",

    expenseReportTitle: "የወጪዎች ሪፖርትዎ፦",
    expenseCategoryTitle: (category) => `የ${category} ወጪ ሪፖርትዎ፦`,
    totalSpentOn: (category) => `በ${category} ላይ የተፈጠረ ጠቅላላ ወጪ`,
    expenseCount: "የወጪዎች ብዛት",
    expensesByCategory: "ወጪዎች በምድብ፦",
    noExpenses: "ወጪዎች አልተመዘገቡም።",

    performanceTitle: "የፋይናንሻል አቅምዎ፦",
    salesReportTitle: "የሽያጭ ሪፖርትዎ፦",
    salesCount: "የሽያጭ ብዛት",

    unknown:
      "ጥያቄዎን ማወቅ አልቻልኩም። ስለ ሽያጭ፣ ትርፍ፣ ወጪዎች፣ ክምችት ወይም አጠቃላይ የንግድ አቅምዎ ማጠየቅ ይችላሉ።",

    conversation: {
      greeting:
        "ሰላም! 👋 እንኳን ወደ EthioBiz AI ደህና መጡ።\n\nዛሬ ንግድዎን ለማስተዳደር እንዴት ልረዳዎት?",
      thanks: "ምንም አያስፈልግም! 😊 ንግድዎን እንዲረዱ በደስታ እረዳለሁ።",
      bye: "ደህና ይሁንልዎ! 👋 ንግድዎ ሲያድግ እኖራለሁ፤ ስታስፈልጉ እዚህ እገኛለሁ።",
      who: "እኔ EthioBiz AI ነኝ፣ የንግድዎ ረዳት። በተመዘገበው መረጃ መሰረት የንግድዎን አቅም ለመረዳት እረዳለሁ።",
      capabilities:
        "በእነዚህ ረገድ ልረዳዎት፦\n\n📊 የሽያጭ ሪፖርቶች\n💰 የትርፍና ኪሳራ ትንተና\n🧾 የወጪ ሪፖርቶች\n📦 የክምችት ትንተና\n📈 አጠቃላይ የንግድ አቅም\n\nበአንዱ ስር ጥያቄ ያቅርቡልኝ!",
      help: "መጠየቅ የሚችሏቸው ጥያቄዎች፦\n\n• የሽያጭ ሪፖርቱን አሳየኝ\n• ስንት ትርፍ አገኘሁ?\n• ወጪዎቼን አሳየኝ\n• ክምችቴ እንዴት ነው?\n• የንግዴን አጠቃላይ እይታ አሳየኝ\n\nሰላም መቀላቀል ወይም ምን እንደምችል መጠየቅ ይችላሉ።",
    },
  },

  om: {
    periodPrefix: "Yeroo",
    allData: "Yeroo: Galmeewwan daldalaa hunda",
    range: (label, start, end) => `Yeroo: ${label} (${start} hanga ${end})`,

    overviewTitle: "Ilaalcha daldalaa kee waliigalaa:",
    overviewNote:
      "Yaadachiisa: Gurgurtaa fi baasii yeroo filameef qofa agarsiisu. Kuusaa fi liqii hafan haala ammaa agarsiisu.",
    totalSales: "Gurgurtaa waliigalaa",
    grossProfit: "Bu'aa gurgurtaa",
    totalExpenses: "Baasii waliigalaa",
    netProfit: "Bu'aa/badii qophaa'aa",
    totalProducts: "Oomishaalee waliigalaa",
    lowStockProducts: "Oomishaalee kuusaa xiqqoo",
    inventoryValue: "Gatii kuusaa",
    outstandingCredit: "Liqii hafan",

    inventoryReportTitle: "Gabaasa kuusaa kee:",
    productDetails: "Ibsa oomishaa:",
    category: "Gosoota",
    quantity: "Baay'ina",
    costPrice: "Gatii bituu",
    sellingPrice: "Gatii gurgurtaa",
    status: "Haala",
    inStock: "KUUSAA KEESSA",
    outOfStock: "KUUSAA IRRAA BAHE",
    lowStock: "KUUSAA XIQQOO",
    remaining: "hafe",
    outOfStockTitle: "Oomishaaleen kunoo kuusaa irraa ba'an:",
    outOfStockNone: "Oduu gaarii! Amma oomishaalee kuusaa irraa ba'an hin jiru.",
    lowStockTitle: "Oomishaaleen kunoo kuusaa haaromsu barbaadu:",
    lowStockNone: "Kuusaa kee fayyaa qaba! Amma oomishaalee kuusaa xiqqoo hin jiru.",
    productProfit: (name, amount, unit) =>
      `Bu'aan gurgurtaa ${name} tokko tokko irratti ${amount} ${unit} tokko kootti, osoo baasii daldalaa biroo hin countin ta'een.`,
    noProducts: "Oomishaalee hin argamne.",

    expenseReportTitle: "Gabaasa baasii kee:",
    expenseCategoryTitle: (category) => `Gabaasa baasii ${category} kee:`,
    totalSpentOn: (category) => `Baasii ${category} irratti kufe`,
    expenseCount: "Baay'ina baasii",
    expensesByCategory: "Baasii gosa gosaan:",
    noExpenses: "Baasii hin galmeffamne.",

    performanceTitle: "Hojii faayinaansii kee:",
    salesReportTitle: "Gabaasa gurgurtaa kee:",
    salesCount: "Baay'ina gurgurtaa",

    unknown:
      "Gaafata kee hin adda baafuu dandeenye. Gurgurtaa, bu'aa, baasii, kuusaa ykn hojii daldalaa kee waliigalaa gaafachuu dandeessa.",

    conversation: {
      greeting:
        "Akkam bultan! 👋 Baga EthioBiz AItti nagaan dhuftan.\n\nHar'a daldala kee akkamitti deeggaru barbaadda?",
      thanks: "Galatoomaa! 😊 Daldala kee hubachuuf kan gargaaruuf nan danda'a.",
      bye: "Nagaatti! 👋 Daldala kee guddisuuf jeedha. Barbaaddetti as jira.",
      who: "Ani EthioBiz AI, gargaaraa daldalaa kee ti. Galmeewwan daldalaa kee fayyadamuun hojii daldalaa kee nan hubachiisa.",
      capabilities:
        "Kunootiin nan gargaara:\n\n📊 Gabaasa gurgurtaa\n💰 Qorannoo bu'aa/faallaa\n🧾 Gabaasa baasii\n📦 Qorannoo kuusaa\n📈 Hojii daldalaa waliigalaa\n\nBakka kamittuu gaafadhu!",
      help: "Gaafachuu dandeessan kunooti:\n\n• Gabaasa gurgurtaa koo natti argisi\n• Bu'aan argin dee?\n• Baasii koo natti argisi\n• Kuusni koo akkamitti jira?\n• Ilaalcha daldalaa koo waliigalaa natti argisi\n\nAkkam jedhuu dandeessa, maal hojjedhu gaafachuu dandeessa.",
    },
  },
};

function strings(lang) {
  return STRINGS[lang] || STRINGS.en;
}

module.exports = {
  detectLanguage,
  formatETB,
  strings,
};
