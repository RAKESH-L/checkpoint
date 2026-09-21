import { formatPrice, discountLabel } from "@/lib/format";
export function NotePrice({
  price,
  original_price,
  discounted_price,
}: {
  price: number;
  original_price?: number;
  discounted_price?: number;
}) {
  const current = discounted_price ?? price;
  const original = original_price ?? current;
  const discount = discountLabel(original, current);
  return (
    <div
      className="flex flex-wrap items-baseline gap-x-2 gap-y-1"
      aria-label="Note price"
    >
      {discount !== null && (
        <del className="text-sm font-normal text-slate-500">
          <span className="sr-only">Original price </span>
          {formatPrice(original)}
        </del>
      )}
      <span
        data-current-price
        className="text-2xl font-semibold tracking-tight"
      >
        <span className="sr-only">Current price </span>
        {formatPrice(current)}
      </span>
      {discount !== null && (
        <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
          {discount} OFF
        </span>
      )}
    </div>
  );
}
