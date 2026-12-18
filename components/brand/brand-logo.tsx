import Image from "next/image";
import { cn } from "@/lib/utils";

const LOGO_SRC = "/vantage/vantagelogo.png";

type BrandLogoProps = {
  className?: string;
  imageClassName?: string;
  showText?: boolean;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  tone?: "default" | "onDark";
};

const sizes = {
  sm: { image: 32, box: "h-8 w-8" },
  md: { image: 40, box: "h-10 w-10" },
  lg: { image: 56, box: "h-14 w-14" },
};

export function BrandLogo({
  className,
  imageClassName,
  showText = true,
  subtitle = "Owner dashboard",
  size = "md",
  tone = "default",
}: BrandLogoProps) {
  const { image, box } = sizes[size];
  const onDark = tone === "onDark";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white shadow-sm ring-1",
          onDark ? "ring-white/20" : "ring-steel-200",
          box,
        )}
      >
        <Image
          src={LOGO_SRC}
          alt="Vantage Home Movers"
          width={image}
          height={image}
          className={cn("object-contain p-1", imageClassName)}
          priority
        />
      </div>
      {showText ? (
        <div className="min-w-0">
          <p
            className={cn(
              "font-heading text-sm font-extrabold tracking-tight",
              onDark ? "text-white" : "text-navy",
            )}
          >
            Vantage Admin
          </p>
          {subtitle ? (
            <p className={cn("truncate text-xs font-medium", onDark ? "text-white/70" : "text-steel")}>
              {subtitle}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function VantageMark({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <svg className={className} width="38" height="36" viewBox="0 0 42 38" aria-hidden="true">
      <path fill={dark ? "#95caff" : "#1858c0"} d="M1 3h11l10 21-7 10Z" />
      <path fill="#ffca45" d="M29 3h12l-6 13c-5 .3-10 2.1-14 5zM33 20 24 36h-6c3-6 8-12 15-16Z" />
    </svg>
  );
}
