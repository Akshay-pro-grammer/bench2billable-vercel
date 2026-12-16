import React from "react";
import { useNavigate } from "react-router-dom";
import {
  BriefcaseBusiness,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Sparkles,
  UserRound,
  Users,
} from "lucide-react";

import { useApp } from "../context/AppContext";

const EMPLOYEE_MENU = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "My Profile", icon: UserRound },
  { name: "Projects", icon: BriefcaseBusiness },
  { name: "Applications", icon: FileText },
  { name: "AI Assistant", icon: Sparkles },
];

const MANAGER_MENU = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Employees", icon: Users },
  { name: "Projects", icon: BriefcaseBusiness },
  { name: "Allocation", icon: ClipboardCheck },
];

function Sidebar({ activePage, setActivePage }) {
  const { isManager, logout } = useApp();
  const navigate = useNavigate();

  const menu = isManager ? MANAGER_MENU : EMPLOYEE_MENU;
  const heading = isManager ? "MANAGER WORKSPACE" : "EMPLOYEE WORKSPACE";

  const handleLogout = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <aside className="dashboard-sidebar">
      <div className="sidebar-heading">{heading}</div>

      <nav className="sidebar-menu" aria-label="Workspace navigation">
        {menu.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.name;
          return (
            <button
              key={item.name}
              type="button"
              title={item.name}
              className={`sidebar-item ${isActive ? "sidebar-active" : ""}`}
              onClick={() => setActivePage(item.name)}
            >
              <Icon size={19} />
              <span>{item.name}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <button
          type="button"
          title="Logout"
          className="sidebar-item logout-btn"
          onClick={handleLogout}
        >
          <LogOut size={19} />
          <span>Logout</span>
        </button>

        <p>Bench to Billable</p>
      </div>
    </aside>
  );
}

export default Sidebar;
