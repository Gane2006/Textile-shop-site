import Image from "next/image"

import { cn } from "@/lib/utils"

export function BrandLogo({
  tone = "default",
  size = "md",
  showText = true,
  brandName = "Lakshimi Textiles",
  textClassName,
  className,
  priority = false,
}: {
  tone?: "default" | "sidebar"
  size?: "sm" | "md"
  showText?: boolean
  brandName?: string
  textClassName?: string
  className?: string
  priority?: boolean
}) {
  const pixels = size === "sm" ? 32 : 36

  return (
    <span className={cn("flex items-center gap-2", className)}>
      <span
        className={cn(
          "grid shrink-0 place-items-center overflow-hidden rounded-lg bg-white",
          size === "sm" ? "size-8" : "size-9",
          tone === "sidebar" ? "ring-1 ring-white/25" : "ring-1 ring-border",
        )}
      >
        <Image
          src="/brand/lakshimi-textiles-mark.png"
          alt=""
          width={pixels}
          height={pixels}
          priority={priority}
          className="size-full object-contain"
        />
      </span>
      {showText && (
        <span
          className={cn(
            "font-nav font-semibold tracking-tight whitespace-nowrap",
            size === "sm" ? "text-sm" : "text-base",
            tone === "sidebar" ? "text-[var(--admin-sidebar-fg)]" : "text-foreground",
            textClassName,
          )}
        >
          {brandName}
        </span>
      )}
    </span>
  )
}
