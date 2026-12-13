import type { Settings } from "../lib/types";

export function getFaq(s: Settings) {
  const h = (t: string) => t.replace(":00", "h").replace(":", "h");
  return [
    {
      q: "Le petit-déjeuner est-il compris dans le prix ?",
      a: `Oui. Le petit-déjeuner est inclus dans chaque nuit : thé, café ou chocolat chaud, pain frais, viennoiseries, confitures, jus de fruits local et, selon la saison, gâteaux faits maison. Il est servi de ${s.breakfast_weekdays} en semaine et de ${s.breakfast_weekend} le week-end. Les allergies et régimes particuliers sont pris en compte : contactez-nous lors de votre réservation.`,
    },
    {
      q: "À quelle heure puis-je arriver et partir ?",
      a: `L'arrivée se fait entre ${h(s.checkin_from)} et ${h(s.checkin_to)}, le départ avant ${h(s.checkout_until)}. Vous pouvez déposer vos bagages avant l'heure d'arrivée. En cas d'arrivée tardive, prévenez-nous via la messagerie de votre réservation.`,
    },
    {
      q: "Y a-t-il un parking ?",
      a: "Oui : le stationnement est gratuit dans la rue, à 20 m de la maison. Les motos et vélos peuvent être garés en sécurité sur place.",
    },
    {
      q: "Comment venir à Wisteria Villa sans voiture ?",
      a: "Les transports en commun sont à 200 mètres et permettent de rejoindre le centre de Lyon. L'aéroport Lyon Saint-Exupéry et le parc des expositions Eurexpo sont à environ 25 minutes en voiture, et une agence de location de voitures se trouve à proximité.",
    },
    {
      q: "Peut-on venir en famille avec des enfants ou un bébé ?",
      a: "Bien sûr. Les chambres Nuit Enchantée et Clair de Lune accueillent jusqu'à 4 personnes grâce à leur canapé-lit 140 × 200 (30 € par adulte et 15 € par enfant supplémentaire et par nuit). Les bébés de moins de 2 ans séjournent gratuitement et un lit bébé en bois est disponible sur demande.",
    },
    {
      q: "Les chambres disposent-elles d'une cuisine ?",
      a: "Chaque chambre est un véritable studio de 32 m² avec un coin cuisine : plaques de cuisson, hotte, réfrigérateur, bouilloire et machine à café. De nombreux restaurants se trouvent à proximité et une planche de charcuterie italienne peut être préparée sur réservation.",
    },
    {
      q: "Quelles sont les conditions d'annulation ?",
      a: `L'annulation est gratuite jusqu'à ${s.free_cancellation_days} jours avant la date d'arrivée : vous êtes intégralement remboursé. Au-delà, ${s.late_cancellation_refund_pct} % du montant est remboursé. Le détail figure dans nos conditions générales de vente.`,
    },
    {
      q: "Comment se passe le paiement ?",
      a: "Le paiement se fait en ligne au moment de la réservation, par carte bancaire, via la plateforme sécurisée Stripe. Votre réservation est confirmée automatiquement dès le paiement, et vous recevez aussitôt un e-mail de confirmation.",
    },
    {
      q: "Les animaux sont-ils acceptés ?",
      a: "Nous ne pouvons malheureusement pas accueillir d'animaux. Toutes les chambres sont non-fumeur.",
    },
    {
      q: "Les chambres sont-elles accessibles aux personnes à mobilité réduite ?",
      a: "Les chambres se trouvent à l'étage et sont accessibles par un escalier. Elles ne sont donc pas adaptées aux personnes à mobilité réduite.",
    },
  ];
}
