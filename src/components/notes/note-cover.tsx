import Image from "next/image";
import { brand } from "@/lib/brand";
import { publicImage } from "@/lib/storage";
import { Icon } from "@/components/ui/icon";
export function NoteCover({
  path,
  title,
  large = false,
}: {
  path: string | null;
  title: string;
  large?: boolean;
}) {
  const src = publicImage(path);
  return (
    <div
      className={`note-cover relative flex items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#eef2ff,#f5f3ff_60%,#e0e7ff)] ${large ? "aspect-[4/3]" : "h-52"}`}
    >
      {src ? (
        <Image
          src={src}
          alt={`Cover of ${title}`}
          fill
          sizes={
            large
              ? "(max-width: 768px) 100vw, 50vw"
              : "(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
          }
          className="object-contain p-4"
        />
      ) : (
        <div
          aria-hidden="true"
          className="paper-cover relative flex h-40 w-32 -rotate-6 flex-col justify-between rounded-r-xl border-l-4 border-indigo-400 bg-indigo-600 p-5 text-white shadow-xl shadow-indigo-900/20"
        >
          <span className="text-[8px] font-semibold uppercase tracking-widest">
            {brand.name}
          </span>
          <span className="text-2xl font-semibold leading-tight">
            One note.
            <br />
            Next step.
          </span>
          <Icon name="book" className="size-5 text-indigo-200" />
        </div>
      )}
    </div>
  );
}
