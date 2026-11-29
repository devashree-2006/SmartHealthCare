import CareSyncLogo from "./CareSyncLogo";
import { ShieldIcon } from "./Icons";

export default function AuthLayout({
  eyebrow = "CARESYNC HEALTHCARE PLATFORM",
  headline = "One unified platform for",
  headlineAccent = "connected care.",
  description = "Seamlessly coordinate patient visits, doctor schedules, ward operations, and hospital resources in one cohesive workspace.",
  highlightTitle = "Role-Based Access Control",
  highlightText = "Dedicated workflows for Patients, Doctors, Staff, and Administrators.",
  title,
  subtitle,
  portalBadge,
  onBack,
  backLabel = "← Choose another portal",
  children,
  footer,
}) {
  return (
    <div className="cs-auth-page">
      <section className="cs-auth-visual">
        <div className="cs-auth-visual__top">
          <CareSyncLogo size="md" variant="light" subtitle="Smart Healthcare" />
        </div>

        <div className="cs-auth-visual__body">
          <p className="cs-auth-visual__eyebrow">{eyebrow}</p>
          <h1>
            {headline} <span>{headlineAccent}</span>
          </h1>
          <p className="cs-auth-visual__desc">{description}</p>

          <div className="cs-auth-highlight">
            <div className="cs-auth-highlight__icon">
              <ShieldIcon size={20} />
            </div>
            <div>
              <strong>{highlightTitle}</strong>
              <p>{highlightText}</p>
            </div>
          </div>
        </div>

        <div className="cs-auth-visual__footer">
          <span>© 2026 CareSync</span>
          <span>Unified Smart Healthcare</span>
        </div>

        <div className="cs-auth-ring cs-auth-ring--one" aria-hidden="true" />
        <div className="cs-auth-ring cs-auth-ring--two" aria-hidden="true" />
      </section>

      <main className="cs-auth-main">
        <div className="cs-auth-card">
          <div className="cs-auth-card__mobile-brand">
            <CareSyncLogo size="md" subtitle="Smart Healthcare" />
          </div>

          {onBack && (
            <button
              type="button"
              className="cs-back-link"
              onClick={onBack}
            >
              {backLabel}
            </button>
          )}

          {portalBadge && (
            <span className="cs-badge cs-badge--primary cs-auth-badge">
              {portalBadge}
            </span>
          )}

          <div className="cs-auth-card__heading">
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>

          {children}

          {footer && <div className="cs-auth-card__footer">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
