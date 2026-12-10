import { useId } from "react";

export function BrandLogo() {
  const grad = useId();
  const stroke = `url(#${grad})`;
  return (
    <span
      className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10"
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="size-8" fill="none">
        <defs>
          <linearGradient id={grad} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#EAB308" />
          </linearGradient>
        </defs>
        <circle cx="12.5" cy="13.5" r="6.25" stroke={stroke} strokeWidth="2.6" />
        <line
          x1="8.1"
          y1="17.9"
          x2="4.5"
          y2="21.5"
          stroke={stroke}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M15.6 10.4L18.4 7.6C20.5 5.5 23.9 5.5 26 7.6C28.1 9.7 28.1 13.1 26 15.2L22.6 18.6C20.5 20.7 17.1 20.7 15 18.6"
          stroke={stroke}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
