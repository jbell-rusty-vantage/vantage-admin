import Image from "next/image";

const portraits = new Set(["josh", "roys", "sil", "dylan", "austin", "brian", "patrick", "house", "nick"]);

export function RepPortrait({ name, fallback }: { name?: string | null; fallback: string }) {
  const label = name?.trim().toLowerCase();
  const key = label === "rusty" ? "house" : label;
  if (!key || !portraits.has(key)) return fallback;

  return (
    <Image
      src={`/vantage/outreach-avatars-v2/${key}.webp`}
      alt=""
      width={40}
      height={40}
      className="size-full rounded-full object-cover"
      unoptimized
    />
  );
}
