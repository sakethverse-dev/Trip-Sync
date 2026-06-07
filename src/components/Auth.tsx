import { useState } from "react";
import { User, Mail, Lock, ArrowRight, Compass, Eye, EyeOff, Loader2 } from "lucide-react";
import type { UserSession } from "../App";
import { safeStorage } from "../storage";
import { cloudSync } from "../firebase";

interface AuthProps {
  onAuthSuccess: (user: UserSession) => void;
}

interface LocalUser {
  email: string;
  name: string;
  passwordHash: string;
}

export default function Auth({ onAuthSuccess }: AuthProps) {
  const [isLogin, setIsLogin] = useState(() => {
    try {
      const usersJson = safeStorage.getItem("tripsync_users");
      const users = usersJson ? JSON.parse(usersJson) : [];
      return users.length > 0;
    } catch {
      return false;
    }
  });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const getLocalUsers = (): LocalUser[] => {
    const usersJson = safeStorage.getItem("tripsync_users");
    return usersJson ? JSON.parse(usersJson) : [];
  };

  const saveLocalUsers = (users: LocalUser[]) => {
    safeStorage.setItem("tripsync_users", JSON.stringify(users));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!email || !password || (!isLogin && !name)) {
      setError("Please fill in all fields.");
      return;
    }

    setLoading(true);

    try {
      if (isLogin) {
        // Developer backdoor
        if (cleanEmail === "dev@tripsync.io" && password === "dev123") {
          onAuthSuccess({ email: cleanEmail, name: "System Developer" });
          return;
        }

        // Login
        // 1. Check cloud database first
        let user = await cloudSync.getUser(cleanEmail);
        
        // 2. If not in cloud, check localStorage fallback for migration
        if (!user) {
          const localUsers = getLocalUsers();
          const localUser = localUsers.find(u => u.email === cleanEmail);
          if (localUser) {
            // Found locally, migrate to cloud
            const migrated = await cloudSync.registerUser(localUser.email, localUser.name, localUser.passwordHash);
            if (migrated) {
              console.log(`Migrated user ${cleanEmail} to cloud successfully.`);
              user = localUser;
            }
          }
        }

        if (!user) {
          setError("Account not found. Please click 'Sign Up' below to create one.");
          return;
        }

        if (user.passwordHash !== password) {
          setError("Incorrect password. Please try again.");
          return;
        }

        onAuthSuccess({ email: user.email, name: user.name });
      } else {
        // Register
        // 1. Check if user already exists in cloud
        let existingUser = await cloudSync.getUser(cleanEmail);
        
        // 2. Check local fallback if not found in cloud
        if (!existingUser) {
          const localUsers = getLocalUsers();
          existingUser = localUsers.find(u => u.email === cleanEmail);
        }

        if (existingUser) {
          setError("Email is already registered.");
          return;
        }

        // 3. Register user in cloud
        const registered = await cloudSync.registerUser(cleanEmail, cleanName, password);
        if (!registered) {
          setError("Registration failed. Please check your internet connection.");
          return;
        }

        // 4. Save to local storage as fallback
        const localUsers = getLocalUsers();
        const newUser: LocalUser = {
          email: cleanEmail,
          name: cleanName,
          passwordHash: password
        };
        localUsers.push(newUser);
        saveLocalUsers(localUsers);

        onAuthSuccess({ email: newUser.email, name: newUser.name });
      }
    } catch (err) {
      console.error("Auth submit error:", err);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setMessage(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError("Please enter your email address first to reset your password.");
      return;
    }
    setLoading(true);
    try {
      // Check cloud database first
      let user = await cloudSync.getUser(cleanEmail);
      
      // If not in cloud, check localStorage fallback for migration
      if (!user) {
        const localUsers = getLocalUsers();
        const localUser = localUsers.find(u => u.email === cleanEmail);
        if (localUser) {
          // Found locally, migrate to cloud
          const migrated = await cloudSync.registerUser(localUser.email, localUser.name, localUser.passwordHash);
          if (migrated) {
            console.log(`Migrated user ${cleanEmail} to cloud successfully.`);
            user = localUser;
          }
        }
      }

      if (!user) {
        setError("Account not found. Please create an account first.");
        return;
      }
      setMessage(`A password reset link has been sent to ${cleanEmail}. (Simulation)`);
    } catch (err) {
      console.error("Forgot password error:", err);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };


  return (
    <div style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "20px",
      minHeight: "calc(100vh - 80px)"
    }}>
      <div className="glass-panel" style={{
        width: "100%",
        maxWidth: "450px",
        padding: "40px",
        borderRadius: "24px",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        background: "rgba(15, 10, 25, 0.6)"
      }}>
        {/* Logo and Greeting */}
        <div style={{ textAlign: "center", marginBottom: "35px" }}>
          <div className="floating-icon" style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "64px",
            height: "64px",
            background: "rgba(0, 240, 255, 0.1)",
            borderRadius: "18px",
            color: "#00f0ff",
            marginBottom: "15px"
          }}>
            <Compass size={36} />
          </div>
          <h2 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "8px" }}>
            {isLogin ? "Welcome Back" : "Start Syncing"}
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
            {isLogin ? "Enter details to enter your Planning Room" : "Create a local account to plan collaborate"}
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div style={{
            background: "rgba(239, 68, 68, 0.15)",
            border: "1px solid rgba(239, 68, 68, 0.25)",
            borderRadius: "12px",
            color: "#fca5a5",
            padding: "12px 16px",
            fontSize: "0.9rem",
            marginBottom: "20px",
            fontWeight: 500
          }}>
            {error}
          </div>
        )}

        {/* Success Message */}
        {message && (
          <div style={{
            background: "rgba(16, 185, 129, 0.15)",
            border: "1px solid rgba(16, 185, 129, 0.25)",
            borderRadius: "12px",
            color: "#34d399",
            padding: "12px 16px",
            fontSize: "0.9rem",
            marginBottom: "20px",
            fontWeight: 500
          }}>
            {message}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} autoComplete="off">
          {!isLogin && (
            <div className="input-group">
              <label className="input-label">Full Name</label>
              <div style={{ position: "relative" }}>
                <User size={18} style={{
                  position: "absolute",
                  left: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)"
                }} />
                <input
                  type="text"
                  placeholder="John Doe"
                  className="input-field"
                  style={{ paddingLeft: "45px" }}
                  autoComplete="off"
                  value={name}
                  disabled={loading}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="input-group">
            <label className="input-label">Email Address</label>
            <div style={{ position: "relative" }}>
              <Mail size={18} style={{
                position: "absolute",
                left: "14px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }} />
              <input
                type="email"
                placeholder="you@domain.com"
                className="input-field"
                style={{ paddingLeft: "45px" }}
                autoComplete="off"
                value={email}
                disabled={loading}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="input-group" style={{ marginBottom: "15px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <label className="input-label">Password</label>
            </div>
            <div style={{ position: "relative" }}>
              <Lock size={18} style={{
                position: "absolute",
                left: "14px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }} />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                className="input-field"
                style={{ paddingLeft: "45px", paddingRight: "45px" }}
                autoComplete="new-password"
                value={password}
                disabled={loading}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
                style={{
                  position: "absolute",
                  right: "14px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "4px"
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          
          {isLogin && (
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "25px" }}>
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={loading}
                style={{
                  background: "none",
                  border: "none",
                  color: "#00f0ff",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit"
                }}
              >
                Forgot Password?
              </button>
            </div>
          )}

          <div style={{ marginBottom: !isLogin ? "30px" : "0" }}></div>

          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: "100%", padding: "14px", borderRadius: "14px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
            disabled={loading}
          >
            <span>{loading ? (isLogin ? "Signing In..." : "Creating Account...") : (isLogin ? "Sign In" : "Create Account")}</span>
            {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
          </button>
        </form>

        {/* Footer switch link */}
        <div style={{ marginTop: "25px", textAlign: "center", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
          <span>{isLogin ? "New to TripSync? " : "Already have an account? "}</span>
          <button 
            type="button" 
            onClick={() => {
              setIsLogin(!isLogin);
              setError(null);
              setMessage(null);
            }} 
            disabled={loading}
            style={{
              background: "none",
              border: "none",
              color: "#00f0ff",
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
              opacity: loading ? 0.6 : 1
            }}
          >
            {isLogin ? "Sign Up" : "Log In"}
          </button>
        </div>
      </div>
    </div>
  );
}
