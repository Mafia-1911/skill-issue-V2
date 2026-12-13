import { cn } from "@/lib/utils";

/** Tiny inline trend line. Renders nothing until there are two points. */
export function Sparkline({
  values,
  max,
  label,
  className,
  color = "var(--primary)",
}: {
  values: number[];
  max?: number;
  label: string;
  className?: string;
  color?: string;
}) {
  if (values.length < 2) return null;
  const top = max ?? Math.max(...values, 1);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - (Math.min(v, top) / top) * 27}`);
  return (
    <svg viewBox="0 0 100 31" preserveAspectRatio="none" role="img" aria-label={label} className={cn("h-14 w-full", className)}>
      <polygon points={`0,31 ${pts.join(" ")} 100,31`} fill={color} opacity={0.08} />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
