"use client";

import React, { useCallback, useId, useRef, useState } from "react";

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/**
 * Magic UI — DotPattern
 * Subtle SVG dot matrix backdrop with optional radial fade mask.
 */
interface DotPatternProps extends React.SVGProps<SVGSVGElement> {
  width?: number;
  height?: number;
  cx?: number;
  cy?: number;
  cr?: number;
  className?: string;
}

export function DotPattern({
  width = 20,
  height = 20,
  cx = 1,
  cy = 1,
  cr = 1,
  className,
  ...props
}: DotPatternProps) {
  const id = useId();

  return (
    <svg
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full fill-neutral-400/25",
        className,
      )}
      {...props}
    >
      <defs>
        <pattern
          id={id}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
          patternContentUnits="userSpaceOnUse"
        >
          <circle cx={cx} cy={cy} r={cr} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * Magic UI — GridPattern
 * Crisp architectural hairline grid backdrop.
 */
interface GridPatternProps extends React.SVGProps<SVGSVGElement> {
  width?: number;
  height?: number;
  className?: string;
}

export function GridPattern({
  width = 48,
  height = 48,
  className,
  ...props
}: GridPatternProps) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 h-full w-full stroke-white/[0.04]",
        className,
      )}
      {...props}
    >
      <defs>
        <pattern
          id={id}
          width={width}
          height={height}
          patternUnits="userSpaceOnUse"
        >
          <path d={`M ${width} 0 L 0 0 0 ${height}`} fill="none" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * Magic UI — BorderBeam
 * Continuous animated light beam traveling around the perimeter of a container.
 */
interface BorderBeamProps {
  className?: string;
  size?: number;
  duration?: number;
  borderWidth?: number;
  colorFrom?: string;
  colorTo?: string;
  delay?: number;
}

export function BorderBeam({
  className,
  size = 180,
  duration = 10,
  borderWidth = 1.5,
  colorFrom = "#ffaa40",
  colorTo = "#9c40ff",
  delay = 0,
}: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--size": `${size}px`,
          "--duration": `${duration}s`,
          "--border-width": `${borderWidth}px`,
          "--color-from": colorFrom,
          "--color-to": colorTo,
          "--delay": `-${delay}s`,
        } as React.CSSProperties
      }
      className={cn("magic-border-beam", className)}
    />
  );
}

/**
 * Magic UI — ShineBorder
 * Animated multi-color gradient ring along a card's perimeter.
 */
interface ShineBorderProps {
  borderRadius?: number;
  borderWidth?: number;
  duration?: number;
  shineColor?: string[];
  className?: string;
}

export function ShineBorder({
  borderWidth = 1,
  duration = 12,
  shineColor = ["#A07CFE", "#FE8FB5", "#FFBE7B"],
  className,
}: ShineBorderProps) {
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--shine-border-width": `${borderWidth}px`,
          "--shine-duration": `${duration}s`,
          backgroundImage: `radial-gradient(transparent, transparent, ${shineColor.join(", ")}, transparent, transparent)`,
          backgroundSize: "300% 300%",
        } as React.CSSProperties
      }
      className={cn("magic-shine-border", className)}
    />
  );
}

/**
 * Magic UI — MagicCard
 * Card with interactive mouse-tracking spotlight border & surface glow.
 */
interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  gradientSize?: number;
  gradientColor?: string;
  gradientFrom?: string;
  gradientTo?: string;
  active?: boolean;
}

export function MagicCard({
  children,
  className,
  gradientSize = 240,
  gradientColor = "rgba(156, 64, 255, 0.14)",
  gradientFrom = "#fe8fb5",
  gradientTo = "#9c40ff",
  active = false,
  ...props
}: MagicCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setCoords({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  const handleMouseLeave = useCallback(() => {
    setCoords(null);
  }, []);

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "group/magic relative overflow-hidden rounded-2xl border bg-zinc-950/80 backdrop-blur-xl transition-all duration-300",
        active
          ? "border-white/25 shadow-[0_0_0_1px_rgba(254,143,181,0.22),0_20px_50px_-12px_rgba(156,64,255,0.28)]"
          : "border-white/[0.09] hover:border-white/[0.18]",
        className,
      )}
      {...props}
    >
      {/* Interactive Border Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: coords ? 1 : 0,
          background: coords
            ? `radial-gradient(${gradientSize}px circle at ${coords.x}px ${coords.y}px, ${gradientFrom}40, ${gradientTo}25 45%, transparent 75%)`
            : "none",
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          padding: "1px",
        }}
      />
      {/* Interactive Surface Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: coords ? 1 : 0,
          background: coords
            ? `radial-gradient(${gradientSize}px circle at ${coords.x}px ${coords.y}px, ${gradientColor}, transparent 75%)`
            : "none",
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

/**
 * Magic UI — ShimmerButton
 * Primary CTA button with a traveling specular light beam around the border.
 */
interface ShimmerButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  background?: string;
  children: React.ReactNode;
}

export function ShimmerButton({
  shimmerColor = "#fe8fb5",
  background = "rgba(12, 12, 16, 0.96)",
  className,
  children,
  ...props
}: ShimmerButtonProps) {
  return (
    <button
      style={
        {
          "--shimmer-color": shimmerColor,
          "--shimmer-bg": background,
        } as React.CSSProperties
      }
      className={cn(
        "magic-shimmer-btn group relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-xl border border-white/15 px-5 py-3 text-sm font-medium text-white transition-all duration-300 hover:border-white/30 hover:shadow-[0_0_28px_rgba(254,143,181,0.22)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45",
        className,
      )}
      {...props}
    >
      {/* Rotating shimmer beam */}
      <span aria-hidden="true" className="magic-shimmer-spark" />
      {/* Inner backdrop */}
      <span aria-hidden="true" className="magic-shimmer-backdrop" />
      {/* Top specular highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 z-10 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}

/**
 * Magic UI — AnimatedGradientText
 * Iridescent flowing gradient text span.
 */
interface AnimatedGradientTextProps {
  children: React.ReactNode;
  className?: string;
}

export function AnimatedGradientText({
  children,
  className,
}: AnimatedGradientTextProps) {
  return (
    <span
      className={cn(
        "magic-animated-gradient bg-gradient-to-r from-[#ffaa40] via-[#fe8fb5] to-[#9c40ff] bg-[length:250%_100%] bg-clip-text text-transparent",
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Magic UI — AnimatedShinyText
 * Pill badge with subtle traveling sheen over crisp typography.
 */
interface AnimatedShinyTextProps {
  children: React.ReactNode;
  className?: string;
}

export function AnimatedShinyText({
  children,
  className,
}: AnimatedShinyTextProps) {
  return (
    <span
      className={cn(
        "magic-shiny-text inline-flex items-center gap-2 text-neutral-300/90",
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Magic UI — BlurFade
 * Smooth blur-to-clear vertical reveal wrapper.
 */
interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function BlurFade({ children, className, delay = 0 }: BlurFadeProps) {
  return (
    <div
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
      className={cn("magic-blur-fade", className)}
    >
      {children}
    </div>
  );
}
