export type LegalBlock =
  | { t: 'p'; text: string }
  | { t: 'ul'; items: string[] }
  | { t: 'sub'; heading: string; blocks: LegalBlock[] };

export type LegalSection = { heading: string; blocks: LegalBlock[]; note?: boolean };

export type LegalDocument = { title: string; updated: string; sections: LegalSection[] };
