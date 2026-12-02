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
