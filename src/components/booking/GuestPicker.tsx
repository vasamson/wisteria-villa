export interface Guests { adults: number; children: number; babies: number }

interface Props {
  value: Guests;
  onChange: (g: Guests) => void;
  max: number;
}

export function guestsLabel(g: Guests) {
  const n = g.adults + g.children;
  return `${n} voyageur${n > 1 ? "s" : ""}${g.babies ? `, ${g.babies} bébé${g.babies > 1 ? "s" : ""}` : ""}`;
}

export default function GuestPicker({ value, onChange, max }: Props) {
  const total = value.adults + value.children;
  const row = (key: keyof Guests, label: string, hint: string, min: number, canAdd: boolean) => (
    <div class="gp-row">
      <div>
        <p class="gp-label">{label}</p>
        <p class="gp-hint">{hint}</p>
      </div>
      <div class="gp-step">
        <button type="button" aria-label={`Retirer ${label}`} disabled={value[key] <= min} onClick={() => onChange({ ...value, [key]: value[key] - 1 })}>−</button>
        <span aria-live="polite">{value[key]}</span>
        <button type="button" aria-label={`Ajouter ${label}`} disabled={!canAdd} onClick={() => onChange({ ...value, [key]: value[key] + 1 })}>+</button>
      </div>
    </div>
  );
  return (
    <div class="gp">
      {row("adults", "Adultes", "16 ans et plus", 1, total < max)}
      {row("children", "Enfants", "De 2 à 15 ans", 0, total < max)}
      {row("babies", "Bébés", "Moins de 2 ans · gratuit, lit sur demande", 0, value.babies < 1)}
      <p class="gp-note">Capacité maximale : {max} voyageurs.</p>
    </div>
  );
}
