// Données structurées schema.org : elles aident Google à afficher une fiche riche
// (photos, adresse, prix, FAQ) et à relier le site à la fiche Google Business Profile.
import type { Room, Settings } from "./types";

export function lodgingSchema(settings: Settings, site: URL, images: string[], rooms: Room[], roomUrls: Record<string, string>) {
  const minPrice = Math.min(...rooms.map((r) => r.base_price));
  return {
    "@context": "https://schema.org",
    "@type": "BedAndBreakfast",
    "@id": new URL("/#lodging", site).href,
    name: settings.name,
    alternateName: "Wisteria Villa, chambres d'hôtes à Écully",
    description:
      "Quatre chambres d'hôtes de 32 m² avec salle d'eau privative, kitchenette et petit-déjeuner maison inclus, à Écully, aux portes de Lyon, près de Centrale Lyon, de l'Institut Lyfe, de l'école d'ostéopathie ISOstéo et du groupe SEB, à quelques minutes de l'autoroute A6.",
    url: site.href,
    telephone: settings.phone,
    email: settings.email,
    image: images,
    logo: new URL("/apple-touch-icon.png", site).href,
    priceRange: `À partir de ${minPrice} € la nuit`,
    currenciesAccepted: "EUR",
    paymentAccepted: "Carte bancaire",
    address: {
      "@type": "PostalAddress",
      streetAddress: settings.address.street,
      postalCode: settings.address.postal_code,
      addressLocality: settings.address.city,
      addressRegion: settings.address.region,
      addressCountry: settings.address.country,
    },
    geo: { "@type": "GeoCoordinates", latitude: settings.geo.lat, longitude: settings.geo.lng },
    hasMap: settings.google_maps_url,
    checkinTime: settings.checkin_from,
    checkoutTime: settings.checkout_until,
    numberOfRooms: rooms.length,
    petsAllowed: false,
    smokingAllowed: false,
    availableLanguage: ["fr"],
    amenityFeature: [
      "Petit-déjeuner inclus", "Wi-Fi gratuit", "Climatisation", "Salle d'eau privative", "Kitchenette", "Ménage inclus", "Linge fourni",
    ].map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
    sameAs: [settings.instagram, settings.facebook].filter(Boolean),
    containsPlace: rooms.map((r) => roomSchema(r, roomUrls[r.id])),
    makesOffer: rooms.map((r) => ({
      "@type": "Offer",
      name: `Nuit en chambre ${r.name}, petit-déjeuner inclus`,
      url: roomUrls[r.id],
      priceSpecification: { "@type": "UnitPriceSpecification", price: r.base_price, priceCurrency: "EUR", unitText: "nuit" },
    })),
  };
}

export function roomSchema(r: Room, url: string, image?: string) {
  return {
    "@type": "HotelRoom",
    name: r.name,
    url,
    description: r.short_description,
    ...(image ? { image } : {}),
    floorSize: { "@type": "QuantitativeValue", value: r.size_m2, unitCode: "MTK" },
    bed: { "@type": "BedDetails", typeOfBed: r.bed, numberOfBeds: 1 },
    occupancy: { "@type": "QuantitativeValue", maxValue: r.max_guests },
    amenityFeature: [
      { "@type": "LocationFeatureSpecification", name: "Salle d'eau privative", value: true },
      { "@type": "LocationFeatureSpecification", name: "Kitchenette", value: true },
      { "@type": "LocationFeatureSpecification", name: "Petit-déjeuner inclus", value: true },
    ],
  };
}

export function faqSchema(faq: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.url })),
  };
}

export function websiteSchema(site: URL, name: string) {
  return { "@context": "https://schema.org", "@type": "WebSite", name, url: site.href, inLanguage: "fr-FR" };
}
