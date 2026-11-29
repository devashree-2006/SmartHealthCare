export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions = null,
}) {
  return (
    <header className="cs-page-header">
      <div className="cs-page-header__copy">
        {eyebrow && <p className="cs-eyebrow">{eyebrow}</p>}
        <h1 className="cs-page-title">{title}</h1>
        {subtitle && <p className="cs-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="cs-page-header__actions">{actions}</div>}
    </header>
  );
}
