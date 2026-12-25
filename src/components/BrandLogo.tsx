interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
  subtitle?: string;
}

export function BrandLogo({ inverted = false, compact = false, subtitle }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width={compact ? 30 : 36}
        height={compact ? 30 : 36}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill="#D94E2A"
        />
        <path
          d="M18 8L29 13.5L18 19L7 13.5L18 8Z"
          fill="#FFFFFF"
        />
        <path
          d="M11.5 17.2V22.4C11.5 24 14.4 25.6 18 25.6C21.6 25.6 24.5 24 24.5 22.4V17.2L18 20.5L11.5 17.2Z"
          fill="#FFFFFF"
          fillOpacity="0.9"
        />
        <path
          d="M29 13.5V21"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-bold tracking-tight whitespace-nowrap ${
            compact ? 'text-[17px]' : 'text-xl'
          } ${inverted ? 'text-white' : 'text-ink'}`}
        >
          Higher<span className="text-hs-primary">.</span>Study
        </span>
        {subtitle && (
          <span
            className={`mt-1 text-[10px] font-medium tracking-wider uppercase whitespace-nowrap ${
              inverted ? 'text-white/70' : 'text-ink-muted'
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
