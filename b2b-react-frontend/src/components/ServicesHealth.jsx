import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

import { useApp } from "../context/AppContext";
import "../style/Dash.css";

function formatUptime(seconds) {
  if (seconds == null || Number.isNaN(Number(seconds))) return "—";
  const total = Math.floor(Number(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const rem = total % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${Number(seconds).toFixed(1)}s`;
}

export default function ServicesHealth() {
  const { servicesHealth, refreshHealth } = useApp();
  const [autoRefresh, setAutoRefresh] = useState(false);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => {
      refreshHealth();
    }, 10000);
    return () => clearInterval(id);
  }, [autoRefresh, refreshHealth]);

  const services = servicesHealth.services || [];
  const upCount = services.filter(
    (s) => String(s.status || "").toUpperCase() === "UP"
  ).length;

  return (
    <div className="dashboard-panel">
      <div className="panel-heading">
        <div>
          <h2>Microservices Live Health &amp; Uptime</h2>
          <p className="panel-subtitle">
            {services.length > 0
              ? `${upCount} / ${services.length} services UP · Gateway timestamp: ${
                  servicesHealth.gatewayTime || "—"
                }`
              : "Polls all 6 platform services (:8080–:8085) through API Gateway."}
          </p>
        </div>

        <div className="row-actions">
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            Auto-refresh (10s)
          </label>
          <button
            type="button"
            className="dashboard-action btn-sm"
            disabled={servicesHealth.loading}
            onClick={refreshHealth}
          >
            <RefreshCw size={14} />
            {servicesHealth.loading ? "Refreshing..." : "Refresh Status"}
          </button>
          <Link to="/flow" className="dashboard-secondary btn-sm" style={{ textDecoration: "none" }}>
            View Flowchart
          </Link>
        </div>
      </div>

      {servicesHealth.error && (
        <div className="inline-banner error" role="alert">
          <span>{servicesHealth.error}</span>
        </div>
      )}

      <div className="table-wrapper">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Service</th>
              <th>Service ID</th>
              <th>Port</th>
              <th>Status</th>
              <th>Uptime</th>
              <th>Started At (UTC)</th>
              <th>Latency</th>
              <th>Endpoint</th>
            </tr>
          </thead>
          <tbody>
            {services.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted-text">
                  {servicesHealth.loading
                    ? "Polling services via /api/v1/gateway/services-health..."
                    : "No health data returned yet."}
                </td>
              </tr>
            ) : (
              services.map((svc) => {
                const isUp = String(svc.status || "").toUpperCase() === "UP";
                return (
                  <tr key={`${svc.service}-${svc.port}`}>
                    <td>
                      <strong>{svc.name}</strong>
                    </td>
                    <td>
                      <code>{svc.service}</code>
                    </td>
                    <td>
                      <code>:{svc.port}</code>
                    </td>
                    <td>
                      <span
                        className={`badge-pill ${
                          isUp ? "badge-green" : "badge-red"
                        }`}
                      >
                        {svc.status || "DOWN"}
                      </span>
                    </td>
                    <td title={`${svc.uptimeSeconds ?? 0}s`}>
                      {formatUptime(svc.uptimeSeconds)}
                    </td>
                    <td>
                      <small>{svc.startedAt || svc.error || "—"}</small>
                    </td>
                    <td>
                      {svc.latencyMs != null ? `${svc.latencyMs} ms` : "—"}
                    </td>
                    <td>
                      <small>
                        <code>{svc.url}</code>
                      </small>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
