export default function StatCard({
  title,
  value,
  caption,
  icon,
  tone = "teal",
}) {
  return (
    <article className="cs-stat-card">
      <div className="cs-stat-card__top">
        <span className="cs-stat-card__label">{title}</span>
        {icon && (
          <div className={`cs-stat-icon cs-stat-icon--${tone}`} aria-hidden="true">
            {icon}
          </div>
        )}
      </div>

      <div className="cs-stat-card__value">{value}</div>

      {caption && <p className="cs-stat-card__caption">{caption}</p>}
    </article>
  );
}
