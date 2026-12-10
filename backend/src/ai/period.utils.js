
const TIME_ZONE = "Africa/Addis_Ababa";
const UTC_OFFSET_HOURS = 3;

function getEthiopianToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getWeekday(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`).getUTCDay();
}

// First day of a given YYYY-MM month as a string.
function firstOfMonth(year, month) {
  const m = String(month).padStart(2, "0");
  return `${year}-${m}-01`;
}

// Last day of a given YYYY-MM month as a string.
function lastOfMonth(year, month) {
  // Day 0 of the next month === last day of this month.
  const last = new Date(Date.UTC(year, month, 0));
  return last.toISOString().slice(0, 10);
}

// Subtract N calendar months from a YYYY-MM-DD string and return YYYY-MM.
function subtractMonths(dateString, n) {
  const year = Number(dateString.slice(0, 4));
  const month = Number(dateString.slice(5, 7));
  let m = month - n;
  let y = year;
  while (m <= 0) {
    m += 12;
    y -= 1;
  }
  return { year: y, month: m };
}

/**
 * Convert an Ethiopian calendar date into the corresponding
 * UTC date used by the existing report service.
 */
function toUtcDateString(ethiopianDate) {
  return addDays(ethiopianDate, -1);
}

// English month names and their 1-based numbers.
const MONTH_NAMES = {
  january: 1,  jan: 1,
  february: 2, feb: 2,
  march: 3,    mar: 3,
  april: 4,    apr: 4,
  may: 5,
  june: 6,     jun: 6,
  july: 7,     jul: 7,
  august: 8,   aug: 8,
  september: 9, sep: 9, sept: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

// Localized period labels.
const PERIOD_LABELS = {
  en: {
    Today: "Today", Yesterday: "Yesterday", "This week": "This week",
    "Last week": "Last week", "This month": "This month",
    "Last month": "Last month", "This year": "This year",
    "Last year": "Last year",
  },
  am: {
    Today: "ዛሬ", Yesterday: "ትናንት", "This week": "የዚህ ሳምንት",
    "Last week": "ያለፈው ሳምንት", "This month": "የዚህ ወር",
    "Last month": "ያለፈው ወር", "This year": "የዚህ ዓመት",
    "Last year": "ያለፈው ዓመት",
  },
  om: {
    Today: "Har'a", Yesterday: "Kaleessa", "This week": "Torban kana",
    "Last week": "Torban darbe", "This month": "Ji'a kana",
    "Last month": "Ji'a darbe", "This year": "Waggaa kana",
    "Last year": "Waggaa darbe",
  },
};

function labelFor(key, lang) {
  return (PERIOD_LABELS[lang] || PERIOD_LABELS.en)[key] || key;
}

/**
 * Detect common reporting periods from a natural-language message.
 * Understands English, Amharic and Afaan Oromoo keywords.
 */
function detectPeriod(message, now = new Date(), lang = "en") {
  const text = message.toLowerCase().trim();

  const today = getEthiopianToday(now);
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));

  // ----------------------------------------------------------------
  // Specific day keywords (English, Amharic, Afaan Oromoo)
  // ----------------------------------------------------------------

  if (/\btoday\b/.test(text) || /ዛሬ/.test(text) || /har['’]a/i.test(text)) {
    return { startDate: today, endDate: today, label: labelFor("Today", lang) };
  }

  if (
    /\byesterday\b/.test(text) ||
    /ትናንት/.test(text) ||
    /kaleessa/i.test(text)
  ) {
    const yesterday = addDays(today, -1);
    return { startDate: yesterday, endDate: yesterday, label: labelFor("Yesterday", lang) };
  }

  // ----------------------------------------------------------------
  // Week keywords (all languages)
  // ----------------------------------------------------------------

  if (
    /\bthis\s+week\b/.test(text) ||
    /የዚህ ሳምንት/.test(text) ||
    /torban kana/i.test(text)
  ) {
    const weekday = getWeekday(today);
    const daysSinceMonday = (weekday + 6) % 7;
    return {
      startDate: addDays(today, -daysSinceMonday),
      endDate: today,
      label: labelFor("This week", lang),
    };
  }

  if (
    /\blast\s+week\b/.test(text) ||
    /ያለፈው ሳምንት|ባለፈው ሳምንት/.test(text) ||
    /torban darbe/i.test(text)
  ) {
    const weekday = getWeekday(today);
    const daysSinceMonday = (weekday + 6) % 7;
    const end = addDays(today, -daysSinceMonday - 1);
    return {
      startDate: addDays(end, -6),
      endDate: end,
      label: labelFor("Last week", lang),
    };
  }

  // ----------------------------------------------------------------
  // Rolling day windows
  // ----------------------------------------------------------------

  // "last N days" — e.g. "last 7 days", "last 90 days"
  const rollingDaysMatch = text.match(/\blast\s+(\d+)\s+days?\b/);
  if (rollingDaysMatch) {
    const n = Math.min(Number(rollingDaysMatch[1]), 3650);
    if (n >= 1) {
      const label =
        lang === "am"
          ? `ያለፉት ${n} ቀናት`
          : lang === "om"
            ? `Guyyaa ${n} darban`
            : `Last ${n} days`;
      return {
        startDate: addDays(today, -(n - 1)),
        endDate: today,
        label,
      };
    }
  }

  // ----------------------------------------------------------------
  // Month keywords
  // ----------------------------------------------------------------

  // ----------------------------------------------------------------
  // Month keywords (all languages)
  // ----------------------------------------------------------------

  // "this month" or a "monthly" question — first day through today.
  if (
    /\bthis\s+month\b/.test(text) ||
    /\bmonthly\b/.test(text) ||
    /የዚህ ወር/.test(text) ||
    /ji['’]a kanaa?/i.test(text)
  ) {
    return {
      startDate: firstOfMonth(currentYear, currentMonth),
      endDate: today,
      label: labelFor("This month", lang),
    };
  }

  // "last month" — the entire previous calendar month.
  if (
    /\blast\s+month\b/.test(text) ||
    /ያለፈው ወር|ባለፈው ወር/.test(text) ||
    /ji['’]a darbee?/i.test(text)
  ) {
    const { year, month } = subtractMonths(today, 1);
    return {
      startDate: firstOfMonth(year, month),
      endDate: lastOfMonth(year, month),
      label: labelFor("Last month", lang),
    };
  }

  // "last N months" — e.g. "last 3 months", "past 6 months"
  const rollingMonthsMatch = text.match(/\b(?:last|past)\s+(\d+)\s+months?\b/);
  if (rollingMonthsMatch) {
    const n = Math.min(Number(rollingMonthsMatch[1]), 120);
    if (n >= 1) {
      const { year, month } = subtractMonths(today, n - 1);
      const label =
        lang === "am"
          ? `ያለፉት ${n} ወራት`
          : lang === "om"
            ? `Ji['’]o ${n} darban`
            : `Last ${n} months`;
      return {
        startDate: firstOfMonth(year, month),
        endDate: today,
        label,
      };
    }
  }

  // Named month — "in January", "during March", "last December",
  // or "January 2025" with an explicit year.
  // The leading preposition/"last" requirement prevents false matches on
  // ordinary English words such as "may".
  const namedMonthMatch = text.match(
    /\b(?:(?:in|during|of)\s+|last\s+)(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept?|october|oct|november|nov|december|dec)\b(?:\s+(\d{4}))?/
  );
  if (namedMonthMatch) {
    const monthNum = MONTH_NAMES[namedMonthMatch[1]];
    let year = namedMonthMatch[2]
      ? Number(namedMonthMatch[2])
      : currentYear;

    // If the named month is still in the future this year, assume last year.
    if (!namedMonthMatch[2] && monthNum > currentMonth) {
      year -= 1;
    }

    // For the current month, end on today (not on a future day).
    const isCurrentMonth = year === currentYear && monthNum === currentMonth;
    return {
      startDate: firstOfMonth(year, monthNum),
      endDate: isCurrentMonth ? today : lastOfMonth(year, monthNum),
      label: `${namedMonthMatch[1].charAt(0).toUpperCase() + namedMonthMatch[1].slice(1)} ${year}`,
    };
  }

  // ----------------------------------------------------------------
  // Quarter keywords — "Q1", "this quarter", "last quarter"
  // ----------------------------------------------------------------

  // "this quarter"
  if (/\bthis\s+quarter\b/.test(text)) {
    const quarterStart = Math.floor((currentMonth - 1) / 3) * 3 + 1;
    return {
      startDate: firstOfMonth(currentYear, quarterStart),
      endDate: today,
      label: `Q${Math.ceil(currentMonth / 3)} ${currentYear}`,
    };
  }

  // "last quarter"
  if (/\blast\s+quarter\b/.test(text)) {
    const quarterStart = Math.floor((currentMonth - 1) / 3) * 3 + 1;
    const prevQStart = quarterStart - 3;
    let year = currentYear;
    let startMonth = prevQStart;
    if (startMonth <= 0) {
      startMonth += 12;
      year -= 1;
    }
    const endMonth = startMonth + 2;
    return {
      startDate: firstOfMonth(year, startMonth),
      endDate: lastOfMonth(year, endMonth > 12 ? endMonth - 12 : endMonth),
      label: `Q${Math.ceil(startMonth / 3)} ${year}`,
    };
  }

  // "Q1 2024" / "q3" etc.
  const quarterMatch = text.match(/\bq([1-4])(?:\s+(\d{4}))?\b/);
  if (quarterMatch) {
    const q = Number(quarterMatch[1]);
    const year = quarterMatch[2] ? Number(quarterMatch[2]) : currentYear;
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    const isCurrentOrFuture =
      year === currentYear && startMonth <= currentMonth;
    return {
      startDate: firstOfMonth(year, startMonth),
      endDate: isCurrentOrFuture
        ? today
        : lastOfMonth(year, endMonth),
      label: `Q${q} ${year}`,
    };
  }

  // ----------------------------------------------------------------
  // Year keywords (all languages)
  // ----------------------------------------------------------------

  if (
    /\bthis\s+year\b/.test(text) ||
    /የዚህ ዓመት/.test(text) ||
    /waggaa kana/i.test(text)
  ) {
    return {
      startDate: firstOfMonth(currentYear, 1),
      endDate: today,
      label: labelFor("This year", lang),
    };
  }

  if (
    /\blast\s+year\b/.test(text) ||
    /ያለፈው ዓመት|ባለፈው ዓመት/.test(text) ||
    /waggaa darbe/i.test(text)
  ) {
    const y = currentYear - 1;
    return {
      startDate: firstOfMonth(y, 1),
      endDate: lastOfMonth(y, 12),
      label: labelFor("Last year", lang),
    };
  }

  // A 4-digit year with context: "in 2024", "for 2023", "during 2025".
  const yearMatch = text.match(
    /\b(?:in|of|for|during)\s+(20\d{2})\b/
  );
  if (yearMatch) {
    const y = Number(yearMatch[1]);
    if (y <= currentYear) {
      const isCurrentYear = y === currentYear;
      return {
        startDate: firstOfMonth(y, 1),
        endDate: isCurrentYear ? today : lastOfMonth(y, 12),
        label: `${y}`,
      };
    }
  }

  return null;
}

module.exports = {
  TIME_ZONE,
  getEthiopianToday,
  detectPeriod,
};
