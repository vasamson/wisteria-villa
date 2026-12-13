import type { DayRate, Quote } from "../../supabase/functions/_shared/pricing.ts";

export interface Photo {
  src: string; // "local:dossier/fichier.jpg" ou URL complète (Supabase Storage)
  alt: string;
}

export interface Room {
  id: string;
  name: string;
  sort: number;
  active: boolean;
  color: string;
  accent: string;
  tagline: string;
  short_description: string;
  description: string;
  size_m2: number;
  bed: string;
  /** Configurations proposées au voyageur à la réservation (ex. un grand lit / deux lits séparés). */
  bed_options?: string[];
  base_guests: number;
  max_guests: number;
  base_price: number;
  extra_adult: number;
  extra_child: number;
  min_nights: number;
  amenities: string[];
  photos: Photo[];
}

export interface Settings {
  name: string;
  tagline: string;
  owner: string;
  address: { street: string; postal_code: string; city: string; region: string; country: string };
  geo: { lat: number; lng: number };
  phone: string;
  phone_display: string;
  email: string;
  instagram: string;
  facebook: string;
  google_maps_url: string;
  checkin_from: string;
  checkin_to: string;
  checkout_until: string;
  breakfast_weekdays: string;
  breakfast_weekend: string;
  tourist_tax_per_adult_night: number;
  discounts: { min_nights: number; pct: number }[];
  free_cancellation_days: number;
  late_cancellation_refund_pct: number;
  booking_window_days: number;
  arrival_instructions: string;
  templates: { title: string; body: string }[];
  // Facturation (affiché sur les factures)
  billing_name?: string;       // nom ou raison sociale
  billing_siret?: string;
  billing_vat_note?: string;   // ex. « TVA non applicable, art. 293 B du CGI »
  billing_footer?: string;     // ex. « Facture acquittée. »
}

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "refunded" | "blocked";

export interface Booking {
  id: string;
  ref: string;
  access_token?: string;
  room_id: string;
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  babies: number;
  bed_choice?: string;
  guest_id?: string | null;
  guest_name: string;
  email: string;
  phone: string;
  message: string;
  note: string;
  amount_total: number;
  amount_paid: number;
  amount_refunded: number;
  quote?: Quote | null;
  status: BookingStatus;
  source: string;
  created_at: string;
  expires_at?: string | null;
}

/** Fiche client : créée automatiquement à la première réservation confirmée (rapprochement par e-mail). */
export interface Guest {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;      // adresse postale, utilisée sur les factures
  preferences: string;  // goûts, habitudes, allergies…
  notes: string;        // note libre, privée
  created_at: string;
}

export interface InvoiceLine {
  label: string;
  qty: number;
  unit: number; // prix unitaire TTC
}

/** Facture (ou avoir) : non modifiable une fois émise. */
export interface Invoice {
  id: string;
  number: string;           // attribué à l'émission, chronologique : 2027-0001
  kind: "invoice" | "credit";
  credit_of?: string | null; // facture corrigée par cet avoir
  booking_id?: string | null;
  guest_id?: string | null;
  issued_on: string;        // AAAA-MM-JJ
  client_name: string;
  client_address: string;
  lines: InvoiceLine[];
  total: number;
  notes: string;
  created_at: string;
}

export interface Message {
  id: string;
  booking_id: string;
  sender: "guest" | "host";
  body: string;
  read_at?: string | null;
  created_at: string;
}

export interface Feed {
  id: string;
  room_id: string;
  label: string;
  url: string;
  last_sync?: string | null;
  last_error?: string | null;
}

export interface Availability {
  booked: { room_id: string; check_in: string; check_out: string }[];
  rates: Record<string, Record<string, DayRate>>; // room_id -> date -> rate
}

export type { DayRate, Quote };
