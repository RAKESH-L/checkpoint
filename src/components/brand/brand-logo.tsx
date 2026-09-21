import Image from "next/image";

/** Original PNG pixels; only fully transparent outer margins were removed. */
export function BrandLogo({
  mark = false,
  decorative = false,
  className = "w-48",
  priority = false,
}: {
  mark?: boolean;
  decorative?: boolean;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={mark ? "/brand/checkpoint-mark.png" : "/brand/checkpoint-logo.png"}
      alt={decorative ? "" : "Checkpoint"}
      width={mark ? 1141 : 1998}
      height={mark ? 1197 : 597}
      unoptimized
      priority={priority}
      className={`h-auto shrink-0 object-contain ${className}`}
    />
  );
}
