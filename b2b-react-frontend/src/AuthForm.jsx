import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

import { getHomeRouteForRole } from "./api/client";
import { useApp } from "./context/AppContext";
import "./App.css";

const DEMO_ACCOUNTS = [
  {
    label: "Rahul Sharma",
    roleTag: "Employee",
    role: "EMPLOYEE",
    email: "demo.employee@deloitte.com",
  },
  {
    label: "Ananya Nair",
    roleTag: "Employee",
    role: "EMPLOYEE",
    email: "ananya.nair@deloitte.com",
  },
  {
    label: "Manager Lead",
    roleTag: "PM",
    role: "PROJECT_MANAGER",
    email: "manager.lead@deloitte.com",
  },
];

function AuthForm() {
  const { login, register } = useApp();
  const navigate = useNavigate();

  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [role, setRole] = useState("EMPLOYEE");

  const [statusMsg, setStatusMsg] = useState({ text: "", type: "" });
  const [loading, setLoading] = useState(false);

  const changeMode = (loginMode) => {
    setIsLogin(loginMode);
    setStatusMsg({ text: "", type: "" });
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  };

  const handleDemoLogin = async (demoEmail, demoRole) => {
    setStatusMsg({ text: "", type: "" });
    setLoading(true);
    try {
      const user = await login(demoEmail, "Deloitte@123", demoRole);
      navigate(getHomeRouteForRole(user.role), { replace: true });
    } catch (err) {
      setStatusMsg({ text: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatusMsg({ text: "", type: "" });

    if (password.length < 8) {
      setStatusMsg({
        text: "Password must contain at least 8 characters.",
        type: "error",
      });
      return;
    }

    if (!isLogin && password !== confirmPassword) {
      setStatusMsg({ text: "Passwords do not match.", type: "error" });
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const user = await login(email, password, role);
        navigate(getHomeRouteForRole(user.role), { replace: true });
      } else {
        const user = await register({
          username: username.trim() || undefined,
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          employeeId: employeeId.trim() || undefined,
          role,
        });
        navigate(getHomeRouteForRole(user.role), { replace: true });
      }
    } catch (err) {
      setStatusMsg({ text: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container">
      {/* Left Branding Section */}
      <div className="brand-section">
        <h1 className="logo">
          Deloitte<span>.</span>
        </h1>

        <div className="green-line" />

        <h1 className="project-title">Bench to Billable</h1>

        <h3 className="tagline">
          Empowering Talent.
          <br />
          Maximizing Utilization.
        </h3>

        <p className="description">
          AI-powered internal talent matching connecting bench professionals with
          billable client engagements through Document-AI parsing and vector
          similarity search.
        </p>

        {/* <div className="features">
          <p>AI Resume Parsing &amp; Internal Project Verification</p>
          <p>Weighted 50 / 35 / 15 Vector Candidate Matching</p>
          <p>Grounded Employee Career &amp; Manager RAG Assistants</p>
          <p>Live 6-Service Gateway Health &amp; Allocation Tracking</p>
        </div> */}

        {/* <p className="brand-footer">
          Internal Talent Management Portal · API Gateway (:8080)
        </p> */}
      </div>

      {/* Right Login and Signup Card */}
      <div className="form-container">
        <div className="form-toggle">
          <button
            type="button"
            className={isLogin ? "active" : ""}
            onClick={() => changeMode(true)}
            disabled={loading}
          >
            Login
          </button>
          <button
            type="button"
            className={!isLogin ? "active" : ""}
            onClick={() => changeMode(false)}
            disabled={loading}
          >
            Signup
          </button>
        </div>

        {isLogin && (
          <div className="demo-login-box">
            <span className="demo-login-label">1-Click Demo Sign In</span>
            <div className="demo-login-grid">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  className="demo-btn"
                  disabled={loading}
                  onClick={() => handleDemoLogin(acct.email, acct.role)}
                >
                  <span>{acct.label}</span>
                  <small>{acct.roleTag}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <form className="form" onSubmit={handleSubmit}>
          <h2>{isLogin ? "Welcome Back!" : "Create Account"}</h2>

          {/* <p className="subtitle">
            {isLogin
              ? "Sign in with your Deloitte credentials and select your role."
              : "Register as an Employee or Manager to get started."}
          </p> */}

          <label>Are you an Employee or a Manager?</label>
          <div className="form-toggle" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={role === "EMPLOYEE" ? "active" : ""}
              onClick={() => setRole("EMPLOYEE")}
              disabled={loading}
            >
              Employee
            </button>
            <button
              type="button"
              className={role === "PROJECT_MANAGER" ? "active" : ""}
              onClick={() => setRole("PROJECT_MANAGER")}
              disabled={loading}
            >
              Manager
            </button>
          </div>

          {!isLogin && (
            <>
              <label htmlFor="auth-fullname">Full Name</label>
              <input
                id="auth-fullname"
                type="text"
                placeholder="e.g., Priya Menon"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />

              {/* <div className="form-field-row">
                <div className="form-field-group">
                  <label htmlFor="auth-username">Username (optional)</label>
                  <input
                    id="auth-username"
                    type="text"
                    placeholder="priya.menon"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
                <div className="form-field-group">
                  <label htmlFor="auth-empid">Employee ID (optional)</label>
                  <input
                    id="auth-empid"
                    type="text"
                    placeholder="EMP201"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                  />
                </div>
              </div> */}
            </>
          )}

          <label htmlFor="auth-email">Corporate Email</label>
          <input
            id="auth-email"
            type="email"
            placeholder="demo.employee@deloitte.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <label htmlFor="auth-password">Password</label>
          <div className="password-wrapper">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              placeholder={
                isLogin ? "Enter your password" : "Minimum 8 characters"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          {!isLogin && (
            <>
              <label htmlFor="auth-confirm">Confirm Password</label>
              <input
                id="auth-confirm"
                type={showPassword ? "text" : "password"}
                placeholder="Confirm your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </>
          )}

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? (
              <span className="spinner" aria-label="Signing in" />
            ) : isLogin ? (
              "Sign In →"
            ) : (
              "Create Account →"
            )}
          </button>

          {statusMsg.text && (
            <p className={`message ${statusMsg.type}`} role="status">
              {statusMsg.text}
            </p>
          )}

          <p className="switch-text">
            {isLogin ? "Not a member? " : "Already have an account? "}
            <button
              type="button"
              className="text-link"
              onClick={() => changeMode(!isLogin)}
              disabled={loading}
            >
              {isLogin ? "Signup Now" : "Login Now"}
            </button>
          </p>
        </form>

        {/* <div className="form-footer">
          Authorized Personnel Only · Demo password: Deloitte@123
        </div> */}
      </div>
    </div>
  );
}

export default AuthForm;
