/** Fixed ambient background: dotted-notebook paper under soft, blurred violet light. */
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 dot-grid [mask-image:radial-gradient(ellipse_80%_70%_at_50%_30%,black_30%,transparent_100%)]" />
      <div className="absolute -top-48 left-[12%] size-[40rem] rounded-full bg-[oklch(0.55_0.24_292/0.22)] blur-[140px]" />
      <div className="absolute top-[30%] -right-40 size-[32rem] rounded-full bg-[oklch(0.6_0.22_325/0.12)] blur-[140px]" />
      <div className="absolute -bottom-56 left-[30%] size-[36rem] rounded-full bg-[oklch(0.45_0.2_280/0.18)] blur-[160px]" />
      {/* faint grain to keep the gradients from banding */}
      <div className="absolute inset-0 opacity-[0.035] mix-blend-overlay [background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22160%22><filter id=%22n%22><feTurbulence type=%22fractalNoise%22 baseFrequency=%220.9%22 numOctaves=%222%22/></filter><rect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/></svg>')]" />
    </div>
  );
}
