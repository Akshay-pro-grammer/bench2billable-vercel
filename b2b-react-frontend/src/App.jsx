import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import AuthForm from "./AuthForm";
import ServicesHealth from "./components/ServicesHealth";
import { AppProvider, useApp } from "./context/AppContext";
import ArchitectureFlow from "./pages/ArchitectureFlow";
import EmployeeDashboard from "./pages/EmployeeDash";
import ManagerDashboard from "./pages/ManagerDash";

import "./App.css";

function ProtectedRoute({ requireManager, children }) {
  const { authLoading, isAuthenticated, isManager, homeRoute } = useApp();

  if (authLoading) {
    return (
      <div className="auth-loading-screen" role="status">
        <div className="auth-loading-spinner" />
        <p>Restoring your Bench2Billable session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (requireManager && !isManager) {
    return <Navigate to={homeRoute} replace />;
  }

  if (!requireManager && isManager) {
    return <Navigate to={homeRoute} replace />;
  }

  return children;
}

function PublicAuthRoute() {
  const { authLoading, isAuthenticated, homeRoute } = useApp();

  if (authLoading) {
    return (
      <div className="auth-loading-screen" role="status">
        <div className="auth-loading-spinner" />
        <p>Loading Deloitte Bench2Billable...</p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={homeRoute} replace />;
  }

  return <AuthForm />;
}

function AppRoutes() {
  const { isAuthenticated, homeRoute } = useApp();

  return (
    <Routes>
      <Route path="/" element={<PublicAuthRoute />} />
      <Route
        path="/employee"
        element={
          <ProtectedRoute requireManager={false}>
            <EmployeeDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/manager"
        element={
          <ProtectedRoute requireManager={true}>
            <ManagerDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/check"
        element={
          <div style={{ maxWidth: 1120, margin: "32px auto", padding: "0 20px" }}>
            <ServicesHealth />
          </div>
        }
      />
      <Route path="/flow" element={<ArchitectureFlow />} />
      <Route path="/architecture" element={<ArchitectureFlow />} />
      <Route
        path="*"
        element={<Navigate to={isAuthenticated ? homeRoute : "/"} replace />}
      />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}
