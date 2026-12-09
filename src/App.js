import { useState, useEffect } from "react";
import { Sun, Moon, Monitor, MessageSquare, LayoutDashboard, LogOut, KeyRound } from "lucide-react";
import Crest from "./Crest";
import Login from "./Login";
import AdminPanel from "./AdminPanel";
import ChatBot from "./ChatBot";
import "./App.css";

function useTheme() {
  const getSystemTheme = () =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem("theme") || "auto";
  });

  useEffect(() => {
    const applyTheme = (t) => {
      const resolved = t === "auto" ? getSystemTheme() : t;
      document.documentElement.setAttribute("data-theme", resolved);
    };
    applyTheme(theme);
    localStorage.setItem("theme", theme);
    if (theme === "auto") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => applyTheme("auto");
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [theme]);

  return [theme, setTheme];
}

const THEMES = [
  { value: "light", label: "Light theme", Icon: Sun },
  { value: "auto", label: "Match device theme", Icon: Monitor },
  { value: "dark", label: "Dark theme", Icon: Moon },
];

function ThemeSwitch({ theme, setTheme }) {
  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {THEMES.map(({ value, label, Icon }) => (
        <button key={value} aria-label={label} title={label} aria-pressed={theme === value} onClick={() => setTheme(value)}>
          <Icon size={15} strokeWidth={1.6} />
        </button>
      ))}
    </div>
  );
}

function App() {
  const [theme, setTheme] = useTheme();
  const [adminUser, setAdminUser] = useState(null);
  const [adminToken, setAdminToken] = useState(null);
  const [page, setPage] = useState("chat");
  const [showAdminLogin, setShowAdminLogin] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem("token");
    const savedUser = localStorage.getItem("user");
    if (savedToken && savedUser) {
      setAdminToken(savedToken);
      setAdminUser(JSON.parse(savedUser));
    }
  }, []);

  useEffect(() => {
    const expired = () => {
      handleAdminLogout();
      setShowAdminLogin(true);
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);

  function handleAdminLogin(userData) {
    setAdminUser(userData);
    setAdminToken(localStorage.getItem("token"));
    setShowAdminLogin(false);
    setPage("admin");
  }

  function handleAdminLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setAdminUser(null);
    setAdminToken(null);
    setPage("chat");
  }

  if (showAdminLogin) {
    return <Login onLogin={handleAdminLogin} onBack={() => setShowAdminLogin(false)} />;
  }

  return (
    <div>
      <nav className="navbar">
        {/* Left — Brand */}
        <div className="navbar-brand">
          <Crest size={30} /> <span>College Assistant</span>
        </div>

        {adminUser && (
          <div className="navbar-tabs">
            <button className={"nav-tab" + (page === "chat" ? " active" : "")} onClick={() => setPage("chat")}><MessageSquare size={15} strokeWidth={1.6} /> Chat</button>
            <button className={"nav-tab" + (page === "admin" ? " active" : "")} onClick={() => setPage("admin")}><LayoutDashboard size={15} strokeWidth={1.6} /> Admin</button>
          </div>
        )}

        {/* Right — Theme + Auth */}
        <div className="navbar-right">
          <ThemeSwitch theme={theme} setTheme={setTheme} />
          {adminUser ? (
            <>
              <div className="user-badge">{adminUser.name}</div>
              <button className="btn-logout" onClick={handleAdminLogout}><LogOut size={14} strokeWidth={1.6} /> Log out</button>
            </>
          ) : (
            <button className="btn-faculty-login" onClick={() => setShowAdminLogin(true)}>
              <KeyRound size={14} strokeWidth={1.6} /> Faculty login
            </button>
          )}
        </div>
      </nav>

      {page === "chat" ? <ChatBot /> : <AdminPanel token={adminToken} user={adminUser} onToken={t => { localStorage.setItem("token", t); setAdminToken(t); }} />}
    </div>
  );
}

export default App;