// Équipements : libellé + pictogramme (traits fins, 24×24)
export const AMENITIES: Record<string, { label: string; icon: string }> = {
  breakfast: { label: "Petit-déjeuner maison inclus", icon: '<path d="M4 10h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-4Z"/><path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>' },
  private_bathroom: { label: "Salle d'eau privative, douche à l'italienne", icon: '<path d="M4 12h16v2a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-2Z"/><path d="M6 12V5a2 2 0 0 1 4 0"/><path d="M7 20l-1 2M17 20l1 2"/>' },
  kitchenette: { label: "Coin cuisine équipé (plaques, frigo)", icon: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16"/><circle cx="9" cy="6" r=".6"/><circle cx="13" cy="6" r=".6"/><path d="M8 13v4"/>' },
  wifi: { label: "Wi-Fi gratuit", icon: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r=".8"/>' },
  ac: { label: "Climatisation et chauffage", icon: '<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/><path d="m9 4 3 3 3-3M9 20l3-3 3 3"/>' },
  tv: { label: "Télévision écran plat", icon: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>' },
  coffee: { label: "Machine à café", icon: '<path d="M6 8h10v6a5 5 0 0 1-5 5 5 5 0 0 1-5-5V8Z"/><path d="M16 10h1.5a2 2 0 0 1 0 4H16"/><path d="M5 22h12"/>' },
  kettle: { label: "Bouilloire, thés et infusions", icon: '<path d="M7 9h9l1 11H6L7 9Z"/><path d="M9 9V6h5v3"/><path d="M17 12l3-2"/>' },
  hairdryer: { label: "Sèche-cheveux", icon: '<circle cx="9" cy="9" r="5"/><path d="M14 8h7v3h-7"/><path d="M8 14l-1 7h3l1-7"/>' },
  towels: { label: "Linge de lit et serviettes fournis", icon: '<path d="M5 4h14v16H5z"/><path d="M5 9h14M5 15h14"/>' },
  cleaning: { label: "Ménage inclus", icon: '<path d="M12 3v8"/><path d="M8 11h8l1 10H7l1-10Z"/><path d="M10 15v4M14 15v4"/>' },
  crib: { label: "Lit bébé en bois sur demande", icon: '<rect x="3" y="8" width="18" height="10" rx="1"/><path d="M7 8v10M11 8v10M15 8v10M3 21v-3M21 21v-3"/>' },
  twin: { label: "Lit séparable en 2 lits simples", icon: '<rect x="2" y="9" width="9" height="8" rx="1"/><rect x="13" y="9" width="9" height="8" rx="1"/><path d="M2 20v-3M11 20v-3M13 20v-3M22 20v-3"/>' },
  nosmoking: { label: "Non-fumeur", icon: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>' },
};

export function amenityIcon(key: string, size = 22) {
  const a = AMENITIES[key];
  if (!a) return "";
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${a.icon}</svg>`;
}
