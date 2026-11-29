export default function CareSyncLogo({
  size = "md",
  variant = "default",
  subtitle = "Smart Healthcare",
  showSubtitle = true,
}) {
  return (
    <div className={`cs-logo cs-logo--${size} cs-logo--${variant}`}>
      <div className="cs-logo__mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <defs>
            <linearGradient
              id="cs-brand-gradient"
              x1="4"
              y1="4"
              x2="36"
              y2="36"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#14b8a6" />
            </linearGradient>
          </defs>
          <rect
            x="2"
            y="2"
            width="36"
            height="36"
            rx="10"
            fill="url(#cs-brand-gradient)"
          />
          <path
            d="M20 10.5v19M10.5 20h19"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="29.5" cy="10.5" r="2.5" fill="#99f6e4" />
        </svg>
      </div>

      <div className="cs-logo__text">
        <span className="cs-logo__name">CareSync</span>
        {showSubtitle && subtitle && (
          <span className="cs-logo__subtitle">{subtitle}</span>
        )}
      </div>
    </div>
  );
}
