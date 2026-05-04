export interface Reisetermin {
  start: string;
  ende: string;
}

export interface ReiseverlaufTag {
  Tag: number;
  Titel: string;
  Beschreibung: string;
}

export interface Reise {
  Reise_Titel: string;
  Ziellaender: string[];
  Dauer_Tage: number;
  Reisetermine: Reisetermin[];
  Preis_Basis_Euro: number | null;
  Hotel_Name: string;
  Hotel_Sterne: number | null;
  Aktivitaeten_Tags: string[];
  Reiseverlauf_Tage: ReiseverlaufTag[];
  Inklusivleistungen: string[];
  Original_Katalog_Text: string;
  Katalog: string;
}

/** Legacy transport-mode type – kept for backward compatibility in Werkbank/Marketing. */
export type Reiseart = "Busreise" | "Flugreise" | "Bahnreise" | "Kreuzfahrt" | "Unbekannt";

/** Semantic product category used for the main filter and card badge. */
export type Reisekategorie =
  | "Städtereisen"
  | "Rund- & Studienreisen"
  | "Flusskreuzfahrten"
  | "Urlaubsreisen"
  | "Aktivreisen"
  | "Flugreisen"
  | "Winterreisen"
  | "Busreisen"
  | "Sonstiges";
