import React from "react";

function StatCard({
  title,
  value,
  icon: Icon,
  description,
  color = "#86BC25",
}) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span className="stat-title">{title}</span>
        <div
          className="stat-icon"
          style={{
            color,
            backgroundColor: `${color}20`,
          }}
        >
          {Icon && <Icon size={22} />}
        </div>
      </div>

      <h2 className="stat-value">{value}</h2>

      {description && <p className="stat-description">{description}</p>}
    </div>
  );
}

export default StatCard;
