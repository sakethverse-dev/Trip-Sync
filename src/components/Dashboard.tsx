import { useState, useEffect } from "react";
import { Plus, MapPin, Calendar, Users, Trash2, Compass, Loader2, ArrowRight } from "lucide-react";
import type { UserSession } from "../App";
import { cloudSync } from "../firebase";
import { safeStorage } from "../storage";

interface DashboardProps {
  currentUser: UserSession;
  onNavigateToTrip: (code: string) => void;
  hasAutoNavigated?: boolean;
  setHasAutoNavigated?: (val: boolean) => void;
}

interface TripCloudData {
  trip: {
    code: string;
    name: string;
    destination: string;
    startDate: string;
    status: string;
    creatorEmail: string;
    memberCount: number;
    stopsJson: string;
    totalBudget: number;
    isBudgetLocked: boolean;
    routeStartTime: string;
    routeReachTime: string;
    routeNextDestination: string;
    routeStatus: string;
    membersHaveRouteControl: boolean;
  };
  members: any[];
  chatMessages: any[];
  polls: any[];
  pollVotes: any[];
  expenses: any[];
  checklistItems: any[];
  memories?: any[];
}

export default function Dashboard({ currentUser, onNavigateToTrip, hasAutoNavigated, setHasAutoNavigated }: DashboardProps) {
  const [trips, setTrips] = useState<TripCloudData["trip"][]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  
  // Form states
  const [tripName, setTripName] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState("");
  
  const [joinCode, setJoinCode] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const getJoinedCodes = (): string[] => {
    const codesJson = safeStorage.getItem(`tripsync_user_trips_${currentUser.email}`);
    return codesJson ? JSON.parse(codesJson) : [];
  };

  const saveJoinedCodes = (codes: string[]) => {
    safeStorage.setItem(`tripsync_user_trips_${currentUser.email}`, JSON.stringify(codes));
  };

  // Fetch all trips for user from Firestore/kvdb.io
  const fetchUserTrips = async () => {
    setLoading(true);
    
    let cloudCodes: string[] = [];
    try {
      // Fetch all trips in the system and filter for the user's membership
      const allTrips = await cloudSync.getAllTrips();
      cloudCodes = allTrips
        .filter(t => t.members && t.members.some((m: any) => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim()))
        .map(t => t.code.toUpperCase());
    } catch (err) {
      console.error("Error loading trips from cloud index:", err);
    }

    const localCodes = getJoinedCodes();
    // Merge the cloud codes with any local ones so we don't lose anything
    const mergedCodes = Array.from(new Set([...localCodes, ...cloudCodes]));

    const fetchedTrips: TripCloudData["trip"][] = [];
    const validCodes: string[] = [];

    for (const code of mergedCodes) {
      const data = await cloudSync.pullTrip(code);
      if (data && data.trip) {
        // Verify user is actually still a member in the cloud record
        const isMember = data.members && data.members.some(
          (m: any) => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim()
        );
        if (isMember) {
          fetchedTrips.push(data.trip);
          validCodes.push(code);
        }
      }
    }
    
    saveJoinedCodes(validCodes);
    setTrips(fetchedTrips);
    setLoading(false);

    if (hasAutoNavigated === false && setHasAutoNavigated) {
      // Auto-navigate to the active started trip, or default to the first available trip
      const activeTrip = fetchedTrips.find(t => t.status === "Started") || fetchedTrips[0];
      if (activeTrip) {
        onNavigateToTrip(activeTrip.code);
      }
      setHasAutoNavigated(true);
    }
  };

  useEffect(() => {
    fetchUserTrips();
  }, [currentUser.email]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripName.trim() || !destination.trim()) {
      setActionError("Trip Name and Destination are required.");
      return;
    }

    setActionLoading(true);
    setActionError(null);

    try {
      // Generate clean unique 6 char uppercase alphanumeric code
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      let code = "";
      for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      const finalStartDate = startDate.trim() || "TBD";

      const newTripData: TripCloudData = {
        trip: {
          code,
          name: tripName.trim(),
          destination: destination.trim(),
          startDate: finalStartDate,
          status: "Planning",
          creatorEmail: currentUser.email,
          memberCount: 1,
          stopsJson: "Home Stop|Airport|Hotel Resort|Ultimate Beach View",
          totalBudget: 1000.0,
          isBudgetLocked: false,
          routeStartTime: "08:00 AM",
          routeReachTime: "09:30 AM",
          routeNextDestination: "Airport",
          routeStatus: "In Transit",
          membersHaveRouteControl: false
        },
        members: [{
          tripCode: code,
          email: currentUser.email,
          name: currentUser.name,
          canAddStops: true,
          canAddExpenses: true,
          canPlayBingo: true,
          hasPaidDues: false,
          prepaidAmount: 0.0
        }],
        chatMessages: [{
          tripCode: code,
          senderEmail: "system@tripsync.io",
          senderName: "TripSync Bot",
          message: `Welcome to your collaborative Planning Room for ${tripName.trim()} to ${destination.trim()}! Share this unique code to invite friends: **${code}**.`,
          timestamp: Date.now()
        }],
        polls: [],
        pollVotes: [],
        expenses: [],
        checklistItems: [],
        memories: []
      };

      const success = await cloudSync.pushTrip(code, newTripData);
      if (success) {
        const codes = getJoinedCodes();
        if (!codes.includes(code)) {
          codes.push(code);
          saveJoinedCodes(codes);
        }
        setShowCreateModal(false);
        // Reset form
        setTripName("");
        setDestination("");
        setStartDate("");
        onNavigateToTrip(code);
      } else {
        setActionError("Failed to create trip database entry. Please try again.");
      }
    } catch (err: any) {
      setActionError(err.message || "An error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setActionError("Please enter a valid trip code.");
      return;
    }

    setActionLoading(true);
    setActionError(null);

    try {
      const data: TripCloudData | null = await cloudSync.pullTrip(cleanCode);
      if (!data || !data.trip) {
        setActionError("Invalid trip code. Please check and try again.");
        setActionLoading(false);
        return;
      }

      if (data.trip.status !== "Planning") {
        setActionError("This trip is no longer in the Planning stage. New members cannot join.");
        setActionLoading(false);
        return;
      }

      // Add user as member if not already present
      const isAlreadyMember = data.members.some(
        m => m.email.trim().toLowerCase() === currentUser.email.trim().toLowerCase()
      );

      if (!isAlreadyMember) {
        data.members.push({
          tripCode: cleanCode,
          email: currentUser.email,
          name: currentUser.name,
          canAddStops: false,
          canAddExpenses: false,
          canPlayBingo: false,
          hasPaidDues: false,
          prepaidAmount: 0.0
        });
        data.trip.memberCount = (data.trip.memberCount || 1) + 1;
        await cloudSync.pushTrip(cleanCode, data);
      }

      const codes = getJoinedCodes();
      if (!codes.includes(cleanCode)) {
        codes.push(cleanCode);
        saveJoinedCodes(codes);
      }

      setShowJoinModal(false);
      setJoinCode("");
      onNavigateToTrip(cleanCode);
    } catch (err: any) {
      setActionError(err.message || "An error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteOrLeaveTrip = async (tripCode: string, creatorEmail: string) => {
    const isCreator = creatorEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
    
    setLoading(true);
    try {
      const data: TripCloudData | null = await cloudSync.pullTrip(tripCode);
      if (!data) {
        alert("Trip not found in cloud.");
        setLoading(false);
        return;
      }

      const otherMembers = data.members.filter(
        m => m.email.trim().toLowerCase() !== currentUser.email.trim().toLowerCase()
      );

      if (isCreator) {
        if (otherMembers.length === 0) {
          const confirmDelete = window.confirm("You are the last member. Are you sure you want to delete this trip? This will permanently delete all shared data.");
          if (!confirmDelete) {
            setLoading(false);
            return;
          }
          await cloudSync.deleteTrip(tripCode);
        } else {
          const nextHost = otherMembers[0];
          const confirmLeave = window.confirm(`Are you sure you want to leave this trip? Since you are the Host, privileges will be transferred to ${nextHost.email}.`);
          if (!confirmLeave) {
            setLoading(false);
            return;
          }

          // Grant full host permissions to the new host
          nextHost.canAddStops = true;
          nextHost.canAddExpenses = true;
          nextHost.canPlayBingo = true;

          // Promote and remove old host
          data.trip.creatorEmail = nextHost.email;
          data.members = otherMembers;
          data.trip.memberCount = otherMembers.length;

          await cloudSync.pushTrip(tripCode, data);
        }
      } else {
        const confirmLeave = window.confirm("Are you sure you want to leave this trip? You will lose access to the shared room.");
        if (!confirmLeave) {
          setLoading(false);
          return;
        }

        data.members = otherMembers;
        data.trip.memberCount = Math.max(1, otherMembers.length);
        await cloudSync.pushTrip(tripCode, data);
      }

      // Remove from local codes list
      const codes = getJoinedCodes();
      const updatedCodes = codes.filter(c => c !== tripCode);
      saveJoinedCodes(updatedCodes);
      await fetchUserTrips();
    } catch (err: any) {
      console.error(err);
      alert(err.message || "An error occurred.");
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "40px max(20px, calc((100% - 1200px)/2))", flex: 1 }}>
      {/* Dashboard Top bar */}
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: "35px",
        flexWrap: "wrap",
        gap: "20px"
      }}>
        <div>
          <h2 style={{ fontSize: "2.2rem", fontWeight: 800 }}>Planning Dashboard</h2>
          <p style={{ color: "var(--text-secondary)" }}>Manage and collaborate on your active travel plans</p>
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <button className="btn btn-secondary" onClick={() => setShowJoinModal(true)}>
            <Plus size={16} />
            <span>Join Trip</span>
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            <Compass size={16} />
            <span>Create New Trip</span>
          </button>
        </div>
      </div>

      {/* Trips list */}
      {loading ? (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "100px 0",
          color: "var(--text-secondary)"
        }}>
          <Loader2 size={40} className="floating-icon" style={{ animationDuration: "1.5s", color: "#00f0ff" }} />
          <span style={{ marginTop: "15px", fontSize: "0.95rem", fontWeight: 500 }}>Syncing rooms...</span>
        </div>
      ) : trips.length === 0 ? (
        <div className="glass-panel" style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "80px 40px",
          textAlign: "center",
          background: "rgba(20, 15, 35, 0.25)"
        }}>
          <Compass size={60} style={{ color: "var(--text-muted)", marginBottom: "20px" }} />
          <h3 style={{ fontSize: "1.3rem", fontWeight: 700, marginBottom: "8px" }}>No trips active</h3>
          <p style={{ color: "var(--text-secondary)", maxWidth: "450px", fontSize: "0.95rem", marginBottom: "25px" }}>
            Get started by creating a new trip room or joining an existing planning room with a code shared by your friends.
          </p>
          <div style={{ display: "flex", gap: "12px" }}>
            <button className="btn btn-secondary" onClick={() => setShowJoinModal(true)}>
              Join Trip
            </button>
            <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              Create a Trip
            </button>
          </div>
        </div>
      ) : (
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
          gap: "24px"
        }}>
          {trips.map((trip) => {
            const isCreator = trip.creatorEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
            return (
              <div key={trip.code} className="glass-panel" style={{
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                position: "relative",
                minHeight: "220px"
              }}>
                {/* Header info */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "15px" }}>
                  <div>
                    <span className={`badge ${
                      trip.status === "Completed" ? "badge-completed" : 
                      trip.status === "Started" ? "badge-started" : 
                      "badge-planning"
                    }`}>
                      {trip.status}
                    </span>
                    <h3 style={{ fontSize: "1.25rem", fontWeight: 700, marginTop: "8px", wordBreak: "break-word" }}>
                      {trip.name}
                    </h3>
                  </div>
                  <span style={{
                    fontFamily: "monospace",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    background: "rgba(0, 240, 255, 0.1)",
                    border: "1px solid rgba(0, 240, 255, 0.25)",
                    color: "#00f0ff",
                    padding: "3px 8px",
                    borderRadius: "6px",
                    letterSpacing: "0.05em"
                  }}>
                    {trip.code}
                  </span>
                </div>

                {/* Details */}
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", color: "var(--text-secondary)", fontSize: "0.9rem", flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <MapPin size={16} style={{ color: "var(--accent-cyan)" }} />
                    <span>{trip.destination}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Calendar size={16} style={{ color: "var(--accent-purple)" }} />
                    <span>Starts: {trip.startDate}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Users size={16} style={{ color: "var(--accent-indigo)" }} />
                    <span>{trip.memberCount} Travel Member{trip.memberCount > 1 ? "s" : ""}</span>
                  </div>
                </div>

                {/* Footer Buttons */}
                <div style={{ display: "flex", gap: "12px", borderTop: "1px solid var(--border-glass)", paddingTop: "15px", marginTop: "15px" }}>
                  <button className="btn btn-primary" onClick={() => onNavigateToTrip(trip.code)} style={{ flex: 1, padding: "8px 12px", fontSize: "0.85rem" }}>
                    <span>Plan Room</span>
                    <ArrowRight size={14} />
                  </button>
                  <button 
                    className="btn btn-danger" 
                    onClick={() => handleDeleteOrLeaveTrip(trip.code, trip.creatorEmail)}
                    style={{ padding: "8px 10px", minWidth: "40px" }}
                    title={isCreator ? "Delete Trip" : "Leave Trip"}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE TRIP MODAL */}
      {showCreateModal && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.7)",
          backdropFilter: "blur(5px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            width: "100%",
            maxWidth: "480px",
            padding: "35px",
            background: "var(--bg-secondary)",
            borderRadius: "20px"
          }}>
            <h3 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "20px" }}>Create Planning Room</h3>
            
            {actionError && (
              <div style={{
                background: "rgba(239, 68, 68, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.25)",
                borderRadius: "10px",
                color: "#fca5a5",
                padding: "10px 14px",
                fontSize: "0.88rem",
                marginBottom: "15px",
                fontWeight: 500
              }}>
                {actionError}
              </div>
            )}

            <form onSubmit={handleCreateTrip}>
              <div className="input-group">
                <label className="input-label">Trip name</label>
                <input
                  type="text"
                  placeholder="e.g. Summer Beach Escape"
                  className="input-field"
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                />
              </div>

              <div className="input-group">
                <label className="input-label">Destination</label>
                <input
                  type="text"
                  placeholder="e.g. Ibiza, Spain"
                  className="input-field"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </div>

              <div className="input-group" style={{ marginBottom: "25px" }}>
                <label className="input-label">Start Date (Optional)</label>
                <input
                  type="date"
                  className="input-field"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowCreateModal(false); setActionError(null); }} disabled={actionLoading}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>
                  {actionLoading ? (
                    <>
                      <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Room</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* JOIN TRIP MODAL */}
      {showJoinModal && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "rgba(0,0,0,0.7)",
          backdropFilter: "blur(5px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "20px"
        }}>
          <div className="glass-panel" style={{
            width: "100%",
            maxWidth: "400px",
            padding: "35px",
            background: "var(--bg-secondary)",
            borderRadius: "20px"
          }}>
            <h3 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "15px" }}>Join Planning Room</h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "20px" }}>
              Enter the 6-character code shared by your friend to join their collaborative planning room.
            </p>

            {actionError && (
              <div style={{
                background: "rgba(239, 68, 68, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.25)",
                borderRadius: "10px",
                color: "#fca5a5",
                padding: "10px 14px",
                fontSize: "0.88rem",
                marginBottom: "15px",
                fontWeight: 500
              }}>
                {actionError}
              </div>
            )}

            <form onSubmit={handleJoinTrip}>
              <div className="input-group" style={{ marginBottom: "25px" }}>
                <label className="input-label">Invitation Code</label>
                <input
                  type="text"
                  placeholder="e.g. AX79K4"
                  maxLength={6}
                  style={{ textTransform: "uppercase", textAlign: "center", fontSize: "1.2rem", fontWeight: 700, letterSpacing: "0.1em" }}
                  className="input-field"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowJoinModal(false); setActionError(null); }} disabled={actionLoading}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>
                  {actionLoading ? (
                    <>
                      <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                      <span>Joining...</span>
                    </>
                  ) : (
                    <span>Join Room</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
