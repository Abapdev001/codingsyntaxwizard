// AI processing layer. Currently a smart simulation.
// To hook up a real LLM later, replace the body of `processCode` with a
// server function call — the signature and result shape can stay the same.

export const BLUEPRINT_MODULES = ["SAP SD Blueprint & BPD", "SAP MM Blueprint & BPD", "SAP SD-MM Integration Document"] as const;
export const LANGUAGES = ["ABAP", "HTML", "Python", "JavaScript", "TypeScript", "Java", "C++", "SQL", ...BLUEPRINT_MODULES] as const;
export type Language = (typeof LANGUAGES)[number];
export type WizardMode = "fix" | "modernize";
export const isBlueprint = (l: string) => (BLUEPRINT_MODULES as readonly string[]).includes(l);

export interface WizardResult {
  code: string;
  notes: string[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function trimLines(code: string) {
  return code
    .replace(/\t/g, "  ")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function balance(code: string, notes: string[]) {
  const pairs: [string, string][] = [["(", ")"], ["{", "}"], ["[", "]"]];
  let out = code;
  for (const [o, c] of pairs) {
    const diff = out.split(o).length - out.split(c).length;
    if (diff > 0) {
      out += "\n" + c.repeat(diff);
      notes.push(`Closed ${diff} unbalanced '${o}'`);
    }
  }
  return out;
}

function addSemicolons(code: string, notes: string[]) {
  let n = 0;
  const out = code
    .split("\n")
    .map((l) => {
      const t = l.trim();
      if (!t || /[;{}(,:]$/.test(t) || t.startsWith("//") || t.startsWith("#") || /^(if|for|while|else|try|catch|class|function|switch|case|default|public|private|protected)\b.*[^;]$/.test(t) && !t.includes("=")) return l;
      n++;
      return l + ";";
    })
    .join("\n");
  if (n) notes.push(`Added ${n} missing semicolon(s)`);
  return out;
}

function fix(lang: Language, src: string): WizardResult {
  const notes: string[] = [];
  let code = trimLines(src);
  switch (lang) {
    case "Python": {
      const before = code;
      code = code
        .split("\n")
        .map((l) => (/^\s*(def|class|if|elif|else|for|while|try|except|finally|with)\b[^:]*$/.test(l) ? l + ":" : l))
        .join("\n")
        .replace(/print\s+(["'].*["'])/g, "print($1)");
      if (code !== before) notes.push("Added missing colons / print() parentheses");
      break;
    }
    case "JavaScript":
    case "TypeScript":
    case "Java":
    case "C++":
      code = balance(addSemicolons(code, notes), notes);
      break;
    case "SQL": {
      code = code.replace(/\b(select|from|where|and|or|join|left|right|inner|on|group by|order by|insert into|values|update|set|delete|limit|as)\b/gi, (m) => m.toUpperCase());
      if (!code.endsWith(";")) code += ";";
      notes.push("Uppercased keywords and terminated statement");
      break;
    }
    case "ABAP": {
      const before = code;
      code = code
        .split("\n")
        .map((l) => (l.trim() && !/[.,:]$/.test(l.trim()) && !l.trim().startsWith("*") && !l.trim().startsWith('"') ? l + "." : l))
        .join("\n");
      if (code !== before) notes.push("Added missing statement periods");
      break;
    }
  }
  if (!notes.length) notes.push("No syntax errors detected — formatting normalised");
  return { code, notes };
}

function modernize(lang: Language, src: string): WizardResult {
  const notes: string[] = [];
  let code = fix(lang, src).code;
  const rep = (re: RegExp, to: string, note: string) => {
    if (re.test(code)) { code = code.replace(re, to); notes.push(note); }
  };
  switch (lang) {
    case "JavaScript":
    case "TypeScript":
      rep(/\bvar\s+/g, "const ", "Replaced var with const");
      rep(/function\s*\(([^)]*)\)\s*\{/g, "($1) => {", "Converted anonymous functions to arrow functions");
      rep(/\s==\s/g, " === ", "Strict equality");
      rep(/\s!=\s/g, " !== ", "Strict inequality");
      rep(/(["'])\s*\+\s*(\w+)\s*\+\s*\1/g, "${$2}", "Template literal candidates flagged");
      break;
    case "Python":
      rep(/["']%s["']\s*%\s*(\w+)/g, 'f"{$1}"', "Converted % formatting to f-strings");
      rep(/\.format\((\w+)\)/g, "  # TODO: convert to f-string ($1)", "Flagged .format() for f-string");
      rep(/\bxrange\(/g, "range(", "xrange → range");
      break;
    case "Java":
      rep(/\b(?:ArrayList|HashMap|String|Integer)(<[^>]*>)?\s+(\w+)\s*=\s*new/g, "var $2 = new", "Used local type inference (var)");
      break;
    case "C++":
      rep(/\bNULL\b/g, "nullptr", "NULL → nullptr");
      rep(/std::\w+<[^>]+>::iterator\s+/g, "auto ", "Iterator types → auto");
      break;
    case "SQL":
      rep(/SELECT \*/g, "SELECT /* list explicit columns */ *", "Flagged SELECT *");
      break;
    case "ABAP":
      rep(/DATA:?\s+(\w+)\s+TYPE\s+[\w-]+\.\s*\n\s*\1\s*=\s*/gi, "DATA($1) = ", "Inline declarations (ABAP 7.4+)");
      rep(/MOVE\s+(\S+)\s+TO\s+(\S+)\./gi, "$2 = $1.", "MOVE → assignment");
      rep(/CONCATENATE\s+(.+?)\s+INTO\s+(\S+)\./gi, "$2 = |{ $1 }|.", "CONCATENATE → string templates");
      break;
  }
  if (!notes.length) notes.push("Code already uses modern constructs");
  return { code, notes };
}

export async function processCode(mode: WizardMode, language: Language, code: string): Promise<WizardResult> {
  await sleep(1600);
  return mode === "fix" ? fix(language, code) : modernize(language, code);
}

export const FOUNDER_EMAIL = "jamaladeoye075@gmail.com";

export function trialState(trialEnd: string | null, status: string | null, now = Date.now(), email?: string | null) {
  if ([FOUNDER_EMAIL, "jamiu2009@gmail.com"].includes(email?.toLowerCase() ?? "") || status === "lifetime") return { expired: false, hoursLeft: Infinity };
  if (status === "active") return { expired: false, hoursLeft: Infinity };
  if (!trialEnd) return { expired: false, hoursLeft: 336 };
  const ms = new Date(trialEnd).getTime() - now;
  return { expired: ms <= 0, hoursLeft: Math.max(0, Math.ceil(ms / 3_600_000)) };
}

export const PAYSTACK_URL = "https://paystack.shop/pay/o2ddnrbtsx";

export const FOLDERS = ["General", "ABAP Optimizations", "Production Bug Fixes"];

export const ABAP_SAMPLE = `* Paste your source code here. Example (modern ABAP 7.5 with @ host variables):
SELECT carrid, connid, fldate, price
  FROM sflight
  WHERE carrid = @lv_carrid
    AND fldate >= @lv_date_from
  INTO TABLE @DATA(lt_flights).

LOOP AT lt_flights ASSIGNING FIELD-SYMBOL(<ls_flight>).
  DATA(lv_label) = |{ <ls_flight>-carrid }-{ <ls_flight>-connid }|.
  IF <ls_flight>-price > @lv_max_price
    APPEND VALUE #( id = lv_label price = <ls_flight>-price ) TO lt_result
  ENDIF.
ENDLOOP.`;
