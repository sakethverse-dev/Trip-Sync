import React, { useState, useEffect } from "react";
import { cloudSync } from "../firebase";
import type { UserSession } from "../App";
import { Server, Users, Activity, Eye, Trash2 } from "lucide-react";

interface DeveloperDashboardProps {
  currentUser: UserSession;
  onNavigateToTrip: (code: string) => void;
}

const DeveloperDashboard: React.FC<DeveloperDashboardProps> = ({ onNavigateToTrip }) => {
  const [trips, setTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTrips = async () => {
      setLoading(true);
      const allTrips = await cloudSync.getAllTrips();
      setTrips(allTrips);
      setLoading(false);
    };
    fetchTrips();
  }, []);

  const handleDeleteTrip = async (code: string, name: string) => {
    const confirmDelete = window.confirm(
      `⚠️ WARNING: Are you sure you want to permanently delete the trip "${name || code}"?\n\nThis will completely delete the trip data from everyone and CANNOT be undone.`
    );
    if (!confirmDelete) return;

    try {
      const success = await cloudSync.deleteTrip(code);
      if (success) {
        setTrips((prev) => prev.filter((t) => t.code !== code));
        alert(`Successfully deleted trip "${name || code}" from everyone.`);
      } else {
        alert("Failed to delete the trip. Please check console for details.");
      }
    } catch (err) {
      console.error("Error deleting trip:", err);
      alert("An error occurred while deleting the trip.");
    }
  };

  return (
    <div className="dashboard-container" style={{ padding: "30px", maxWidth: "1200px", margin: "0 auto", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "15px", marginBottom: "30px" }}>
        <Server size={32} style={{ color: "#d946ef" }} />
        <div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }} className="text-gradient">Developer Console</h1>
          <p style={{ color: "#94a3b8", margin: 0, marginTop: "4px" }}>Manage and inspect active trips across the database.</p>
        </div>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
        gap: "20px"
      }}>
        <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <Activity size={32} style={{ color: "#00f0ff", marginBottom: "10px" }} />
          <h2 style={{ fontSize: "2rem", margin: 0 }}>{trips.length}</h2>
          <span style={{ color: "#94a3b8" }}>Active Trips</span>
        </div>
        
        <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "20px" }}>
          <Users size={32} style={{ color: "#34d399", marginBottom: "10px" }} />
          <h2 style={{ fontSize: "2rem", margin: 0 }}>
            {trips.reduce((acc, t) => acc + (t.members ? t.members.length : 0), 0)}
          </h2>
          <span style={{ color: "#94a3b8" }}>Total Users</span>
        </div>
      </div>

      <h2 style={{ fontSize: "1.5rem", fontWeight: 700, marginTop: "40px", marginBottom: "20px" }}>All Active Trips</h2>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "40px" }}>
          <div className="spinner" style={{ width: "40px", height: "40px", border: "4px solid rgba(255,255,255,0.1)", borderTop: "4px solid #00f0ff", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
        </div>
      ) : trips.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "40px", color: "#94a3b8" }}>
          No trips found in the database.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))", gap: "20px" }}>
          {trips.map((trip) => {
            const tripData = trip.trip || trip; // depending on schema root
            const members = trip.members || [];
            
            return (
              <div key={trip.code} className="card" style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "15px" }}>
                  <div>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0, marginBottom: "4px" }}>
                      {tripData.name || "Unnamed Trip"}
                    </h3>
                    <div style={{ fontSize: "0.85rem", color: "#d946ef", fontWeight: 600, letterSpacing: "0.05em" }}>
                      CODE: {trip.code}
                    </div>
                  </div>
                  <div style={{ 
                    padding: "4px 8px", 
                    background: "rgba(0, 240, 255, 0.1)", 
                    color: "#00f0ff", 
                    borderRadius: "6px", 
                    fontSize: "0.75rem", 
                    fontWeight: 600 
                  }}>
                    {tripData.routeStatus || "Planning"}
                  </div>
                </div>

                <div style={{ flex: 1, color: "#94a3b8", fontSize: "0.9rem", marginBottom: "20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Users size={14} />
                    <span>{members.length} members</span>
                  </div>
                  {members.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {members.slice(0, 3).map((m: any, i: number) => (
                        <span key={i} style={{ padding: "2px 6px", background: "rgba(255,255,255,0.05)", borderRadius: "4px", fontSize: "0.75rem" }}>
                          {m.name}
                        </span>
                      ))}
                      {members.length > 3 && (
                        <span style={{ padding: "2px 6px", background: "rgba(255,255,255,0.05)", borderRadius: "4px", fontSize: "0.75rem" }}>
                          +{members.length - 3} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", gap: "10px", marginTop: "auto" }}>
                  <button 
                    className="btn btn-primary" 
                    style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "linear-gradient(135deg, #d946ef 0%, #8b5cf6 100%)", borderColor: "transparent" }}
                    onClick={() => onNavigateToTrip(trip.code)}
                  >
                    <Eye size={16} />
                    <span>Inspect</span>
                  </button>
                  <button 
                    className="btn btn-danger" 
                    style={{ 
                      display: "flex", 
                      alignItems: "center", 
                      justifyContent: "center", 
                      padding: "10px 14px", 
                      background: "rgba(239, 68, 68, 0.08)", 
                      color: "#ef4444", 
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      borderRadius: "8px",
                      cursor: "pointer",
                      transition: "all 0.2s ease"
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "rgba(239, 68, 68, 0.25)";
                      e.currentTarget.style.borderColor = "#ef4444";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "rgba(239, 68, 68, 0.08)";
                      e.currentTarget.style.borderColor = "rgba(239, 68, 68, 0.3)";
                    }}
                    onClick={() => handleDeleteTrip(trip.code, tripData.name)}
                    title="Delete Trip permanently"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      
      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default DeveloperDashboard;
