import type { Quote } from "../../lib/types";
import { euro } from "../../../supabase/functions/_shared/pricing.ts";

export default function QuoteLines({ q }: { q: Quote }) {
  if (!q.nights) return null;
  const prices = [...new Set(q.perNight.map((n) => n.price))];
  const nightsLabel = prices.length === 1 ? `${euro(prices[0])} × ${q.nights} nuit${q.nights > 1 ? "s" : ""}` : `${q.nights} nuits (tarifs variables)`;
  return (
    <dl class="ql">
      <div><dt>{nightsLabel}</dt><dd>{euro(q.accommodation)}</dd></div>
      {q.extras > 0 && (
        <div>
          <dt>
            Voyageurs supp. ({[q.extraAdults && `${q.extraAdults} adulte${q.extraAdults > 1 ? "s" : ""}`, q.extraChildren && `${q.extraChildren} enfant${q.extraChildren > 1 ? "s" : ""}`].filter(Boolean).join(", ")})
          </dt>
          <dd>{euro(q.extras)}</dd>
        </div>
      )}
      {q.discount > 0 && <div class="ql-discount"><dt>Réduction long séjour (−{q.discountPct} %)</dt><dd>−{euro(q.discount)}</dd></div>}
      <div class="ql-incl"><dt>Petit-déjeuner &amp; ménage</dt><dd>Inclus</dd></div>
      {q.touristTax > 0 && <div><dt>Taxe de séjour</dt><dd>{euro(q.touristTax)}</dd></div>}
      <div class="ql-total"><dt>Total</dt><dd>{euro(q.total)}</dd></div>
    </dl>
  );
}
