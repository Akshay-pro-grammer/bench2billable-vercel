import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  BriefcaseBusiness,
  Cpu,
  Database,
  Globe,
  RefreshCw,
  Server,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Link } from "react-router-dom";

import { gatewayApi } from "../api/client";
import "../style/ArchitectureFlow.css";

const NODE_W = 230;
const NODE_H = 104;

const NODES = [
  {
    id: "frontend",
    title: "React + Vite UI",
    serviceId: "b2b-react-frontend",
    port: ":3000",
    db: "Browser SPA",
    stateless: true,
    x: 445,
    y: 22,
    icon: Globe,
    desc: "Employee & Manager dashboards. Sends all /api/v1 requests with Bearer JWT to Gateway.",
    endpoints: [
      "/ (Login & Signup with Role)",
      "/employee (Profile, Resume, Jobs)",
      "/manager (Jobs & AI Matching)",
      "/check & /flow (Hidden Diagnostics)",
    ],
    connectsTo: ["API Gateway (:8080) over HTTP REST"],
  },
  {
    id: "gateway",
    title: "API Gateway",
    serviceId: "b2b-api-gateway",
    port: ":8080",
    db: "Stateless",
    stateless: true,
    x: 445,
    y: 175,
    icon: Server,
    desc: "Hardcoded route map, CORS, checks JWT on all routes except /api/v1/auth/*, AI orchestration.",
    endpoints: [
      "GET /health",
      "GET /api/v1/gateway/services-health",
      "POST /api/v1/ai/employee/assist",
      "POST /api/v1/ai/job/rag",
      "* /api/v1/{auth,profiles,jobs,applications}/*",
    ],
    connectsTo: ["Auth (:8081)", "Profile (:8082)", "Job (:8083)", "Document-AI (:8085)"],
  },
  {
    id: "auth",
    title: "Auth Service",
    serviceId: "b2b-auth-service",
    port: ":8081",
    db: "PostgreSQL (users)",
    stateless: false,
    x: 70,
    y: 345,
    icon: ShieldCheck,
    desc: "User registration/login with role selection, bcrypt hashing, HS256 JWT + refresh tokens.",
    endpoints: [
      "POST /api/v1/auth/register",
      "POST /api/v1/auth/login",
      "POST /api/v1/auth/refresh",
      "POST /api/v1/auth/logout",
      "GET /api/v1/auth/me",
    ],
    connectsTo: ["Stores users & refresh_tokens in PostgreSQL"],
  },
  {
    id: "profile",
    title: "Profile Service",
    serviceId: "b2b-profile-service",
    port: ":8082",
    db: "PostgreSQL (profiles)",
    stateless: false,
    x: 445,
    y: 345,
    icon: UserRound,
    desc: "Bench profiles, resume upload orchestration, and Deloitte internal project verification.",
    endpoints: [
      "GET/PATCH /api/v1/profiles/me",
      "POST /api/v1/profiles/me/resume",
      "GET/PATCH /api/v1/profiles/employees/*",
      "GET /internal/profiles/bench",
    ],
    connectsTo: ["PostgreSQL (employee_profiles, internal_projects)", "Document-AI (:8085)", "Vector (:8084)"],
  },
  {
    id: "job",
    title: "Job & App Service",
    serviceId: "b2b-job-application-service",
    port: ":8083",
    db: "PostgreSQL (jobs, apps)",
    stateless: false,
    x: 820,
    y: 345,
    icon: BriefcaseBusiness,
    desc: "Job postings, employee applications, AI match runs, and +0.08 verified project boost.",
    endpoints: [
      "GET/POST /api/v1/jobs",
      "POST /api/v1/jobs/{id}/publish",
      "POST /api/v1/jobs/{id}/applications",
      "POST /api/v1/jobs/{id}/recommendations/run",
    ],
    connectsTo: ["PostgreSQL (jobs, applications, recommendations)", "Document-AI (:8085)", "Profile (:8082)", "Vector (:8084)"],
  },
  {
    id: "vector",
    title: "Vector Service",
    serviceId: "b2b-vector-service",
    port: ":8084",
    db: "PostgreSQL (JSONB)",
    stateless: false,
    x: 245,
    y: 505,
    icon: Cpu,
    desc: "768-dim Gemini embeddings + weighted cosine ranking (0.50 skills, 0.35 projects, 0.15 exp).",
    endpoints: [
      "PUT /internal/vectors/profiles/{id}",
      "PUT /internal/vectors/jobs/{id}",
      "POST /internal/vectors/search/candidates",
    ],
    connectsTo: ["PostgreSQL JSONB vector tables", "Calls Gemini gemini-embedding-001 REST API"],
  },
  {
    id: "docai",
    title: "Document-AI Service",
    serviceId: "b2b-document-ai-service",
    port: ":8085",
    db: "Stateless",
    stateless: true,
    x: 645,
    y: 505,
    icon: Bot,
    desc: "PDF/text extraction, skill normalization, 3-tier AI (Gemini -> Ollama -> fallback parser).",
    endpoints: [
      "POST /internal/documents/resumes/parse",
      "POST /internal/documents/job-descriptions/parse",
      "POST /internal/ai/employee/assist",
      "POST /internal/ai/job/rag",
    ],
    connectsTo: ["Calls Gemini / local Ollama / offline fallback"],
  },
];

const EDGES = [
  { id: "fe-gw", from: "frontend", to: "gateway", label: "/api/v1/* + JWT", fromSide: "bottom", toSide: "top", lx: 568, ly: 151 },
  { id: "gw-auth", from: "gateway", to: "auth", label: "/auth/* (no JWT)", fromSide: "left", toSide: "top", lx: 255, ly: 240 },
  { id: "gw-prof", from: "gateway", to: "profile", label: "/profiles/*", fromSide: "bottom", toSide: "top", lx: 568, ly: 312 },
  { id: "gw-job", from: "gateway", to: "job", label: "/jobs/* /apps/*", fromSide: "right", toSide: "top", lx: 855, ly: 240 },
  { id: "gw-doc", from: "gateway", to: "docai", label: "/ai/* (orchestrated)", fromSide: "right", toSide: "right", lx: 1015, ly: 495, curve: "outerRight" },
  { id: "prof-vec", from: "profile", to: "vector", label: "upsert profile vectors", fromSide: "bottom", toSide: "top", lx: 380, ly: 472 },
  { id: "prof-doc", from: "profile", to: "docai", label: "parse resume", fromSide: "bottom", toSide: "top", lx: 650, ly: 472 },
  { id: "job-prof", from: "job", to: "profile", label: "bench IDs & summary", fromSide: "left", toSide: "right", lx: 745, ly: 390 },
  { id: "job-vec", from: "job", to: "vector", label: "search candidates", fromSide: "bottom", toSide: "right", lx: 560, ly: 575, curve: "underVector" },
  { id: "job-doc", from: "job", to: "docai", label: "parse job desc", fromSide: "bottom", toSide: "top", lx: 870, ly: 472 },
];

const FLOWS = [
  {
    id: "all",
    label: "All Microservices",
    summary: "Complete 7-process Bench2Billable platform: browser talks only to Gateway (:8080), and each stateful service persists to PostgreSQL (bench2billable).",
    nodes: NODES.map((n) => n.id),
    edges: EDGES.map((e) => e.id),
  },
  {
    id: "login",
    label: "1. Login & JWT Flow",
    summary: "Frontend sends credentials + chosen role -> Gateway skips JWT check for /api/v1/auth/* -> Auth Service saves role in PostgreSQL and returns HS256 JWT.",
    nodes: ["frontend", "gateway", "auth"],
    edges: ["fe-gw", "gw-auth"],
  },
  {
    id: "resume",
    label: "2. Resume Upload & Verify",
    summary: "Gateway checks JWT -> Profile Service sends PDF to Document-AI (:8085), verifies internal projects against PostgreSQL, then indexes 3 vectors into Vector Service (:8084).",
    nodes: ["frontend", "gateway", "profile", "docai", "vector"],
    edges: ["fe-gw", "gw-prof", "prof-doc", "prof-vec"],
  },
  {
    id: "matching",
    label: "3. Job & AI Matching",
    summary: "Job Service parses JD via Document-AI (:8085), gets BENCH employee IDs from Profile (:8082), scores candidates via Vector (:8084), and adds +0.08 verified boost.",
    nodes: ["frontend", "gateway", "job", "profile", "vector", "docai"],
    edges: ["fe-gw", "gw-job", "job-doc", "job-prof", "job-vec"],
  },
  {
    id: "assist",
    label: "4. Employee & Manager AI",
    summary: "Gateway verifies JWT/role, fetches grounded profile/job/recommendations from :8082 & :8083, and sends context to Document-AI (:8085) for grounded Q&A.",
    nodes: ["frontend", "gateway", "profile", "job", "docai"],
    edges: ["fe-gw", "gw-prof", "gw-job", "gw-doc"],
  },
];

function anchor(node, side) {
  if (side === "top") return { x: node.x + NODE_W / 2, y: node.y };
  if (side === "bottom") return { x: node.x + NODE_W / 2, y: node.y + NODE_H };
  if (side === "left") return { x: node.x, y: node.y + NODE_H / 2 };
  return { x: node.x + NODE_W, y: node.y + NODE_H / 2 };
}

function buildPath(edge, nodeMap) {
  const src = anchor(nodeMap[edge.from], edge.fromSide);
  const dst = anchor(nodeMap[edge.to], edge.toSide);

  if (edge.curve === "outerRight") {
    return `M ${src.x} ${src.y} C 1090 ${src.y}, 1090 ${dst.y}, ${dst.x} ${dst.y}`;
  }
  if (edge.curve === "underVector") {
    return `M ${src.x} ${src.y} C ${src.x} 615, 530 615, ${dst.x} ${dst.y}`;
  }
  if (edge.fromSide === "bottom" && edge.toSide === "top") {
    const midY = (src.y + dst.y) / 2;
    return `M ${src.x} ${src.y} C ${src.x} ${midY}, ${dst.x} ${midY}, ${dst.x} ${dst.y}`;
  }
  if ((edge.fromSide === "left" || edge.fromSide === "right") && edge.toSide === "top") {
    return `M ${src.x} ${src.y} C ${dst.x} ${src.y}, ${dst.x} ${src.y}, ${dst.x} ${dst.y}`;
  }
  const midX = (src.x + dst.x) / 2;
  return `M ${src.x} ${src.y} C ${midX} ${src.y}, ${midX} ${dst.y}, ${dst.x} ${dst.y}`;
}

export default function ArchitectureFlow() {
  const [activeFlowId, setActiveFlowId] = useState("all");
  const [selectedId, setSelectedId] = useState("gateway");
  const [statusByService, setStatusByService] = useState({});
  const [loading, setLoading] = useState(false);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    try {
      const data = await gatewayApi.servicesHealth();
      const map = {};
      for (const svc of data?.services || []) {
        map[svc.service] = svc.status;
      }
      setStatusByService(map);
    } catch {
      setStatusByService({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const nodeMap = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const activeFlow = FLOWS.find((f) => f.id === activeFlowId) || FLOWS[0];
  const selectedNode = nodeMap[selectedId] || NODES[1];

  return (
    <div className="arch-page">
      <div className="arch-container">
        <div className="arch-header">
          <div>
            <span className="arch-brand-pill">Hidden Architecture View · Bench2Billable</span>
            <h1>Microservices Flowchart</h1>
            <p className="arch-subtitle">
              Click any service box to inspect its endpoints and database, or filter by request flow.
            </p>
          </div>
          <div className="arch-actions">
            <button type="button" className="arch-btn" onClick={loadHealth} disabled={loading}>
              <RefreshCw size={14} />
              {loading ? "Checking..." : "Refresh Live Status"}
            </button>
            <Link to="/check" className="arch-btn">
              Health Table
            </Link>
            <Link to="/" className="arch-btn arch-btn-primary">
              Back to App
            </Link>
          </div>
        </div>

        <div className="arch-flows-bar">
          {FLOWS.map((flow) => (
            <button
              key={flow.id}
              type="button"
              className={`arch-flow-tab ${activeFlowId === flow.id ? "active" : ""}`}
              onClick={() => setActiveFlowId(flow.id)}
            >
              {flow.label}
            </button>
          ))}
        </div>

        <div className="arch-flow-banner">{activeFlow.summary}</div>

        <div className="arch-board">
          <div className="arch-canvas">
            <svg className="arch-svg" viewBox="0 0 1120 620">
              <defs>
                <marker id="arrow-muted" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#4b5563" />
                </marker>
                <marker id="arrow-active" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,1 L7,4 L0,7 Z" fill="#86bc25" />
                </marker>
              </defs>

              {EDGES.map((edge) => {
                const isActive = activeFlow.edges.includes(edge.id);
                const isAll = activeFlowId === "all";
                const cls = isAll ? "" : isActive ? "highlighted" : "dimmed";
                return (
                  <g key={edge.id}>
                    <path
                      d={buildPath(edge, nodeMap)}
                      className={`arch-edge ${cls}`}
                      markerEnd={isActive && !isAll ? "url(#arrow-active)" : "url(#arrow-muted)"}
                    />
                    <text x={edge.lx} y={edge.ly} textAnchor="middle" className={`arch-edge-label ${cls}`}>
                      {edge.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {NODES.map((node) => {
              const Icon = node.icon;
              const isInFlow = activeFlow.nodes.includes(node.id);
              const isAll = activeFlowId === "all";
              const flowCls = isAll ? "" : isInFlow ? "highlighted" : "dimmed";
              const liveStatus = node.id === "frontend" ? "UP" : statusByService[node.serviceId];

              return (
                <button
                  key={node.id}
                  type="button"
                  style={{ left: node.x, top: node.y }}
                  className={`arch-node ${flowCls} ${selectedId === node.id ? "selected" : ""}`}
                  onClick={() => setSelectedId(node.id)}
                >
                  <div className="arch-node-top">
                    <div className="arch-node-title-wrap">
                      <Icon size={15} color="#a3e635" />
                      <span className="arch-node-title">{node.title}</span>
                    </div>
                    <span className="arch-port">{node.port}</span>
                  </div>

                  <p className="arch-node-desc">{node.desc}</p>

                  <div className="arch-node-footer">
                    <span className={`arch-db-badge ${node.stateless ? "stateless" : ""}`}>
                      <Database size={10} />
                      {node.db}
                    </span>
                    <span className="arch-status">
                      <span
                        className={`arch-dot ${
                          liveStatus === "UP" ? "up" : liveStatus === "DOWN" ? "down" : ""
                        }`}
                      />
                      {liveStatus || "—"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="arch-inspector">
          <div className="arch-inspector-head">
            <h2>
              {selectedNode.title} ({selectedNode.port})
            </h2>
            <span className={`arch-db-badge ${selectedNode.stateless ? "stateless" : ""}`}>
              <Database size={12} />
              {selectedNode.db}
            </span>
          </div>
          <div className="arch-inspector-grid">
            <div className="arch-inspector-block">
              <h3>Responsibility</h3>
              <p style={{ margin: 0, fontSize: 13.5, color: "#c9d1d9", lineHeight: 1.5 }}>{selectedNode.desc}</p>
            </div>
            <div className="arch-inspector-block">
              <h3>Key Endpoints / Routes</h3>
              <ul>
                {selectedNode.endpoints.map((ep) => (
                  <li key={ep}>
                    <code>{ep}</code>
                  </li>
                ))}
              </ul>
            </div>
            <div className="arch-inspector-block">
              <h3>Communicates With</h3>
              <ul>
                {selectedNode.connectsTo.map((target) => (
                  <li key={target}>{target}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
