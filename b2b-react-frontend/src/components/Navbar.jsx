import React, { useEffect, useRef, useState } from "react";
import { Bell, CircleUserRound } from "lucide-react";

import { useApp } from "../context/AppContext";

function Navbar() {
  const { user, role } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!showNotifications) return undefined;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") setShowNotifications(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [showNotifications]);

  return (
    <header className="dashboard-navbar">
      <div className="navbar-brand">
        <h1>
          Deloitte<span>.</span>
        </h1>

        <div className="navbar-divider" />

        <span className="navbar-title">Bench to Billable</span>
      </div>

      <div className="navbar-right">
        <div className="notification-wrapper" ref={wrapperRef}>
          <button
            type="button"
            className="notification-btn"
            aria-label="Notifications"
            aria-expanded={showNotifications}
            onClick={() => setShowNotifications((prev) => !prev)}
          >
            <Bell size={20} />
          </button>

          {showNotifications && (
            <div className="notification-panel">
              <h4>Workspace Status</h4>
              <p>
                Signed in as{" "}
                <strong>{user?.fullName || user?.email || "User"}</strong> (
                {user?.employeeId || "—"}).
              </p>
            </div>
          )}
        </div>

        <div className="navbar-profile">
          <CircleUserRound size={30} />
          <div>
            <strong>{user?.fullName || user?.email || role}</strong>
            <small>
              {user?.employeeId ? `${user.employeeId} · ` : ""}
              {role || "USER"}
            </small>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
