import { useState, useEffect } from "react";
import Auth from "./components/Auth";
import Dashboard from "./components/Dashboard";
import PlanningRoom from "./components/PlanningRoom";
import DeveloperDashboard from "./components/DeveloperDashboard";
import { Compass, LogOut, User, Loader2 } from "lucide-react";
import { cloudSync } from "./firebase";
import { safeStorage } from "./storage";

export interface UserSession {
  email: string;
  name: string;
}

function App() {
  const [screen, setScreen] = useState<"splash" | "auth" | "dashboard" | "planning_room" | "developer_dashboard">("splash");
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [selectedTripCode, setSelectedTripCode] = useState<string | null>(null);
  const [hasAutoNavigated, setHasAutoNavigated] = useState(false);

  // Profile Update States
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setProfileName(currentUser.name);
    }
    setCurrentPassword("");
    setNewPassword("");
    setProfileError(null);
    setProfileSuccess(null);
  }, [showProfileModal, currentUser]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (!profileName.trim()) {
      setProfileError("Name cannot be empty.");
      return;
    }

    const emailLower = currentUser?.email.toLowerCase();
    if (!emailLower) return;
    const isDev = emailLower === "dev@tripsync.io";

    if (isDev) {
      const updatedUser = { email: currentUser!.email, name: profileName.trim() };
      setCurrentUser(updatedUser);
      safeStorage.setItem("tripsync_session", JSON.stringify(updatedUser));
      setProfileSuccess("Developer display name updated successfully.");
      return;
    }

    setProfileLoading(true);

    try {
      // 1. Retrieve the latest user info from the cloud database
      const dbUser = await cloudSync.getUser(emailLower);
      if (!dbUser) {
        setProfileError("User record not found in the cloud.");
        setProfileLoading(false);
        return;
      }

      let updatedPasswordHash = dbUser.passwordHash;

      // 2. Handle optional password change
      if (currentPassword || newPassword) {
        if (!currentPassword || !newPassword) {
          setProfileError("Both current and new passwords are required to change password.");
          setProfileLoading(false);
          return;
        }
        if (dbUser.passwordHash !== currentPassword) {
          setProfileError("Current password is incorrect.");
          setProfileLoading(false);
          return;
        }
        updatedPasswordHash = newPassword;
      }

      // 3. Register/update user in the cloud database
      const success = await cloudSync.registerUser(emailLower, profileName.trim(), updatedPasswordHash);
      if (!success) {
        setProfileError("Failed to update profile in the cloud. Please try again.");
        setProfileLoading(false);
        return;
      }

      // 4. Update the local storage 'tripsync_users' copy for offline compatibility
      const usersJson = safeStorage.getItem("tripsync_users");
      const localUsers: any[] = usersJson ? JSON.parse(usersJson) : [];
      const userIndex = localUsers.findIndex(u => u.email.toLowerCase() === emailLower);
      if (userIndex !== -1) {
        localUsers[userIndex].name = profileName.trim();
        localUsers[userIndex].passwordHash = updatedPasswordHash;
      } else {
        localUsers.push({
          email: emailLower,
          name: profileName.trim(),
          passwordHash: updatedPasswordHash
        });
      }
      safeStorage.setItem("tripsync_users", JSON.stringify(localUsers));

      // 5. Sync updated display name to all joined trips
      const joinedTripsStr = safeStorage.getItem(`tripsync_user_trips_${emailLower}`);
      if (joinedTripsStr) {
        const joinedCodes = JSON.parse(joinedTripsStr);
        for (const code of joinedCodes) {
          try {
            const trip = await cloudSync.pullTrip(code);
            if (trip && trip.members) {
              const memberIndex = trip.members.findIndex((m: any) => m.email.toLowerCase() === emailLower);
              if (memberIndex !== -1 && trip.members[memberIndex].name !== profileName.trim()) {
                trip.members[memberIndex].name = profileName.trim();
                await cloudSync.pushTrip(code, trip);
              }
            }
          } catch (e) {
            console.error("Failed to sync name to trip", code, e);
          }
        }
      }

      // 6. Update session storage and current user state
      const updatedUser = { email: currentUser!.email, name: profileName.trim() };
      setCurrentUser(updatedUser);
      safeStorage.setItem("tripsync_session", JSON.stringify(updatedUser));
      
      setProfileSuccess("Profile updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      console.error("Profile update error:", err);
      setProfileError("An unexpected error occurred. Please try again.");
    } finally {
      setProfileLoading(false);
    }
  };

  // Splash Screen animation delay
  useEffect(() => {
    const sessionStr = safeStorage.getItem("tripsync_session");
    if (sessionStr) {
      try {
        const parsed = JSON.parse(sessionStr);
        if (parsed && typeof parsed === 'object') {
          setCurrentUser(parsed);
        }
      } catch (e) {
        console.error("Failed to parse session during mount", e);
        safeStorage.removeItem("tripsync_session");
      }
    }
    
    const timer = setTimeout(() => {
      const currentSessionStr = safeStorage.getItem("tripsync_session");
      if (currentSessionStr) {
        try {
          const user = JSON.parse(currentSessionStr);
          if (user && user.email === "dev@tripsync.io") {
            setScreen("developer_dashboard");
          } else if (user) {
            setScreen("dashboard");
          } else {
            setScreen("auth");
          }
        } catch (e) {
          console.error("Failed to parse session in timer", e);
          safeStorage.removeItem("tripsync_session");
          setScreen("auth");
        }
      } else {
        setScreen("auth");
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  const handleAuthSuccess = (user: UserSession) => {
    setCurrentUser(user);
    safeStorage.setItem("tripsync_session", JSON.stringify(user));
    if (user.email === "dev@tripsync.io") {
      setScreen("developer_dashboard");
    } else {
      setScreen("dashboard");
    }
  };

  const handleLogout = () => {
    safeStorage.removeItem("tripsync_session");
    setCurrentUser(null);
    setSelectedTripCode(null);
    setScreen("auth");
  };

  const handleNavigateToPlanning = (tripCode: string) => {
    setSelectedTripCode(tripCode.toUpperCase());
    setScreen("planning_room");
  };

  const handleNavigateToDashboard = () => {
    setSelectedTripCode(null);
    if (currentUser?.email === "dev@tripsync.io") {
      setScreen("developer_dashboard");
    } else {
      setScreen("dashboard");
    }
  };

  if (screen === "splash") {
    return (
      <div style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(circle at 50% 50%, #1e1145 0%, #0b0813 100%)",
        color: "white"
      }}>
        <div className="floating-icon" style={{ marginBottom: "20px" }}>
          <Compass size={80} className="text-gradient" style={{ color: "#00f0ff" }} />
        </div>
        <h1 style={{ fontSize: "3rem", fontWeight: 800, marginBottom: "8px" }} className="text-gradient">
          TripSync
        </h1>
        <p style={{ color: "#94a3b8", fontSize: "1.1rem", letterSpacing: "0.1em", textTransform: "uppercase" }}>
          Collaborative Planning Room
        </p>
      </div>
    );
  }

  return (
    <div className="app-container">
      {screen !== "auth" && (
        <header className="header">
          <div className="logo" style={{ cursor: "pointer" }} onClick={handleNavigateToDashboard}>
            <Compass size={28} style={{ color: "#00f0ff" }} />
            <span className="text-gradient">TripSync</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>


            {currentUser && (
              <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                <div 
                  style={{ display: "flex", alignItems: "center", gap: "8px", color: "#94a3b8", cursor: "pointer", transition: "color 0.2s" }}
                  onClick={() => setShowProfileModal(true)}
                  className="profile-trigger"
                  title="Edit Profile"
                >
                  <User size={16} style={{ color: "#00f0ff" }} />
                  <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>{currentUser.name}</span>
                </div>
                <button className="btn btn-secondary" onClick={handleLogout} style={{ padding: "6px 12px", fontSize: "0.85rem" }}>
                  <LogOut size={14} />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>
        </header>
      )}

      <main style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        {screen === "auth" && <Auth onAuthSuccess={handleAuthSuccess} />}
        {screen === "dashboard" && currentUser && currentUser.email !== "dev@tripsync.io" && (
          <Dashboard 
            currentUser={currentUser} 
            onNavigateToTrip={handleNavigateToPlanning} 
            hasAutoNavigated={hasAutoNavigated}
            setHasAutoNavigated={setHasAutoNavigated}
          />
        )}
        {screen === "developer_dashboard" && currentUser && currentUser.email === "dev@tripsync.io" && (
          <DeveloperDashboard 
            currentUser={currentUser} 
            onNavigateToTrip={handleNavigateToPlanning} 
          />
        )}
        {screen === "planning_room" && currentUser && selectedTripCode && (
          <PlanningRoom 
            currentUser={currentUser} 
            tripCode={selectedTripCode} 
            onBack={handleNavigateToDashboard} 
          />
        )}
      </main>

      {/* USER PROFILE MODAL */}
      {showProfileModal && currentUser && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.75)",
          backdropFilter: "blur(8px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 2000,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            width: "100%",
            maxWidth: "420px",
            padding: "30px",
            background: "var(--bg-secondary)",
            borderRadius: "20px",
            boxShadow: "0 20px 40px rgba(0,0,0,0.5)"
          }}>
            <h3 style={{ fontSize: "1.4rem", fontWeight: 800, marginBottom: "20px", color: "white" }}>
              👤 User Profile Settings
            </h3>

            {profileError && (
              <div style={{
                background: "rgba(239, 68, 68, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.25)",
                borderRadius: "10px",
                color: "#fca5a5",
                padding: "10px 14px",
                fontSize: "0.9rem",
                marginBottom: "15px",
                fontWeight: 500
              }}>
                {profileError}
              </div>
            )}

            {profileSuccess && (
              <div style={{
                background: "rgba(16, 185, 129, 0.15)",
                border: "1px solid rgba(16, 185, 129, 0.25)",
                borderRadius: "10px",
                color: "#34d399",
                padding: "10px 14px",
                fontSize: "0.9rem",
                marginBottom: "15px",
                fontWeight: 500
              }}>
                {profileSuccess}
              </div>
            )}

            <form onSubmit={handleUpdateProfile}>
              <div className="input-group">
                <label className="input-label">Email Address</label>
                <input
                  type="text"
                  className="input-field"
                  style={{ opacity: 0.6, cursor: "not-allowed" }}
                  value={currentUser.email}
                  disabled
                />
              </div>

              <div className="input-group">
                <label className="input-label">Display Name</label>
                <input
                  type="text"
                  className="input-field"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Your Name"
                  required
                  disabled={profileLoading}
                />
              </div>

              <hr style={{ border: "none", borderTop: "1px solid var(--border-glass)", margin: "20px 0" }} />

              <h4 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "15px", color: "var(--text-secondary)" }}>
                Change Password (Optional)
              </h4>

              <div className="input-group">
                <label className="input-label">Current Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  className="input-field"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={currentUser.email === "dev@tripsync.io" || profileLoading}
                />
              </div>

              <div className="input-group">
                <label className="input-label">New Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  className="input-field"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={currentUser.email === "dev@tripsync.io" || profileLoading}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end", marginTop: "25px" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowProfileModal(false)} disabled={profileLoading}>
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={profileLoading} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {profileLoading && <Loader2 size={16} className="animate-spin" />}
                  <span>{profileLoading ? "Saving Changes..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
