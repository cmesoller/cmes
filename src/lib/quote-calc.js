/**
 * @typedef {Record<string, number | null>} AgePrices
 * @typedef {{
 *   ages: string[],
 *   club: AgePrices,
 *   modalities: Record<string, AgePrices>,
 *   extensions: Record<string, AgePrices>,
 * }} QuoteData
 * @typedef {{ label: string, amount: number }} QuotePart
 * @typedef {{ parts: QuotePart[], total: number }} QuoteResult
 */

/** Parse "15,50 €" / "—" → number | null
 * @param {unknown} cell
 * @returns {number | null}
 */
export function parseEuro(cell) {
  const raw = String(cell ?? '').trim();
  if (!raw || raw === '—' || raw === '-' || raw === '–') return null;
  const n = Number(raw.replace(/\s/g, '').replace('€', '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** @param {number} n */
export function formatEuro(n) {
  const s = n.toFixed(2).replace('.', ',').replace(/,00$/, '').replace(/(\,\d)0$/, '$1');
  return `${s} €`;
}

/** @param {unknown} text */
function normHeading(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}

/** @param {unknown} heading */
function sectionKind(heading) {
  const h = normHeading(heading);
  if (h === 'club') return 'club';
  if (h.startsWith('modalitat')) return 'modalities';
  if (h.startsWith('ampliac')) return 'extensions';
  return null;
}

/**
 * @param {HTMLTableElement} table
 * @returns {{ ages: string[], items: Record<string, AgePrices> } | null}
 */
function parseTable(table) {
  const rows = [...table.querySelectorAll('tr')];
  if (rows.length < 2) return null;
  const ages = [...rows[0].querySelectorAll('th, td')]
    .slice(1)
    .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (ages.length < 1) return null;

  /** @type {Record<string, AgePrices>} */
  const items = {};
  for (const row of rows.slice(1)) {
    const cells = [...row.querySelectorAll('th, td')];
    if (cells.length < 2) continue;
    const key = (cells[0].textContent || '').replace(/\s+/g, ' ').trim();
    if (!key) continue;
    /** @type {AgePrices} */
    const prices = {};
    ages.forEach((age, i) => {
      prices[age] = parseEuro(cells[i + 1]?.textContent);
    });
    items[key] = prices;
  }
  return { ages, items };
}

/**
 * Read Club / Modalitat / Ampliacions tables under `.prose` (or root).
 * Returns null if the expected shape is missing.
 * @param {ParentNode | null} [root]
 * @returns {QuoteData | null}
 */
export function parseQuoteTables(root) {
  const scope = root || document;
  const headings = [...scope.querySelectorAll('h3')];
  /** @type {{ ages: string[] | null, club: AgePrices | null, modalities: Record<string, AgePrices>, extensions: Record<string, AgePrices> }} */
  const data = { ages: null, club: null, modalities: {}, extensions: {} };
  let found = 0;

  for (const h of headings) {
    const kind = sectionKind(h.textContent);
    if (!kind) continue;
    let el = h.nextElementSibling;
    while (el && el.tagName !== 'TABLE' && el.tagName !== 'H2' && el.tagName !== 'H3') {
      el = el.nextElementSibling;
    }
    if (!(el instanceof HTMLTableElement)) continue;
    const parsed = parseTable(el);
    if (!parsed) continue;

    if (!data.ages) data.ages = parsed.ages;
    else if (parsed.ages.join('|') !== data.ages.join('|')) return null;

    if (kind === 'club') {
      const row = parsed.items.Quota || Object.values(parsed.items)[0];
      if (!row) continue;
      data.club = row;
      found += 1;
    } else if (kind === 'modalities') {
      data.modalities = parsed.items;
      found += 1;
    } else if (kind === 'extensions') {
      data.extensions = parsed.items;
      found += 1;
    }
  }

  if (found < 3 || !data.ages?.length || !data.club) return null;
  if (Object.keys(data.modalities).length < 1) return null;
  return /** @type {QuoteData} */ ({
    ages: data.ages,
    club: data.club,
    modalities: data.modalities,
    extensions: data.extensions,
  });
}

/** Regional licences (AUT-*) are FBME-only and cannot carry the FEDME extension.
 * @param {string} extension
 * @param {string} modality
 */
export function extensionAllowed(extension, modality) {
  const isFedme = normHeading(extension) === 'fedme';
  const isRegional = /^aut\b/i.test(modality.trim());
  return !(isFedme && isRegional);
}

/**
 * @param {QuoteData} data
 * @param {{ age: string, modality: string, extensions?: string[] }} selection
 * @returns {QuoteResult | null}
 */
export function quoteTotal(data, { age, modality, extensions = [] }) {
  const club = data.club[age];
  const mod = data.modalities[modality]?.[age];
  if (club == null || mod == null) return null;
  if (extensions.some((ext) => !extensionAllowed(ext, modality))) return null;
  /** @type {QuotePart[]} */
  const parts = [
    { label: 'Club', amount: club },
    { label: modality, amount: mod },
  ];
  for (const ext of extensions) {
    const amount = data.extensions[ext]?.[age];
    if (amount == null) continue;
    parts.push({ label: ext, amount });
  }
  const total = parts.reduce((s, p) => s + p.amount, 0);
  return { parts, total };
}
