import { useState } from "react";
import { api } from "./api";
import { Mail, Lock, TriangleAlert, ArrowLeft } from "lucide-react";
import Crest from "./Crest";

function Login({ onLogin, onBack }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!email || !password) return setError("Please fill in both fields.");
    setLoading(true);
    setError("");
    try {
      const data = await api("/login", { json: { email, password } });
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <Crest size={58} />
          <h1>Faculty portal</h1>
          <p>Sign in to manage college content</p>
        </div>

        <div className="form-group">
          <label className="form-label">Email address</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Mail size={16} strokeWidth={1.6} /></span>
            <input
              type="email"
              className="form-input"
              placeholder="your@college.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Password</label>
          <div className="form-input-wrapper">
            <span className="form-input-icon"><Lock size={16} strokeWidth={1.6} /></span>
            <input
              type="password"
              className="form-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            />
          </div>
        </div>

        {error && (
          <div className="error-box">
            <TriangleAlert size={16} strokeWidth={1.6} />
            <span>{error}</span>
          </div>
        )}

        <button className="btn-login" onClick={handleLogin} disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </button>

        {onBack && (
          <button className="btn-back" onClick={onBack}>
            <ArrowLeft size={14} strokeWidth={1.6} /> Back to student chat
          </button>
        )}
      </div>
    </div>
  );
}

export default Login;