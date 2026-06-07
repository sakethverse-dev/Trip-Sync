import { useState, useEffect, useRef } from "react";
import { 
  ArrowLeft, Users, MessageSquare, ListTodo, PiggyBank, BarChart3, Navigation, 
  Send, Plus, Check, X, Shield, Lock, Unlock, DollarSign, Loader2, MapPin, 
  Calendar, Clock, Edit2, Trash2, ArrowUp, ArrowDown, Bell, Image, Trophy, Megaphone, Wallet, Download,
  Cloud, ExternalLink
} from "lucide-react";
import html2canvas from "html2canvas";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from "recharts";
import type { UserSession } from "../App";
import { cloudSync } from "../firebase";
import { safeStorage } from "../storage";

interface Stop {
  name: string;
  date: string;
  type: "travel" | "visit";
  startTime?: string;
  durationHours?: string;
  reachTime?: string;
  leaveTime?: string;
}

const showLocalNotification = (title: string, options: any) => {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    try {
      new Notification(title, options);
    } catch (err: any) {
      if (err.name === 'TypeError') {
        navigator.serviceWorker?.ready.then((registration) => {
          registration.showNotification(title, options);
        }).catch(e => console.error("SW notification failed:", e));
      }
    }
  }
};

const parseStops = (stopsJson: string): Stop[] => {
  if (!stopsJson) return [];
  const trimmed = stopsJson.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item: any) => {
          const s = item || {};
          const name = s.name || "";
          const date = s.date || s.day || "Day 1";
          const type = s.type === "visit" ? "visit" : "travel";
          const startTime = s.startTime || s.time || "";
          const durationHours = s.durationHours || "";
          const reachTime = s.reachTime || "";
          const leaveTime = s.leaveTime || "";
          return {
            name: String(name),
            date: String(date),
            type,
            startTime: String(startTime),
            durationHours: String(durationHours),
            reachTime: String(reachTime),
            leaveTime: String(leaveTime)
          };
        });
      }
    } catch (e) {
      console.error("Failed to parse stopsJson as JSON", e);
    }
  }
  // legacy fallback
  return trimmed.split("|").filter((s) => s.trim() !== "").map((stopStr) => {
    const parts = stopStr.split("@").map(p => p.trim());
    return {
      name: parts[0] || stopStr,
      date: parts[1] || "Day 1",
      type: "travel",
      startTime: parts[2] || "",
      durationHours: "1",
      reachTime: "",
      leaveTime: ""
    };
  });
};



interface PlanningRoomProps {
  currentUser: UserSession;
  tripCode: string;
  onBack: () => void;
}

export default function PlanningRoom({ currentUser, tripCode, onBack }: PlanningRoomProps) {
  // Feature Flags
  const IS_MEMORIES_LOCKED = false;
  const [activeTab, setActiveTab] = useState<"route" | "chat" | "polls" | "expenses" | "checklist" | "host" | "memories" | "bingo" | "members">("route");
  
  const canPlayBingoRef = useRef(false);
  // Announcement States
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [lastSeenAnnouncementId, setLastSeenAnnouncementId] = useState("");
  const [activeToast, setActiveToast] = useState<{ id: string; message: string; senderName: string } | null>(null);

  // Cloud Database States
  const [trip, setTrip] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [polls, setPolls] = useState<any[]>([]);
  const [pollVotes, setPollVotes] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [checklistItems, setChecklistItems] = useState<any[]>([]);
  
  // Memories States
  const [folders, setFolders] = useState<any[]>([]);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [uploadFolderSelect, setUploadFolderSelect] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState("");
  const [folderPhotos, setFolderPhotos] = useState<any[]>([]);
  const [memoryTitle, setMemoryTitle] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null);

  // Bingo States
  const [bingoState, setBingoState] = useState<any>({ activeChallenge: null, history: [] });
  const [showCelebrationModal, setShowCelebrationModal] = useState(false);
  const [celebrationData, setCelebrationData] = useState<any>(null);
  const [uploadingBingoImage, setUploadingBingoImage] = useState(false);
  const [targetBingoMember, setTargetBingoMember] = useState("random");
  const lastCelebIdRef = useRef<number | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const lastPushTimeRef = useRef<number>(0);

  // Input states
  const [newChecklistTitle, setNewChecklistTitle] = useState("");
  
  // Expense Form states
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expCategory, setExpCategory] = useState("Other");
  const [expDesc, setExpDesc] = useState("");
  const [expPaidBy, setExpPaidBy] = useState(currentUser.email);
  const [splitStrategy, setSplitStrategy] = useState<"all" | "select">("all");
  const [selectedSplitEmails, setSelectedSplitEmails] = useState<string[]>([]);
  const [selectedDayFilter, setSelectedDayFilter] = useState<number>(0);
  const [localTotalDays, setLocalTotalDays] = useState<string>("");
  const [localCurrentDay, setLocalCurrentDay] = useState<string>("");
  
  // Poll Form states
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [showDevPopup, setShowDevPopup] = useState(false);
  const [uploadingDevImage, setUploadingDevImage] = useState(false);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  
  const [newStopName, setNewStopName] = useState("");
  const [driveLinkInput, setDriveLinkInput] = useState("");
  const [newStopDate, setNewStopDate] = useState("Day 1");
  const [newStopType, setNewStopType] = useState<"travel" | "visit">("travel");
  const [newStopStartTime, setNewStopStartTime] = useState("10:00 AM");
  const [newStopDurationHours, setNewStopDurationHours] = useState("1");
  const [newStopReachTime, setNewStopReachTime] = useState("");
  const [newStopLeaveTime, setNewStopLeaveTime] = useState("");

  const [editingStopIndex, setEditingStopIndex] = useState<number | null>(null);
  const [editStopName, setEditStopName] = useState("");
  const [editStopDate, setEditStopDate] = useState("Day 1");
  const [editStopType, setEditStopType] = useState<"travel" | "visit">("travel");
  const [editStopStartTime, setEditStopStartTime] = useState("10:00 AM");
  const [editStopDurationHours, setEditStopDurationHours] = useState("1");
  const [editStopReachTime, setEditStopReachTime] = useState("");
  const [editStopLeaveTime, setEditStopLeaveTime] = useState("");
  
  // Edit Trip info states
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDest, setEditDest] = useState("");
  const [editDate, setEditDate] = useState("");

  const [selectedAnnounceStop, setSelectedAnnounceStop] = useState<number | "">("");

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Sync with Firestore/kvdb.io in real-time
  const isEditingInfoRef = useRef(isEditingInfo);
  useEffect(() => {
    isEditingInfoRef.current = isEditingInfo;
  }, [isEditingInfo]);
  // Reset editing states on trip change
  useEffect(() => {
    setActiveFolder("");
}, [tripCode]);

  useEffect(() => {
    setLoading(true);
    setSyncing(true);

    const unsubscribe = cloudSync.subscribeToTrip(tripCode, (data) => {
      if (data) {
        if (Date.now() - lastPushTimeRef.current < 4000) {
          console.log("Ignoring stale incoming state from KVDB due to recent push.");
          return;
        }
        // Verify if current user is still a member of the trip in the cloud record
        const isStillMember = data.members && data.members.some(
          (m: any) => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim()
        );
        
        // Ghost Developer account is allowed to bypass
        const isGhostDev = currentUser.email.toLowerCase().trim() === "dev@tripsync.io";

        if (!isStillMember && !isGhostDev) {
          alert("You have been removed from this trip planning room by the Host.");
          onBack();
          return;
        }

        setTrip(data.trip);
        if (data.trip?.driveLink) setDriveLinkInput(data.trip.driveLink);
        setMembers(data.members || []);
        setPolls(data.polls || []);
        setPollVotes(data.pollVotes || []);
        setExpenses(data.expenses || []);
        setChecklistItems(data.checklistItems || []);
        
        // Seed edit info values if not editing
        if (!isEditingInfoRef.current) {
          setEditName(data.trip?.name || "");
          setEditDest(data.trip?.destination || "");
          setEditDate(data.trip?.startDate || "");
        }
      }
      setLoading(false);
      
      // Briefly flash syncing indicator to show active connection
      setSyncing(true);
      setTimeout(() => setSyncing(false), 800);
    });

    return () => unsubscribe();
  }, [tripCode]);

  useEffect(() => {
    if (trip && members.length > 0) {
      const myMember = members.find(m => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim());
      if (myMember && myMember.name !== currentUser.name) {
        const updatedMembers = members.map(m => {
          if (m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim()) {
            return { ...m, name: currentUser.name };
          }
          return m;
        });
        saveToCloud({ members: updatedMembers });
      }
    }
  }, [trip, members, currentUser]);

  useEffect(() => {
    const unsubscribeChat = cloudSync.subscribeToChat(tripCode, (messages) => {
      setChatMessages(messages || []);
    });
    return () => unsubscribeChat();
  }, [tripCode]);

  useEffect(() => {
    if (trip) {
      setLocalTotalDays((trip.totalDays || 1).toString());
      const currentDayVal = trip.currentDay !== undefined ? trip.currentDay : 1;
      setLocalCurrentDay(currentDayVal.toString());
      setSelectedDayFilter(currentDayVal);
    }
  }, [trip?.totalDays, trip?.currentDay]);

  useEffect(() => {
    const unsubscribeFolders = cloudSync.subscribeToMemoryFolders(tripCode, (foldersList) => {
      setFolders(foldersList || []);
    });
    return () => unsubscribeFolders();
  }, [tripCode]);

  useEffect(() => {
    if (!activeFolder) {
      setFolderPhotos([]);
      return;
    }
    const unsubscribeFolderPhotos = cloudSync.subscribeToFolderMemories(tripCode, activeFolder, (photosList) => {
      setFolderPhotos(photosList || []);
    });
    return () => unsubscribeFolderPhotos();
  }, [tripCode, activeFolder]);

  const triggerConfetti = () => {
    const colors = ["#00f0ff", "#a855f7", "#ec4899", "#10b981", "#f59e0b", "#ff007f", "#ffff00"];
    for (let i = 0; i < 80; i++) {
      const particle = document.createElement("div");
      particle.className = "confetti-particle";
      particle.style.left = `${Math.random() * 100}vw`;
      particle.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
      particle.style.transform = `scale(${Math.random() * 0.6 + 0.4})`;
      particle.style.animationDelay = `${Math.random() * 1.5}s`;
      particle.style.animationDuration = `${Math.random() * 2 + 2.5}s`;
      document.body.appendChild(particle);
      setTimeout(() => {
        particle.remove();
      }, 4000);
    }
  };

  useEffect(() => {
    const unsubscribeBingo = cloudSync.subscribeToBingoState(tripCode, (state) => {
      if (state) {
        setBingoState(state);
        
        const active = state.activeChallenge;
        if (active && active.status === "Completed" && canPlayBingoRef.current) {
          const activeId = active.id || active.timestamp || 0;
          const storedLastId = safeStorage.getItem(`bingo_celeb_${tripCode}`);
          const isAlreadyShown = storedLastId && parseInt(storedLastId) === activeId;
          
          if (lastCelebIdRef.current !== activeId && !isAlreadyShown) {
            lastCelebIdRef.current = activeId;
            safeStorage.setItem(`bingo_celeb_${tripCode}`, activeId.toString());
            setCelebrationData(active);
            setShowCelebrationModal(true);
            triggerConfetti();
          }
        }
      } else {
        setBingoState({ activeChallenge: null, history: [] });
      }
    });
    return () => unsubscribeBingo();
  }, [tripCode]);

  useEffect(() => {
    if (trip && trip.status === "Started" && trip.developerPopupImage) {
      const key = `dev_popup_${tripCode}_${trip.developerPopupImage.length}`;
      const hasSeenPopup = safeStorage.getItem(key);
      if (!hasSeenPopup) {
        setShowDevPopup(true);
        safeStorage.setItem(key, "true");
      }
    }
  }, [trip?.status, trip?.developerPopupImage, tripCode]);

  useEffect(() => {
    if (trip && members && currentUser) {
      const isDev = currentUser.email === "dev@tripsync.io";
      const host = isDev || (trip.creatorEmail || trip.hostEmail || "").toLowerCase().trim() === currentUser.email.toLowerCase().trim();
      const selfM = members.find(m => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim());
      canPlayBingoRef.current = host || !!(selfM?.canPlayBingo || selfM?.canManageChecklist);
    }
  }, [trip, members, currentUser]);

  // Set default split members when members are loaded
  useEffect(() => {
    if (members.length > 0 && selectedSplitEmails.length === 0) {
      setSelectedSplitEmails(members.map(m => m.email.toLowerCase().trim()));
    }
  }, [members]);

  // Scroll to bottom of chat
  useEffect(() => {
    if (activeTab === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, activeTab]);

  // Request Web Notification permission
  useEffect(() => {
    if ("Notification" in window && Notification.permission !== "granted" && Notification.permission !== "denied") {
      Notification.requestPermission();
    }
  }, []);

  // Listen for Route Updates to trigger Web Notification
  const previousRouteReachTime = useRef<string | null>(null);
  useEffect(() => {
    if (trip && trip.routeReachTime && trip.routeReachTime !== previousRouteReachTime.current) {
      if (previousRouteReachTime.current !== null) { // Don't notify on initial load
        if ("Notification" in window && Notification.permission === "granted") {
          let text = "";
          const stops = parseStops(trip.stopsJson || "");
          const matchingStop = stops.find((s: Stop) => s.name === trip.routeNextDestination);
          let durationText = "";
          if (matchingStop && matchingStop.durationHours) {
            durationText = matchingStop.type === "travel" ? ` (Travel time: ${matchingStop.durationHours} hrs)` : ` (Stay time: ${matchingStop.durationHours} hrs)`;
          }

          if (trip.routeStatus === "Started") {
            text = `Started: ${trip.routeNextDestination}${durationText} at ${trip.routeReachTime}`;
          } else if (trip.routeStatus === "Reached") {
            text = `Reached: ${trip.routeNextDestination}${durationText} at ${trip.routeReachTime}`;
          }
          if (text) {
            showLocalNotification(`TripSync: ${trip.name}`, { body: text });
          }
        }
      }
      previousRouteReachTime.current = trip.routeReachTime;
    }
  }, [trip?.routeReachTime, trip?.routeNextDestination, trip?.routeStatus, trip?.name, trip?.stopsJson]);

  // Listen for Poll Updates to trigger Web Notification
  const previousPollCount = useRef<number | null>(null);
  useEffect(() => {
    if (polls && previousPollCount.current !== null && polls.length > previousPollCount.current) {
      if ("Notification" in window && Notification.permission === "granted") {
        const newPoll = polls[polls.length - 1];
        if (newPoll.creatorName !== currentUser?.name) {
          const text = `${newPoll.creatorName} created a new poll: "${newPoll.question}"`;
          showLocalNotification(`TripSync: ${trip?.name}`, { body: text });
        }
      }
    }
    if (trip && polls) {
      previousPollCount.current = polls.length;
    }
  }, [polls, trip?.name, currentUser?.name]);

  // Listen for Checklist Updates to trigger Web Notification
  const previousChecklistCount = useRef<number | null>(null);
  const lastAddedChecklistId = useRef<number | null>(null);
  useEffect(() => {
    if (checklistItems && previousChecklistCount.current !== null && checklistItems.length > previousChecklistCount.current) {
      if ("Notification" in window && Notification.permission === "granted") {
        const newItem = checklistItems[checklistItems.length - 1];
        if (newItem.id !== lastAddedChecklistId.current) {
          const title = newItem.title.split("|ticked:")[0];
          const text = `New checklist item added: "${title}"`;
          showLocalNotification(`TripSync: ${trip?.name}`, { body: text });
        }
      }
    }
    if (trip && checklistItems) {
      previousChecklistCount.current = checklistItems.length;
    }
  }, [checklistItems, trip?.name]);

  const saveToCloud = async (updatedData: any) => {
    setSyncing(true);
    lastPushTimeRef.current = Date.now();
    const success = await cloudSync.pushTrip(tripCode, {
      trip: updatedData.trip || trip,
      members: updatedData.members || members,
      polls: updatedData.polls || polls,
      pollVotes: updatedData.pollVotes || pollVotes,
      expenses: updatedData.expenses || expenses,
      checklistItems: updatedData.checklistItems || checklistItems
    });
    if (success) {
      // Refresh local states
      if (updatedData.trip) setTrip(updatedData.trip);
      if (updatedData.members) setMembers(updatedData.members);
      if (updatedData.polls) setPolls(updatedData.polls);
      if (updatedData.pollVotes) setPollVotes(updatedData.pollVotes);
      if (updatedData.expenses) setExpenses(updatedData.expenses);
      if (updatedData.checklistItems) setChecklistItems(updatedData.checklistItems);
    }
    setSyncing(false);
    return success;
  };

  // Announcement Listener & Logic
  const isInitialAnnouncementLoad = useRef(true);
  useEffect(() => {
    if (trip?.latestAnnouncement) {
      const { id, message, senderName, timestamp } = trip.latestAnnouncement;
      if (id !== lastSeenAnnouncementId) {
        if (isInitialAnnouncementLoad.current) {
          isInitialAnnouncementLoad.current = false;
          setLastSeenAnnouncementId(id);
          return;
        }
        const isRecent = Date.now() - timestamp < 10 * 60 * 1000;
        if (isRecent) {
          setActiveToast({ id, message, senderName });
          setLastSeenAnnouncementId(id);
          setTimeout(() => {
            setActiveToast((prev) => (prev?.id === id ? null : prev));
          }, 10000);
        } else {
          setLastSeenAnnouncementId(id);
        }
      }
    }
  }, [trip?.latestAnnouncement, lastSeenAnnouncementId]);

  if (loading || !trip) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "80vh" }}>
        <Loader2 size={40} className="floating-icon" style={{ animationDuration: "1.5s", color: "#00f0ff" }} />
        <span style={{ marginTop: "15px", color: "var(--text-secondary)" }}>Loading planning workspace...</span>
      </div>
    );
  }

  const isDeveloper = currentUser.email === "dev@tripsync.io";
  const isHost = isDeveloper || trip.creatorEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim();
  const selfMember = members.find(m => m.email.toLowerCase().trim() === currentUser.email.toLowerCase().trim());
  const canModifyRoute = isHost || trip.membersHaveRouteControl || (selfMember?.canAddStops);
  const canModifyExpenses = isHost || (selfMember?.canAddExpenses);
  const canModifyChecklist = true;
  const canModifyBingo = isHost || (selfMember?.canPlayBingo) || (selfMember?.canManageChecklist);
  


  // ==========================================
  // MODULE ACTION HANDLERS
  // ==========================================

  const handleTogglePermission = (email: string, field: 'canAddStops' | 'canAddExpenses' | 'canPlayBingo') => {
    const updatedMembers = members.map(m => {
      if (m.email.toLowerCase().trim() === email.toLowerCase().trim()) {
        return { ...m, [field]: !m[field] };
      }
      return m;
    });
    saveToCloud({ members: updatedMembers });
  };

  const handleChangeHost = (email: string) => {
    const confirmChange = window.confirm(`Are you sure you want to transfer host privileges to ${email}? You will lose host permissions.`);
    if (!confirmChange) return;

    const currentHostEmail = trip.creatorEmail.toLowerCase().trim();

    // Give full permissions to the new host, and keep them for the old host as well
    const updatedMembers = members.map(m => {
      const mEmailLower = m.email.toLowerCase().trim();
      if (mEmailLower === email.toLowerCase().trim() || mEmailLower === currentHostEmail) {
        return {
          ...m,
          canAddStops: true,
          canAddExpenses: true,
          canPlayBingo: true
        };
      }
      return m;
    });

    const updatedTrip = {
      ...trip,
      creatorEmail: email
    };

    saveToCloud({ trip: updatedTrip, members: updatedMembers });
  };

  const handleDeleteMember = (email: string) => {
    if (window.confirm(`Are you sure you want to remove ${email} from the trip?`)) {
      const updatedMembers = members.filter(m => m.email.toLowerCase().trim() !== email.toLowerCase().trim());
      saveToCloud({ trip: { ...trip, memberCount: updatedMembers.length }, members: updatedMembers });
    }
  };

  const handleUploadDevImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingDevImage(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        const MAX_WIDTH = 1200;
        const MAX_HEIGHT = 1200;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
        }
        canvas.width = width;
        canvas.height = height;
        ctx?.drawImage(img, 0, 0, width, height);
        const base64 = canvas.toDataURL("image/jpeg", 0.7);

        const success = await saveToCloud({ trip: {
          ...trip,
          developerPopupImage: base64
        } });
        
        if (success) {
          console.log("Developer popup image updated");
        } else {
          alert("Failed to update developer image");
        }
        setUploadingDevImage(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateDriveLink = () => {
    saveToCloud({ trip: {
      ...trip,
      driveLink: driveLinkInput
    } }).then((success) => {
      if (success) {
        // Optional: show a small success indication or let UI naturally reflect the saved state
      } else {
        alert("Failed to save Drive link.");
      }
    });
  };

  const handleUpdateTripStatus = (newStatus: string) => {
    if (newStatus !== trip.status) {
      const confirmed = window.confirm(`Are you sure you want to change the trip status to "${newStatus}"?`);
      if (!confirmed) return;
    }
    
    const updatedTrip = {
      ...trip,
      status: newStatus
    };
    saveToCloud({ trip: updatedTrip });
  };

  const handleBroadcastStop = () => {
    if (selectedAnnounceStop === "") return;
    const stops = parseStops(trip.stopsJson);
    const stop = stops[selectedAnnounceStop as number];
    if (stop) {
       let message = "";
       if (stop.type === "travel") {
         message = `🚗 LIVE UPDATE: We are starting travel to ${stop.name}. Expected duration: ${stop.durationHours || "unknown"} hours.`;
       } else {
         message = `📍 LIVE UPDATE: We are visiting ${stop.name}. We will stay for ${stop.durationHours || "unknown"} hours. We plan to leave at ${stop.leaveTime || "unknown"}.`;
       }
       const newChatList = [...chatMessages, {
         tripCode,
         senderEmail: "system@tripsync.io",
         senderName: "Trip Announcer",
         message,
         timestamp: Date.now()
       }];
       cloudSync.pushChat(tripCode, newChatList);
       setActiveTab("chat");
    }
    setSelectedAnnounceStop("");
  };

  const handleSendAnnouncement = async () => {
    if (!announcementMessage.trim()) return;
    const newAnnouncement = {
      id: Date.now().toString() + Math.random().toString(36).substring(2, 7),
      message: announcementMessage.trim(),
      senderName: currentUser.name,
      timestamp: Date.now()
    };
    
    const updatedTrip = { ...trip, latestAnnouncement: newAnnouncement };
    const success = await saveToCloud({ trip: updatedTrip });
    
    if (success) {
      setShowAnnouncementModal(false);
      setAnnouncementMessage("");
    }
  };

  // Overview & Info Actions
  const handleUpdateTripInfo = () => {
    if (!editName.trim() || !editDest.trim()) return;
    const updatedTrip = {
      ...trip,
      name: editName.trim(),
      destination: editDest.trim(),
      startDate: editDate || "TBD"
    };
    saveToCloud({ trip: updatedTrip });
    setIsEditingInfo(false);
  };

  // Route & Stops Actions
  const handleAddStopStructured = () => {
    if (!newStopName.trim()) return;
    const currentStops = parseStops(trip.stopsJson);
    const newStop: Stop = {
      name: newStopName.trim(),
      date: newStopDate.trim(),
      type: newStopType,
      startTime: newStopType === "travel" ? newStopStartTime.trim() : "",
      durationHours: newStopDurationHours.trim(),
      reachTime: newStopType === "visit" ? newStopReachTime.trim() : "",
      leaveTime: newStopType === "visit" ? newStopLeaveTime.trim() : ""
    };
    const updatedStops = [...currentStops, newStop];
    saveToCloud({ trip: { ...trip, stopsJson: JSON.stringify(updatedStops) } });
    setNewStopName("");
    setNewStopStartTime("10:00 AM");
    setNewStopDurationHours("1");
    setNewStopReachTime("");
    setNewStopLeaveTime("");
  };

  const handleRemoveStopStructured = (index: number) => {
    const currentStops = parseStops(trip.stopsJson);
    currentStops.splice(index, 1);
    saveToCloud({ trip: { ...trip, stopsJson: JSON.stringify(currentStops) } });
  };

  const handleMoveStopUp = (index: number) => {
    if (index <= 0) return;
    const stops = parseStops(trip.stopsJson);
    const temp = stops[index];
    stops[index] = stops[index - 1];
    stops[index - 1] = temp;
    saveToCloud({ trip: { ...trip, stopsJson: JSON.stringify(stops) } });
  };

  const handleMoveStopDown = (index: number) => {
    const stops = parseStops(trip.stopsJson);
    if (index >= stops.length - 1) return;
    const temp = stops[index];
    stops[index] = stops[index + 1];
    stops[index + 1] = temp;
    saveToCloud({ trip: { ...trip, stopsJson: JSON.stringify(stops) } });
  };

  const handleStartEditStop = (index: number, stop: Stop) => {
    setEditingStopIndex(index);
    setEditStopName(stop.name || "");
    setEditStopDate(stop.date || "Day 1");
    setEditStopType(stop.type || "travel");
    setEditStopStartTime(stop.startTime || "10:00 AM");
    setEditStopDurationHours(stop.durationHours || "1");
    setEditStopReachTime(stop.reachTime || "");
    setEditStopLeaveTime(stop.leaveTime || "");
  };

  const handleSaveEditStop = () => {
    if (editingStopIndex === null || !editStopName.trim()) return;
    const currentStops = parseStops(trip.stopsJson);
    currentStops[editingStopIndex] = {
      name: editStopName.trim(),
      date: editStopDate.trim(),
      type: editStopType,
      startTime: editStopType === "travel" ? editStopStartTime.trim() : "",
      durationHours: editStopDurationHours.trim(),
      reachTime: editStopType === "visit" ? editStopReachTime.trim() : "",
      leaveTime: editStopType === "visit" ? editStopLeaveTime.trim() : ""
    };
    const updatedStops = currentStops;
    saveToCloud({ trip: { ...trip, stopsJson: JSON.stringify(updatedStops) } });
    setEditingStopIndex(null);
  };



  // Poll Actions
  const handleCreatePoll = () => {
    const filteredOptions = pollOptions.filter(o => o.trim() !== "");
    if (!pollQuestion.trim() || filteredOptions.length < 2) return;

    const newPollId = Math.random().toString(36).substr(2, 9);
    const newPollsList = [...polls, {
      id: newPollId,
      tripCode,
      question: pollQuestion.trim(),
      optionsJson: filteredOptions.join("|"),
      creatorName: currentUser.name,
      allowMultiple: pollAllowMultiple
    }];
    
    saveToCloud({ polls: newPollsList });
    setShowPollModal(false);
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollAllowMultiple(false);
  };

  const handleVoteInPoll = (pollId: string, optionSelected: string) => {
    const targetPoll = polls.find(p => p.id === pollId);
    if (!targetPoll) return;

    const isMultiSelect = !!targetPoll.allowMultiple;
    let newVotesList = [...pollVotes];

    if (isMultiSelect) {
      // For multi-select: toggle this specific option
      const existingIndex = pollVotes.findIndex(
        v => v.pollId === pollId && 
             v.voterEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim() && 
             v.optionSelected === optionSelected
      );
      if (existingIndex !== -1) {
        newVotesList.splice(existingIndex, 1);
      } else {
        newVotesList.push({
          pollId,
          voterEmail: currentUser.email,
          optionSelected
        });
      }
    } else {
      // For single-select: standard toggle/switch logic
      const existingIndex = pollVotes.findIndex(
        v => v.pollId === pollId && 
             v.voterEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim()
      );
      if (existingIndex !== -1) {
        const existingVote = pollVotes[existingIndex];
        newVotesList.splice(existingIndex, 1);
        if (existingVote.optionSelected !== optionSelected) {
          newVotesList.push({
            pollId,
            voterEmail: currentUser.email,
            optionSelected
          });
        }
      } else {
        newVotesList.push({
          pollId,
          voterEmail: currentUser.email,
          optionSelected
        });
      }
    }

    saveToCloud({ pollVotes: newVotesList });
  };

  // Expense Actions
  const handleAddExpense = () => {
    const amt = parseFloat(expAmount);
    if (isNaN(amt) || amt <= 0) {
      alert("Please enter a valid amount greater than 0.");
      return;
    }
    if (!expTitle.trim()) {
      alert("Please enter a description for the expense.");
      return;
    }

    const payerEmail = expPaidBy.trim().toLowerCase().trim();
    const payerName = members.find(m => m.email.toLowerCase().trim() === payerEmail)?.name || 
                     (payerEmail === currentUser.email.toLowerCase().trim() ? currentUser.name : payerEmail.split("@")[0]);

    // Determine target emails to split with
    let targetEmails: string[] = [];
    if (splitStrategy === "all") {
      targetEmails = members.map(m => m.email.toLowerCase().trim());
    } else {
      targetEmails = selectedSplitEmails.map(e => e.toLowerCase().trim());
    }

    if (targetEmails.length === 0) {
      alert("Please select at least one member to split the expense with.");
      return;
    }

    // Calculate equal share
    const finalSplits: Record<string, number> = {};
    const share = amt / targetEmails.length;
    const shareRounded = Math.round(share * 100) / 100;
    let sum = 0;
    targetEmails.forEach((email, idx) => {
      if (idx === targetEmails.length - 1) {
        finalSplits[email] = Math.round((amt - sum) * 100) / 100;
      } else {
        finalSplits[email] = shareRounded;
        sum += shareRounded;
      }
    });

    // Package description as JSON
    const descJson = JSON.stringify({
      text: expDesc.trim(),
      splits: finalSplits,
      splitType: "equally"
    });

    const newExpense = {
      id: Date.now(),
      tripCode,
      title: expTitle.trim(),
      amount: amt,
      paidByEmail: payerEmail,
      paidByName: payerName,
      timestamp: Date.now(),
      isApproved: true,
      description: descJson,
      approvalStatus: "Approved",
      category: expCategory,
      day: trip?.currentDay !== undefined ? trip.currentDay : 1
    };

    saveToCloud({ expenses: [...expenses, newExpense] });
    setExpTitle("");
    setExpAmount("");
    setExpDesc("");
    setExpPaidBy(currentUser.email);
    setSplitStrategy("all");
    setSelectedSplitEmails([]);
    setShowAddExpenseModal(false);
  };

  const handleSettleUp = (fromEmail: string, fromName: string, toEmail: string, toName: string, amount: number) => {
    const newExpense = {
      id: Date.now(),
      tripCode,
      title: `Settlement: ${fromName} paid ${toName}`,
      amount: amount,
      paidByEmail: fromEmail,
      paidByName: fromName,
      timestamp: Date.now(),
      isApproved: true,
      description: toEmail, // Store the recipient's email in the description
      approvalStatus: "Approved",
      category: "Settlement",
      day: selectedDayFilter
    };

    saveToCloud({ expenses: [...expenses, newExpense] });
  };

  const handleExpenseApproval = (expenseId: number, approve: boolean) => {
    const updatedExpenses = expenses.map(e => {
      if (e.id === expenseId) {
        return {
          ...e,
          isApproved: approve,
          approvalStatus: approve ? "Approved" : "Rejected"
        };
      }
      return e;
    });
    saveToCloud({ expenses: updatedExpenses });
  };

  const handleDeleteExpense = (expenseId: number) => {
    const confirmed = window.confirm("Are you sure you want to delete this expense? This action cannot be undone.");
    if (!confirmed) return;

    const newExpenses = expenses.filter(e => e.id !== expenseId);
    saveToCloud({ expenses: newExpenses });
  };

  const handleToggleBudgetLock = () => {
    if (!isHost) return;
    saveToCloud({ trip: { ...trip, isBudgetLocked: !trip.isBudgetLocked } });
  };

  const handleUpdateBudgetLimit = (newLimit: number) => {
    if (!isHost || isNaN(newLimit) || newLimit < 0) return;
    saveToCloud({ trip: { ...trip, totalBudget: newLimit } });
  };

  const handleUpdateTotalDays = (newTotal: number) => {
    if (!isHost || isNaN(newTotal) || newTotal < 1) return;
    saveToCloud({ trip: { ...trip, totalDays: newTotal } });
  };

  const handleUpdateCurrentDay = (newDay: number) => {
    if (!isHost || isNaN(newDay) || newDay < 0) return;
    saveToCloud({ trip: { ...trip, currentDay: newDay } });
  };



  const handleSettleDay = () => {
    if (!isHost) return;
    // Generate settlements for the selected day based on memberBalances
    const newExpenses = [...expenses];
    
    // We already have memberBalances calculated for the selectedDayFilter
    // We can just iterate through them to settle debts for this day
    const debtors = Object.values(memberBalances).filter(m => m.net < -0.01).sort((a, b) => a.net - b.net);
    const creditors = Object.values(memberBalances).filter(m => m.net > 0.01).sort((a, b) => b.net - a.net);

    let d = 0;
    let c = 0;
    while (d < debtors.length && c < creditors.length) {
      const debtor = debtors[d];
      const creditor = creditors[c];
      const amount = Math.min(Math.abs(debtor.net), creditor.net);
      
      if (amount > 0.01) {
        newExpenses.push({
          id: Date.now() + Math.random(),
          tripCode,
          title: `[Day ${selectedDayFilter}] Settlement: ${debtor.name} paid ${creditor.name}`,
          amount: Math.round(amount * 100) / 100,
          paidByEmail: debtor.email,
          paidByName: debtor.name,
          timestamp: Date.now(),
          isApproved: true,
          description: creditor.email,
          approvalStatus: "Approved",
          category: "Settlement",
          day: selectedDayFilter
        });
      }

      debtor.net += amount;
      creditor.net -= amount;

      if (Math.abs(debtor.net) < 0.01) d++;
      if (Math.abs(creditor.net) < 0.01) c++;
    }

    const newSettledDays = [...(trip.settledDays || [])];
    if (!newSettledDays.includes(selectedDayFilter)) {
      newSettledDays.push(selectedDayFilter);
    }

    saveToCloud({ expenses: newExpenses, trip: { ...trip, settledDays: newSettledDays } });
  };

  const handleUndoSettleDay = () => {
    if (!isHost) return;
    const newExpenses = expenses.filter(e => !(e.category === "Settlement" && e.day === selectedDayFilter));
    const newSettledDays = (trip.settledDays || []).filter((d: number) => d !== selectedDayFilter);
    saveToCloud({ expenses: newExpenses, trip: { ...trip, settledDays: newSettledDays } });
  };

  const handleUpdateMemberSettlement = (memberEmail: string, hasPaid: boolean, prepaidAmount: number) => {
    if (!isHost) return;
    const updatedMembers = members.map(m => {
      if (m.email.toLowerCase().trim() === memberEmail.toLowerCase().trim()) {
        return {
          ...m,
          hasPaidDues: hasPaid,
          prepaidAmount: isNaN(prepaidAmount) ? 0 : prepaidAmount
        };
      }
      return m;
    });
    saveToCloud({ members: updatedMembers });
  };

  const handleUpdateMemberPermission = (memberEmail: string, field: string, val: boolean) => {
    if (!isHost) return;
    const updatedMembers = members.map(m => {
      if (m.email.toLowerCase().trim() === memberEmail.toLowerCase().trim()) {
        return { ...m, [field]: val };
      }
      return m;
    });
    saveToCloud({ members: updatedMembers });
  };

  // Checklist Actions
  const handleAddChecklistItem = () => {
    if (!newChecklistTitle.trim()) return;
    const newItem = {
      id: Date.now(),
      tripCode,
      title: newChecklistTitle.trim(),
      isCompleted: false,
      addedByEmail: currentUser.email.toLowerCase().trim()
    };
    lastAddedChecklistId.current = newItem.id;
    saveToCloud({ checklistItems: [...checklistItems, newItem] });
    setNewChecklistTitle("");
  };

  const handleToggleChecklistItem = (itemId: number) => {
    const myEmail = currentUser.email.toLowerCase().trim();
    const updatedItems = checklistItems.map(item => {
      if (item.id === itemId) {
        const parts = item.title.split("|ticked:");
        const baseTitle = parts[0];
        const tickedStr = parts[1] || "";
        const tickedEmails = tickedStr.split(",").filter((e: string) => e.trim() !== "").map((e: string) => e.trim().toLowerCase().trim());
        
        const idx = tickedEmails.indexOf(myEmail);
        if (idx !== -1) {
          tickedEmails.splice(idx, 1);
        } else {
          tickedEmails.push(myEmail);
        }
        
        const newTickedStr = tickedEmails.join(",");
        const newTitle = newTickedStr ? `${baseTitle}|ticked:${newTickedStr}` : baseTitle;
        const isCompletedNow = tickedEmails.includes(myEmail);
        
        return { ...item, title: newTitle, isCompleted: isCompletedNow };
      }
      return item;
    });
    saveToCloud({ checklistItems: updatedItems });
  };

  const handleDeleteChecklistItem = (itemId: number) => {
    const updatedItems = checklistItems.filter(item => item.id !== itemId);
    saveToCloud({ checklistItems: updatedItems });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileInput = e.target;
    const files = Array.from(fileInput.files || []);
    if (files.length === 0) return;

    const imageFiles = files.filter(f => f.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      alert("Please select valid image files.");
      return;
    }

    let targetFolder = "";
    if (activeFolder) {
      targetFolder = activeFolder;
    } else {
      if (uploadFolderSelect === "__new__") {
        const trimmedNewName = newFolderName.trim();
        if (!trimmedNewName) {
          alert("Please enter a name for the new folder.");
          return;
        }
        const folderExists = folders.some(f => f.name.toLowerCase().trim() === trimmedNewName.toLowerCase().trim());
        if (folderExists) {
          alert("A folder with this name already exists. Please choose a different name or select it from the dropdown.");
          return;
        }
        targetFolder = trimmedNewName;
      } else {
        if (!uploadFolderSelect) {
          alert("Please select a folder or choose '+ Create New Folder...'");
          return;
        }
        targetFolder = uploadFolderSelect;
      }
    }

    setUploadingImage(true);

    try {
      const folderExists = folders.some(f => f.name.toLowerCase().trim() === targetFolder.toLowerCase().trim());
      if (!folderExists) {
        const newFolderObj = {
          name: targetFolder,
          createdBy: currentUser.email,
          createdByName: currentUser.name,
          timestamp: Date.now()
        };
        const updatedFolders = [...folders, newFolderObj];
        setFolders(updatedFolders);
        await cloudSync.pushMemoryFolders(tripCode, updatedFolders);
      }

      const processFile = (file: File, index: number): Promise<any> => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const img = new window.Image();
            img.onload = () => {
              const canvas = document.createElement("canvas");
              const MAX_WIDTH = 800;
              const MAX_HEIGHT = 800;
              let width = img.width;
              let height = img.height;

              if (width > height) {
                if (width > MAX_WIDTH) {
                  height *= MAX_WIDTH / width;
                  width = MAX_WIDTH;
                }
              } else {
                if (height > MAX_HEIGHT) {
                  width *= MAX_HEIGHT / height;
                  height = MAX_HEIGHT;
                }
              }

              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d");
              ctx?.drawImage(img, 0, 0, width, height);

              const dataUrl = canvas.toDataURL("image/jpeg", 0.7);

              const newMemory = {
                id: Date.now() + index,
                dataUrl,
                title: memoryTitle.trim() ? `${memoryTitle.trim()}${imageFiles.length > 1 ? ` (${index + 1})` : ""}` : "Trip Photo",
                uploadedBy: currentUser.email,
                uploadedByName: currentUser.name,
                timestamp: Date.now()
              };
              resolve(newMemory);
            };
            img.onerror = () => reject(new Error("Failed to load image"));
            img.src = event.target?.result as string;
          };
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.readAsDataURL(file);
        });
      };

      const newMemories = await Promise.all(imageFiles.map((file, index) => processFile(file, index)));

      const currentPhotos = await cloudSync.getFolderMemories(tripCode, targetFolder);
      const updatedPhotos = [...currentPhotos, ...newMemories];
      
      await cloudSync.pushFolderMemories(tripCode, targetFolder, updatedPhotos);
      
      if (activeFolder === targetFolder) {
        setFolderPhotos(updatedPhotos);
      }

      setMemoryTitle("");
      setNewFolderName("");
      setUploadFolderSelect("");
    } catch (err) {
      console.error("Failed to upload photos to folder:", err);
      alert("Photo upload failed. Please try again.");
    } finally {
      setUploadingImage(false);
      fileInput.value = "";
    }
  };

  const handleDeleteMemory = async (memoryId: number) => {
    if (!activeFolder) return;
    const confirmDelete = window.confirm("Are you sure you want to delete this photo?");
    if (!confirmDelete) return;

    const updatedPhotos = folderPhotos.filter(m => m.id !== memoryId);
    setFolderPhotos(updatedPhotos);
    await cloudSync.pushFolderMemories(tripCode, activeFolder, updatedPhotos);
  };

  const handleDeleteFolder = async (folderName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmDelete = window.confirm(`Are you sure you want to delete the folder "${folderName}" and all photos inside it?`);
    if (!confirmDelete) return;

    const updatedFolders = folders.filter(f => f.name !== folderName);
    setFolders(updatedFolders);
    await cloudSync.pushMemoryFolders(tripCode, updatedFolders);

    try {
      await cloudSync.deleteFolderMemories(tripCode, folderName);
    } catch (err) {
      console.error("Failed to delete folder photos:", err);
    }

    if (activeFolder === folderName) {
      setActiveFolder(null);
    }
  };

  const BINGO_CHALLENGES = [
    // Funny Individual Challenges
    "Make 3 strangers laugh 😂",
    "Get a compliment from a stranger 😎",
    "Speak in a fake accent for 20 minutes 🗣️",
    "Convince someone you’re a travel vlogger 📹",
    "Wear sunglasses indoors for 1 hour 🕶️",
    "Introduce yourself with a fake profession all day 🕴️",
    
    // Confidence Challenges
    "Ask someone for a random recommendation nearby 🗺️",
    "Sing one line of a song in public 🎤",
    "Ask a stranger to rate your friend’s outfit 👗",
    "Give a motivational speech to your group 📣",
    "Take a solo cinematic walking video 🎬",
    
    // Food Challenges
    "Eat the spiciest thing available 🌶️",
    "Order the weirdest item on the menu 🦑",
    "Finish food without drinking water 🏜️",
    "Buy snacks for everyone under a budget 🍫",
    "Try a food you never had before 🍽️",
    
    // Photography Challenges
    "Take the best candid photo 📸",
    "Capture a 'main character' shot ✨",
    "Find and photograph the weirdest object 👽",
    "Take a picture with something matching your shirt color 👕",
    "Recreate a famous pose 🗽",
    
    // Social Media Challenges
    "Make a 15-second reel 📱",
    "Post the funniest caption 🤣",
    "Let the group choose your story text 📖",
    "Use only emojis in chats for 30 minutes 💬",
    "Change your profile picture to the funniest trip photo 🖼️",
    
    // Random Chaos Challenges
    "Act like a bodyguard for a friend 🕴️",
    "Narrate everything dramatically for 10 minutes 🎭",
    "Pretend you are lost even when you know the route 🧭",
    "Talk like a robot for 15 minutes 🤖",
    "Start clapping randomly and see who joins 👏",
    
    // Smart Challenges
    "Navigate without maps 🗺️",
    "Keep track of total trip expenses 💰",
    "Remember everyone’s orders without writing 🧠",
    "Find the cheapest useful item 🛒",
    "Negotiate a discount successfully 🤝",
    
    // Extreme but Safe Challenges
    "No phone for 2 hours 📵",
    "No sitting during a stop 🧍",
    "No saying 'bro' or a common word 🚫",
    "Carry everyone’s bags for 15 minutes 🎒",
    "Stay completely silent for 30 minutes 🤫",
    
    // Punishment Ideas
    "Buy ice cream for everyone 🍦",
    "Dance for 20 seconds 💃",
    "Tell an embarrassing story 😳",
    "Do 10 pushups in public 💪",
    "Speak only in questions for 10 minutes ❓"
  ];

  const handleSpinChallenge = async () => {
    if (!isHost) return;
    if (members.length === 0) {
      alert("No members found in this trip to assign a challenge to!");
      return;
    }

    const randomChallengeText = BINGO_CHALLENGES[Math.floor(Math.random() * BINGO_CHALLENGES.length)];
    let targetMember = members[Math.floor(Math.random() * members.length)];
    if (targetBingoMember !== "random") {
      const found = members.find(m => m.email === targetBingoMember);
      if (found) targetMember = found;
    }
    
    const newChallenge = {
      id: Date.now(),
      text: randomChallengeText,
      memberEmail: targetMember.email.toLowerCase().trim(),
      memberName: targetMember.name || targetMember.email.split("@")[0],
      status: "Active"
    };

    const updatedState = {
      activeChallenge: newChallenge,
      history: bingoState?.history || []
    };

    setBingoState(updatedState);
    await cloudSync.pushBingoState(tripCode, updatedState);
  };

  const handleDownloadBingo = async (item: any, idx: number) => {
    const cardElement = document.getElementById(`bingo-card-${item.id || idx}`);
    if (!cardElement) return;

    try {
      const wrapper = document.createElement("div");
      wrapper.style.position = "absolute";
      wrapper.style.left = "-9999px";
      wrapper.style.top = "-9999px";
      wrapper.style.background = "#0f172a"; 
      wrapper.style.padding = "40px";
      document.body.appendChild(wrapper);

      const clone = cardElement.cloneNode(true) as HTMLElement;
      
      clone.style.transform = "none";
      clone.style.boxShadow = "0 10px 40px rgba(0,0,0,0.5)";
      clone.style.margin = "0";
      clone.style.width = "340px";
      
      const downloadBtn = clone.querySelector('.bingo-download-btn') as HTMLElement;
      if (downloadBtn) downloadBtn.style.display = "none";

      const branding = clone.querySelector('.bingo-branding') as HTMLElement;
      if (branding) {
        branding.style.display = "flex";
      }

      wrapper.appendChild(clone);

      await new Promise(r => setTimeout(r, 100));

      const canvas = await html2canvas(wrapper, { 
        scale: 2, 
        useCORS: true,
        backgroundColor: "#0f172a" 
      });

      document.body.removeChild(wrapper);

      const imgData = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = imgData;
      link.download = `TripSync_Bingo_${item.memberName}.png`;
      link.click();
    } catch (err) {
      console.error("Failed to generate bingo image", err);
      alert("Failed to download image. Please try again.");
    }
  };

  const handleSkipChallenge = async () => {
    if (!isHost) return;
    const confirmSkip = window.confirm("Are you sure you want to skip/cancel this challenge?");
    if (!confirmSkip) return;

    const updatedState = {
      activeChallenge: null,
      history: bingoState?.history || []
    };

    setBingoState(updatedState);
    await cloudSync.pushBingoState(tripCode, updatedState);
  };

  const handleUploadBingoPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileInput = e.target;
    const file = fileInput.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      return;
    }

    if (!bingoState?.activeChallenge) return;

    setUploadingBingoImage(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);

          const dataUrl = canvas.toDataURL("image/jpeg", 0.7);

          const completedItem = {
            id: bingoState.activeChallenge.id,
            text: bingoState.activeChallenge.text,
            memberName: bingoState.activeChallenge.memberName,
            memberEmail: bingoState.activeChallenge.memberEmail,
            photoUrl: dataUrl,
            timestamp: Date.now()
          };

          const updatedHistory = [completedItem, ...(bingoState.history || [])];
          
          const completedChallenge = {
            ...bingoState.activeChallenge,
            status: "Completed",
            photoUrl: dataUrl,
            timestamp: Date.now()
          };

          const updatedState = {
            activeChallenge: completedChallenge,
            history: updatedHistory
          };

          setBingoState(updatedState);
          await cloudSync.pushBingoState(tripCode, updatedState);
        } catch (err) {
          console.error("Failed to upload Bingo photo:", err);
          alert("Photo upload failed. Please try again.");
        } finally {
          setUploadingBingoImage(false);
          fileInput.value = "";
        }
      };

      img.onerror = () => {
        alert("Failed to load image file.");
        setUploadingBingoImage(false);
        fileInput.value = "";
      };

      img.src = event.target?.result as string;
    };

    reader.onerror = () => {
      alert("Failed to read image file.");
      setUploadingBingoImage(false);
      fileInput.value = "";
    };

    reader.readAsDataURL(file);
  };

  // Calculate shared budget totals
  const approvedExpenses = expenses.filter(e => e.day === selectedDayFilter);
  const totalSpent = approvedExpenses
    .filter(e => e.category !== "Settlement")
    .reduce((sum, e) => sum + e.amount, 0);
  const budgetPercentage = trip.totalBudget > 0 ? Math.round((totalSpent / trip.totalBudget) * 100) : 0;
  
  const globalTotalSpent = expenses.filter(e => e.category !== "Settlement").reduce((sum, e) => sum + e.amount, 0);
  const globalBudgetPercentage = trip.totalBudget > 0 ? Math.round((globalTotalSpent / trip.totalBudget) * 100) : 0;
  const globalPaidByMe = expenses.filter(e => e.category !== "Settlement" && e.paidByEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim()).reduce((sum, e) => sum + e.amount, 0);

  // ==========================================
  // SPLITWISE STYLE BALANCES & DEBT SIMPLIFIER
  // ==========================================
  
  interface SimplifiedDebt {
    fromEmail: string;
    fromName: string;
    toEmail: string;
    toName: string;
    amount: number;
  }

  const calculateBalancesAndDebts = (expenseList: any[]) => {
    const balances: Record<string, { email: string; name: string; paid: number; owed: number; net: number }> = {};
    const pairwise: Record<string, Record<string, number>> = {};
    
    const initBalance = (email: string, name?: string) => {
      const eLower = email.toLowerCase().trim();
      if (!balances[eLower]) {
        balances[eLower] = {
          email: email,
          name: name || email.split("@")[0],
          paid: 0,
          owed: 0,
          net: 0
        };
        pairwise[eLower] = {};
      }
      return eLower;
    };

    members.forEach(m => initBalance(m.email, m.name));

    const localUsersJson = safeStorage.getItem("tripsync_users");
    const localUsersList = localUsersJson ? JSON.parse(localUsersJson) : [];
    
    members.forEach(m => {
      const emailLower = m.email.toLowerCase().trim();
      const foundUser = localUsersList.find((u: any) => u.email.toLowerCase().trim() === emailLower);
      if (foundUser) {
        balances[emailLower].name = foundUser.name;
      } else if (emailLower === currentUser.email.toLowerCase().trim()) {
        balances[emailLower].name = currentUser.name;
      } else if (m.name) {
        balances[emailLower].name = m.name;
      }
    });

    expenseList.forEach(exp => {
      const amt = exp.amount;
      const payerLower = initBalance(exp.paidByEmail, exp.paidByName);
      
      if (exp.category === "Settlement") {
        const recipient = (typeof exp.description === 'string' ? exp.description : "").toLowerCase().trim();
        const recipientLower = initBalance(recipient);
        
        balances[payerLower].paid += amt;
        balances[payerLower].net += amt;
        
        balances[recipientLower].paid -= amt;
        balances[recipientLower].net -= amt;

        // Payer settles debt to Recipient. Payer's debt to Recipient goes DOWN.
        pairwise[payerLower][recipientLower] = (pairwise[payerLower][recipientLower] || 0) - amt;
      } else {
        balances[payerLower].paid += amt;
        
        // Parse custom splits if present in description JSON
        let customSplits: Record<string, number> | null = null;
        if (exp.description && typeof exp.description === "string" && exp.description.trim().startsWith("{")) {
          try {
            const parsed = JSON.parse(exp.description);
            if (parsed && typeof parsed === "object" && parsed.splits) {
              customSplits = {};
              for (const k of Object.keys(parsed.splits)) {
                customSplits[k.toLowerCase().trim()] = parsed.splits[k];
              }
            }
          } catch (e) {
            // ignore parsing errors
          }
        }
        
        if (customSplits) {
          Object.keys(customSplits).forEach(k => {
            const splitLower = initBalance(k);
            balances[splitLower].owed += customSplits![k];
            if (splitLower !== payerLower) {
              pairwise[splitLower][payerLower] = (pairwise[splitLower][payerLower] || 0) + customSplits![k];
            }
          });
        } else {
          const share = amt / (members.length || 1);
          members.forEach(m => {
            const memEmail = initBalance(m.email, m.name);
            balances[memEmail].owed += share;
            if (memEmail !== payerLower) {
              pairwise[memEmail][payerLower] = (pairwise[memEmail][payerLower] || 0) + share;
            }
          });
        }
      }
    });

    Object.keys(balances).forEach(email => {
      const mb = balances[email];
      if (mb.owed !== 0 || mb.paid !== 0) {
        mb.net = mb.paid - mb.owed;
      }
    });

    const sDebts: SimplifiedDebt[] = [];
    const processed = new Set<string>();
    
    Object.keys(pairwise).forEach(debtor => {
       Object.keys(pairwise[debtor]).forEach(creditor => {
          if (debtor !== creditor) {
             const pairKey1 = `${debtor}-${creditor}`;
             const pairKey2 = `${creditor}-${debtor}`;
             if (!processed.has(pairKey1) && !processed.has(pairKey2)) {
                let dToC = pairwise[debtor][creditor] || 0;
                let cToD = pairwise[creditor] ? (pairwise[creditor][debtor] || 0) : 0;
                
                const net = dToC - cToD;
                if (net > 0.01) {
                   sDebts.push({
                      fromEmail: debtor,
                      fromName: balances[debtor].name,
                      toEmail: creditor,
                      toName: balances[creditor].name,
                      amount: Math.round(net * 100) / 100
                   });
                } else if (net < -0.01) {
                   sDebts.push({
                      fromEmail: creditor,
                      fromName: balances[creditor].name,
                      toEmail: debtor,
                      toName: balances[debtor].name,
                      amount: Math.round(Math.abs(net) * 100) / 100
                   });
                }
                processed.add(pairKey1);
                processed.add(pairKey2);
             }
          }
       });
    });

    return { balances, sDebts };
  };

  // Daily balances (used for daily settlement logic)
  const { balances: memberBalances } = calculateBalancesAndDebts(approvedExpenses);
  
  // Global balances (used for "Live" total share and debts across the entire trip)
  const { balances: globalMemberBalances, sDebts: simplifiedDebts } = calculateBalancesAndDebts(expenses);

  // Temporarily reference variables to satisfy compiler checks during redesign
  const _unusedRef = {
    Lock, Unlock, DollarSign, Trash2, Clock, Shield, Calendar,
    setExpPaidBy, handleAddExpense, handleSettleUp, handleExpenseApproval,
    handleDeleteExpense, handleToggleBudgetLock, handleUpdateBudgetLimit,
    handleUpdateMemberSettlement, budgetPercentage, canModifyExpenses,
    isEditingInfo, setIsEditingInfo, editName, setEditName, editDest, setEditDest,
    editDate, setEditDate, handleUpdateTripInfo, handleUpdateMemberPermission,
    localTotalDays, localCurrentDay, handleUpdateTotalDays, handleUpdateCurrentDay,
    handleSettleDay, handleUndoSettleDay, globalBudgetPercentage, globalPaidByMe
  };
  if (Math.random() < 0) console.log(_unusedRef); // dead-code reference to fully satisfy compiler

  return (
    <div className="room-container">

      {/* ANNOUNCEMENT TOAST */}
      {activeToast && (
        <div style={{
          position: "fixed",
          top: "20px",
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 9999,
          background: "rgba(168, 85, 247, 0.15)",
          backdropFilter: "blur(12px)",
          border: "1px solid rgba(168, 85, 247, 0.4)",
          borderRadius: "12px",
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          gap: "16px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(168, 85, 247, 0.2)",
          minWidth: "300px",
          maxWidth: "90vw",
          animation: "slideDown 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards"
        }}>
          <div style={{
            background: "rgba(168, 85, 247, 0.2)",
            borderRadius: "50%",
            width: "40px",
            height: "40px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <Megaphone size={20} color="#c084fc" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: "0.75rem", textTransform: "uppercase", fontWeight: 800, color: "#c084fc", letterSpacing: "0.05em", marginBottom: "4px" }}>
              Announcement from {activeToast.senderName}
            </div>
            <div style={{ fontSize: "0.95rem", color: "white", lineHeight: 1.4 }}>
              {activeToast.message.split(/(https?:\/\/[^\s]+)/g).map((part, i) => 
                part.match(/(https?:\/\/[^\s]+)/) ? (
                  <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{ color: "#00f0ff", textDecoration: "underline", wordBreak: "break-all" }}>
                    {part}
                  </a>
                ) : (
                  <span key={i}>{part}</span>
                )
              )}
            </div>
          </div>
          <button 
            onClick={() => setActiveToast(null)}
            style={{
              background: "none",
              border: "none",
              color: "#94a3b8",
              cursor: "pointer",
              padding: "4px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ANNOUNCEMENT MODAL */}
      {showAnnouncementModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2><Megaphone size={20} style={{ color: "#c084fc", marginRight: "8px" }} /> Send Announcement</h2>
              <button onClick={() => setShowAnnouncementModal(false)} className="close-btn"><X size={20} /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: "var(--text-secondary)", marginBottom: "15px", fontSize: "0.9rem" }}>
                Broadcast a prominent alert to everyone currently looking at the trip.
              </p>
              <textarea 
                className="input-field"
                placeholder="Type your announcement here..."
                value={announcementMessage}
                onChange={(e) => setAnnouncementMessage(e.target.value)}
                rows={4}
                autoFocus
              />
              <button 
                className="btn btn-primary"
                onClick={handleSendAnnouncement}
                disabled={!announcementMessage.trim()}
                style={{ width: "100%", marginTop: "15px", background: "linear-gradient(135deg, #a855f7, #ec4899)" }}
              >
                Broadcast Now
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* MOBILE HEADER */}
      <div className="mobile-header">
        <button onClick={onBack} className="mobile-back-btn">
          <ArrowLeft size={18} />
        </button>
        <div className="mobile-title-container">
          <h1 className="mobile-title">{trip.name}</h1>
          <span className="mobile-subtitle">{trip.destination}</span>
        </div>

      </div>

      {/* SIDEBAR TABS */}
      <div className="glass-panel room-sidebar">
        {/* Top items */}
        <div className="room-sidebar-top">
          {/* Back button */}
          <button 
            onClick={onBack} 
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              background: "none",
              border: "none",
              color: "#00f0ff",
              fontSize: "0.95rem",
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit"
            }}
          >
            <ArrowLeft size={16} />
            <span>Dashboard</span>
          </button>

          {/* Trip Info mini panel */}
          <div style={{ borderBottom: "1px solid var(--border-glass)", paddingBottom: "15px" }}>
            <h3 style={{ fontSize: "1.2rem", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {trip.name}
            </h3>
            <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "4px", marginTop: "4px" }}>
              <MapPin size={12} /> {trip.destination}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "10px", flexWrap: "wrap" }}>
              <div style={{
                fontFamily: "monospace",
                fontSize: "0.8rem",
                fontWeight: 700,
                background: "rgba(0, 240, 255, 0.08)",
                border: "1px solid rgba(0, 240, 255, 0.25)",
                color: "#00f0ff",
                padding: "2px 8px",
                borderRadius: "5px"
              }}>
                CODE: {tripCode}
              </div>
              {currentUser.email === trip.host && (
                <button 
                  onClick={() => setShowAnnouncementModal(true)}
                  style={{
                    background: "rgba(168, 85, 247, 0.15)",
                    border: "1px solid rgba(168, 85, 247, 0.3)",
                    color: "#c084fc",
                    padding: "4px 8px",
                    borderRadius: "5px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    cursor: "pointer",
                    textTransform: "uppercase"
                  }}
                  title="Send Live Announcement"
                >
                  <Megaphone size={12} /> Announce
                </button>
              )}
            </div>
          </div>

          {/* Trip Stage Control Panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" }}>
              Trip Stage
            </span>
            <span className={`badge ${
              trip.status === "Completed" ? "badge-completed" : 
              trip.status === "Started" ? "badge-started" : 
              "badge-planning"
            }`} style={{ alignSelf: "flex-start", fontSize: "0.78rem" }}>
              {trip.status === "Started" ? "IN TRIP" : trip.status.toUpperCase()}
            </span>
          </div>

          {/* Nav Links */}
          <nav className="room-nav">
            <button 
              className={`btn ${activeTab === "route" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("route")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <Navigation size={18} />
              <span>Route & Stops</span>
            </button>
            <button 
              className={`btn ${activeTab === "polls" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("polls")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <BarChart3 size={18} />
              <span>Planning Polls</span>
            </button>
            <button 
              className={`btn ${activeTab === "expenses" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("expenses")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <PiggyBank size={18} />
              <span>Expenses Ledger</span>
            </button>
            <button 
              className={`btn ${activeTab === "checklist" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("checklist")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <ListTodo size={18} />
              <span>Shared Checklist</span>
            </button>
            <button 
              className={`btn ${activeTab === "members" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("members")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <Users size={18} />
              <span>Trip Members ({members.length})</span>
            </button>

            <button 
              className={`btn ${activeTab === "memories" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("memories")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <Image size={18} />
              <span>Share Memories</span>
            </button>
            <button 
              className={`btn ${activeTab === "bingo" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setActiveTab("bingo")}
              style={{ justifyContent: "flex-start", padding: "12px 16px" }}
            >
              <Trophy size={18} />
              <span>Trip Bingo</span>
            </button>
            {isHost && (
              <button 
                className={`btn ${activeTab === "host" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setActiveTab("host")}
                style={{ justifyContent: "flex-start", padding: "12px 16px" }}
              >
                <Shield size={18} style={{ color: activeTab === "host" ? "white" : "var(--cyan)" }} />
                <span style={{ color: activeTab === "host" ? "white" : "var(--cyan)" }}>Host Control Panel</span>
              </button>
            )}
          </nav>
        </div>

        {/* Sync Indicator footer */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--text-muted)", fontSize: "0.8rem" }}>
          {syncing ? (
            <>
              <Loader2 size={12} style={{ animation: "spin 1s linear infinite" }} />
              <span>Syncing database...</span>
            </>
          ) : (
            <>
              <Check size={12} style={{ color: "var(--success)" }} />
              <span>Database Synced</span>
            </>
          )}
        </div>
      </div>

      {/* WORKSPACE AREA */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", background: "rgba(5, 3, 10, 0.35)", overflowY: "auto" }}>
        
        {/* MAIN CONTENT AREA */}
        <div className="room-content">

          {/* ========================================== */}
          {/* OVERVIEW & ROUTE MODULE */}
          {/* ========================================== */}
          {activeTab === "host" && isHost && (
            <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Host Control Panel</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    Manage the trip stage and broadcast live announcements to members.
                  </p>
                </div>
                <Shield size={36} color="var(--cyan)" />
              </div>

              {/* Stage Transition Control */}
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "white" }}>Trip Stage Transition</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  Change the stage of the trip to reflect current status. When "In Trip", special live features are unlocked.
                </p>
                <div style={{ display: "flex", gap: "15px", flexWrap: "wrap", marginTop: "10px" }}>
                  <button 
                    className="btn" 
                    style={{ 
                      padding: "12px 24px", 
                      fontSize: "1rem",
                      background: trip.status === "Planning" ? "var(--primary-color)" : "rgba(37, 99, 235, 0.1)",
                      color: trip.status === "Planning" ? "white" : "var(--primary-color)",
                      border: `1px solid ${trip.status === "Planning" ? "transparent" : "var(--primary-color)"}`,
                      fontWeight: trip.status === "Planning" ? 700 : 500,
                      cursor: "pointer",
                      borderRadius: "8px"
                    }}
                    onClick={() => handleUpdateTripStatus("Planning")}
                  >
                    <Clock size={16} style={{ marginRight: "8px" }} />
                    Planning
                  </button>
                  <button 
                    className="btn" 
                    style={{ 
                      padding: "12px 24px", 
                      fontSize: "1rem",
                      background: trip.status === "Started" ? "var(--success)" : "rgba(16, 185, 129, 0.1)",
                      color: trip.status === "Started" ? "white" : "var(--success)",
                      border: `1px solid ${trip.status === "Started" ? "transparent" : "var(--success)"}`,
                      fontWeight: trip.status === "Started" ? 700 : 500,
                      cursor: "pointer",
                      borderRadius: "8px"
                    }}
                    onClick={() => handleUpdateTripStatus("Started")}
                  >
                    <Navigation size={16} style={{ marginRight: "8px" }} />
                    In Trip
                  </button>
                  <button 
                    className="btn" 
                    style={{ 
                      padding: "12px 24px", 
                      fontSize: "1rem",
                      background: trip.status === "Completed" ? "var(--text-muted)" : "rgba(148, 163, 184, 0.1)",
                      color: trip.status === "Completed" ? "white" : "var(--text-muted)",
                      border: `1px solid ${trip.status === "Completed" ? "transparent" : "var(--text-muted)"}`,
                      fontWeight: trip.status === "Completed" ? 700 : 500,
                      cursor: "pointer",
                      borderRadius: "8px"
                    }}
                    onClick={() => handleUpdateTripStatus("Completed")}
                  >
                    <Check size={16} style={{ marginRight: "8px" }} />
                    Completed
                  </button>
                </div>
              </div>

              {/* Live Announcements */}
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--cyan)" }}>Live Announcements</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  Broadcast your current stop progress dynamically. This works only while you are "In Trip". All members will receive a live notification in the chat.
                </p>
                
                {trip.status === "Started" ? (
                  <div style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "10px" }}>
                    <select 
                      className="input-field"
                      style={{ padding: "12px", flex: 1, background: "rgba(0,0,0,0.3)", fontSize: "1rem", borderRadius: "8px" }}
                      value={selectedAnnounceStop}
                      onChange={(e) => setSelectedAnnounceStop(e.target.value === "" ? "" : Number(e.target.value))}
                    >
                      <option value="">Select a stop to announce...</option>
                      {parseStops(trip.stopsJson).map((s, idx) => (
                        <option key={idx} value={idx}>{s.type === 'travel' ? '🚗' : '📍'} {s.name}</option>
                      ))}
                    </select>
                    <button 
                      className="btn btn-cyan" 
                      style={{ padding: "12px 24px", fontSize: "1rem", borderRadius: "8px", fontWeight: "bold" }}
                      disabled={selectedAnnounceStop === ""}
                      onClick={handleBroadcastStop}
                    >
                      <Send size={16} style={{ marginRight: "8px" }} />
                      Broadcast Update
                    </button>
                  </div>
                ) : (
                  <div style={{ padding: "15px", background: "rgba(255, 255, 255, 0.05)", borderRadius: "8px", color: "var(--text-muted)", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "8px" }}>
                    <Lock size={16} />
                    Transition the trip to "In Trip" to enable Live Announcements.
                  </div>
                )}
              </div>

            </div>
          )}

          {activeTab === "members" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Trip Members</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    View all active travel members in this planning room.
                  </p>
                </div>
                <Users size={36} color="var(--accent-purple)" />
              </div>

              {/* Members List & Permissions Card */}
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "white" }}>Members Directory</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  {isHost 
                    ? "Manage individual member permissions, remove members, or transfer Host privileges." 
                    : "View member roles and active trip permissions."}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                  {members.map(member => {
                    const isHostMember = member.email.toLowerCase().trim() === trip.creatorEmail.toLowerCase().trim();
                    return (
                      <div key={member.email} style={{ padding: "15px", background: "rgba(255,255,255,0.02)", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "12px", border: "1px solid var(--border-glass)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <span style={{ fontWeight: "bold", fontSize: "1rem", color: "white" }}>{member.name || member.email}</span>
                            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{member.email}</span>
                            {isHostMember && <span style={{ background: "rgba(250, 204, 21, 0.2)", color: "#FACC15", padding: "2px 6px", borderRadius: "4px", fontSize: "0.7rem", fontWeight: "bold" }}>Host</span>}
                          </div>
                          {!isHostMember && (
                            <div style={{ display: "flex", gap: "8px" }}>
                              {isHost && (
                                <button 
                                  onClick={() => handleChangeHost(member.email)}
                                  style={{ background: "rgba(0, 240, 255, 0.1)", border: "1px solid rgba(0, 240, 255, 0.25)", color: "#00f0ff", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderRadius: "6px" }}
                                  title="Transfer Host Privileges"
                                >
                                  <span style={{ fontSize: "0.8rem", fontWeight: "bold" }}>👑 Make Host</span>
                                </button>
                              )}
                              {isHost && (
                                <button 
                                  onClick={() => handleDeleteMember(member.email)}
                                  style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "#ef4444", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderRadius: "6px" }}
                                >
                                  <Trash2 size={16} />
                                  <span style={{ fontSize: "0.8rem", fontWeight: "bold" }}>Remove</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        
                        {isHost && !isHostMember && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
                            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                              <input 
                                type="checkbox" 
                                checked={member.canAddStops || false} 
                                onChange={() => handleTogglePermission(member.email, 'canAddStops')} 
                                style={{ cursor: "pointer", accentColor: "var(--accent-purple)", width: "16px", height: "16px" }}
                              />
                              Edit Route
                            </label>

                            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                              <input 
                                type="checkbox" 
                                checked={member.canPlayBingo || member.canManageChecklist || false} 
                                onChange={() => handleTogglePermission(member.email, 'canPlayBingo')} 
                                style={{ cursor: "pointer", accentColor: "var(--accent-cyan)", width: "16px", height: "16px" }}
                              />
                              Trip Bingo
                            </label>
                          </div>
                        )}
                        {isHost && isHostMember && (
                          <div style={{ fontSize: "0.85rem", color: "var(--success)", fontStyle: "italic" }}>
                            Full administration rights automatic as Host.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Developer Control Panel */}
              {isDeveloper && (
                <div className="card" style={{ display: "flex", flexDirection: "column", gap: "15px", border: "1px solid #ff007f", background: "rgba(255, 0, 127, 0.05)" }}>
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#ff007f", display: "flex", alignItems: "center", gap: "8px" }}>
                    <Shield size={18} />
                    Developer Settings
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                    Set a popup image that will automatically appear for all users when the trip stage changes to "In Trip".
                  </p>
                  <label className="btn btn-secondary" style={{ width: "fit-content", cursor: "pointer" }}>
                    {uploadingDevImage ? "Uploading..." : "Upload Popup Image"}
                    <input 
                      type="file" 
                      accept="image/*" 
                      style={{ display: "none" }} 
                      onChange={handleUploadDevImage}
                      disabled={uploadingDevImage}
                    />
                  </label>
                  {trip.developerPopupImage && (
                    <div style={{ marginTop: "10px" }}>
                      <p style={{ color: "var(--success)", fontSize: "0.85rem", marginBottom: "8px" }}>✓ Image currently set:</p>
                      <img src={trip.developerPopupImage} alt="Developer Popup" style={{ maxWidth: "200px", borderRadius: "8px", border: "1px solid var(--border-glass)" }} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ========================================== */}
          {/* OVERVIEW & ROUTE MODULE */}
          {/* ========================================== */}
          {activeTab === "route" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              {/* Route tab header */}
              <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Trip Itinerary & Stops</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    Plan and organize your route milestones and stops.
                  </p>
                </div>
                {canModifyExpenses && (
                  <button 
                    className="btn btn-primary" 
                    style={{ width: "100%", padding: "12px", display: "flex", justifyContent: "center", alignItems: "center", gap: "8px", fontSize: "1.1rem" }}
                    onClick={() => setShowAddExpenseModal(true)}
                  >
                    <DollarSign size={18} />
                    <span>Add Expense Directly From Here</span>
                  </button>
                )}
              </div>

              {/* Itinerary content body */}
              <div className="itinerary-grid" style={{ gridTemplateColumns: canModifyRoute ? undefined : "1fr" }}>
                
                {/* Timeline display column */}
                <div className="glass-panel" style={{ padding: "30px" }}>
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", color: "#00f0ff", display: "flex", alignItems: "center", gap: "8px" }}>
                    <Navigation size={18} />
                    <span>Travel Route Timeline</span>
                  </h3>

                  {parseStops(trip.stopsJson).length === 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 0", gap: "15px", color: "var(--text-muted)" }}>
                      <MapPin size={40} style={{ opacity: 0.5 }} />
                      <p style={{ fontSize: "0.95rem" }}>No stops added to this itinerary yet.</p>
                      {canModifyRoute && <p style={{ fontSize: "0.85rem" }}>Use the panel on the right to start adding stops!</p>}
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
                      {parseStops(trip.stopsJson).map((stop, originalIndex, arr) => {
                        const isEditing = editingStopIndex === originalIndex;
                        const showDateDivider = originalIndex === 0 || stop.date !== arr[originalIndex - 1].date;
                        const isFirstOfDay = showDateDivider;
                        const isLastOfDay = originalIndex === arr.length - 1 || stop.date !== arr[originalIndex + 1].date;

                        return (
                          <div key={originalIndex} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                            {/* Date Divider Label */}
                            {showDateDivider && (
                              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: originalIndex > 0 ? "15px" : "0" }}>
                                <span className="badge badge-planning" style={{ background: "rgba(168, 85, 247, 0.15)", color: "var(--accent-purple)", borderColor: "rgba(168, 85, 247, 0.25)", fontSize: "0.8rem", fontWeight: 700 }}>
                                  {stop.date.toUpperCase()}
                                </span>
                                <div style={{ flex: 1, height: "1px", background: "rgba(255,255,255,0.06)" }}></div>
                              </div>
                            )}

                            {/* Date Stops Timeline */}
                            <div style={{ display: "flex", flexDirection: "column", paddingLeft: "10px" }}>
                              <div style={{ display: "flex", gap: "15px", minHeight: "65px" }}>
                                {/* Timeline Graphics Column */}
                                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "24px" }}>
                                  <div style={{ width: "2px", height: "15px", background: isFirstOfDay ? "transparent" : "rgba(255,255,255,0.15)" }}></div>
                                  <div style={{
                                    width: "12px",
                                    height: "12px",
                                    borderRadius: "50%",
                                    background: stop.type === "visit" ? "var(--accent-purple)" : "var(--accent-cyan)",
                                    boxShadow: stop.type === "visit" ? "0 0 10px var(--accent-purple)" : "0 0 10px var(--accent-cyan)",
                                    margin: "4px 0"
                                  }}></div>
                                  <div style={{ width: "2px", flex: 1, background: isLastOfDay ? "transparent" : "rgba(255,255,255,0.15)" }}></div>
                                </div>

                                {/* Time tag on the left */}
                                <div style={{ width: "85px", paddingTop: "2px", fontSize: "0.85rem", color: stop.type === "visit" ? "var(--accent-purple)" : "var(--accent-cyan)", fontWeight: 700 }}>
                                  {stop.type === "visit" ? (stop.reachTime || stop.startTime || "Anytime") : (stop.startTime || "Anytime")}
                                </div>

                                {/* Stop Card */}
                                <div style={{ flex: 1, paddingBottom: "15px" }}>
                                  {isEditing ? (
                                    <div className="glass-panel" style={{ padding: "15px", display: "flex", flexDirection: "column", gap: "12px", border: "1px solid var(--accent-cyan)" }}>
                                      {/* Stop Type Selector */}
                                      <div style={{ display: "flex", gap: "10px" }}>
                                        <button 
                                          className={`btn ${editStopType === "travel" ? "btn-cyan" : "btn-secondary"}`}
                                          style={{ padding: "4px 10px", fontSize: "0.75rem", flex: 1 }}
                                          onClick={() => setEditStopType("travel")}
                                        >
                                          Travel
                                        </button>
                                        <button 
                                          className={`btn ${editStopType === "visit" ? "btn-purple" : "btn-secondary"}`}
                                          style={{ padding: "4px 10px", fontSize: "0.75rem", flex: 1, background: editStopType === "visit" ? "var(--accent-purple)" : "", borderColor: editStopType === "visit" ? "var(--accent-purple)" : "", color: editStopType === "visit" ? "white" : "" }}
                                          onClick={() => setEditStopType("visit")}
                                        >
                                          Visit
                                        </button>
                                      </div>

                                      <div className="input-group" style={{ marginBottom: 0 }}>
                                        <label className="input-label" style={{ fontSize: "0.75rem" }}>Stop Location Name</label>
                                        <input 
                                          type="text" 
                                          className="input-field" 
                                          style={{ padding: "8px 12px" }}
                                          value={editStopName} 
                                          onChange={(e) => setEditStopName(e.target.value)} 
                                        />
                                      </div>

                                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                                        <div className="input-group" style={{ marginBottom: 0 }}>
                                          <label className="input-label" style={{ fontSize: "0.75rem" }}>Date / Day</label>
                                          <input 
                                            type="text" 
                                            className="input-field" 
                                            style={{ padding: "8px 12px" }}
                                            value={editStopDate} 
                                            onChange={(e) => setEditStopDate(e.target.value)}
                                          />
                                        </div>
                                        
                                        {editStopType === "travel" ? (
                                          <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label" style={{ fontSize: "0.75rem" }}>Start Time</label>
                                            <input 
                                              type="text" 
                                              placeholder="e.g. 10:00 AM (optional)"
                                              className="input-field" 
                                              style={{ padding: "8px 12px" }}
                                              value={editStopStartTime} 
                                              onChange={(e) => setEditStopStartTime(e.target.value)} 
                                            />
                                          </div>
                                        ) : (
                                          <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label" style={{ fontSize: "0.75rem" }}>Reach Time</label>
                                            <input 
                                              type="text" 
                                              placeholder="e.g. 11:30 AM (optional)"
                                              className="input-field" 
                                              style={{ padding: "8px 12px" }}
                                              value={editStopReachTime} 
                                              onChange={(e) => setEditStopReachTime(e.target.value)} 
                                            />
                                          </div>
                                        )}
                                      </div>

                                      {editStopType === "travel" ? (
                                        <div className="input-group" style={{ marginBottom: 0 }}>
                                          <label className="input-label" style={{ fontSize: "0.75rem" }}>Travel Duration (Hours)</label>
                                          <input 
                                            type="text" 
                                            placeholder="e.g. 2.5 (optional)"
                                            className="input-field" 
                                            style={{ padding: "8px 12px" }}
                                            value={editStopDurationHours} 
                                            onChange={(e) => setEditStopDurationHours(e.target.value)} 
                                          />
                                        </div>
                                      ) : (
                                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                                          <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label" style={{ fontSize: "0.75rem" }}>Stay Duration (Hours)</label>
                                            <input 
                                              type="text" 
                                              placeholder="e.g. 3 (optional)"
                                              className="input-field" 
                                              style={{ padding: "8px 12px" }}
                                              value={editStopDurationHours} 
                                              onChange={(e) => setEditStopDurationHours(e.target.value)} 
                                            />
                                          </div>
                                          <div className="input-group" style={{ marginBottom: 0 }}>
                                            <label className="input-label" style={{ fontSize: "0.75rem" }}>Leave Time</label>
                                            <input 
                                              type="text" 
                                              placeholder="e.g. 03:00 PM (optional)"
                                              className="input-field" 
                                              style={{ padding: "8px 12px" }}
                                              value={editStopLeaveTime} 
                                              onChange={(e) => setEditStopLeaveTime(e.target.value)} 
                                            />
                                          </div>
                                        </div>
                                      )}

                                      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                                        <button className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "0.8rem" }} onClick={() => setEditingStopIndex(null)}>Cancel</button>
                                        <button className="btn btn-cyan" style={{ padding: "6px 12px", fontSize: "0.8rem" }} onClick={handleSaveEditStop}>Save</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="glass-panel" style={{ 
                                      padding: "12px 18px", 
                                      display: "flex", 
                                      justifyContent: "space-between", 
                                      alignItems: "center",
                                      background: stop.name === trip.routeNextDestination ? "rgba(168, 85, 247, 0.15)" : (stop.type === "visit" ? "rgba(168, 85, 247, 0.03)" : "rgba(0, 240, 255, 0.03)"),
                                      borderColor: stop.name === trip.routeNextDestination ? "var(--accent-purple)" : (stop.type === "visit" ? "rgba(168, 85, 247, 0.2)" : "rgba(0, 240, 255, 0.2)"),
                                      boxShadow: stop.name === trip.routeNextDestination ? "0 0 15px rgba(168, 85, 247, 0.3)" : "none"
                                    }}>
                                      <div>
                                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <span style={{ 
                                              fontSize: "0.7rem", 
                                              fontWeight: 800, 
                                              padding: "2px 6px", 
                                              borderRadius: "4px", 
                                              textTransform: "uppercase",
                                              background: stop.type === "visit" ? "rgba(168, 85, 247, 0.15)" : "rgba(0, 240, 255, 0.15)",
                                              color: stop.type === "visit" ? "var(--accent-purple)" : "var(--accent-cyan)"
                                            }}>
                                              {stop.type}
                                            </span>
                                            <span style={{ fontWeight: 600, fontSize: "0.95rem", color: "white" }}>{stop.name}</span>
                                          </div>
                                          
                                          {stop.type === "visit" ? (
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                                              {stop.reachTime && (
                                                <span>Reached: {stop.reachTime}</span>
                                              )}
                                              {stop.durationHours && (
                                                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                                  <Clock size={12} />
                                                  <span>Stay: {stop.durationHours} hours</span>
                                                </span>
                                              )}
                                              {stop.leaveTime && (
                                                <span>Leaves: {stop.leaveTime}</span>
                                              )}
                                            </div>
                                          ) : (
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                                              {stop.startTime && (
                                                <span>Starts: {stop.startTime}</span>
                                              )}
                                              {stop.durationHours && (
                                                <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                                  <Clock size={12} />
                                                  <span>Travel: {stop.durationHours} hours</span>
                                                </span>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {canModifyRoute && (
                                        <div style={{ display: "flex", gap: "8px" }}>
                                          <button 
                                            className="btn btn-secondary" 
                                            style={{ padding: "6px", borderRadius: "8px", color: "var(--accent-cyan)" }}
                                            onClick={() => {
                                              const newStatus = stop.type === "travel" ? "Started" : "Reached";
                                              const currentTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                                              saveToCloud({
                                                trip: {
                                                  ...trip,
                                                  routeNextDestination: stop.name,
                                                  routeStatus: newStatus,
                                                  routeReachTime: currentTime
                                                }
                                              });
                                            }}
                                            title="Notify everyone about this stop"
                                          >
                                            <Bell size={12} />
                                          </button>
                                          <button 
                                            className="btn btn-secondary" 
                                            style={{ padding: "6px", borderRadius: "8px" }}
                                            onClick={() => handleStartEditStop(originalIndex, stop)}
                                          >
                                            <Edit2 size={12} />
                                          </button>
                                          {originalIndex > 0 && (
                                            <button 
                                              className="btn btn-secondary" 
                                              style={{ padding: "6px", borderRadius: "8px" }}
                                              onClick={() => handleMoveStopUp(originalIndex)}
                                            >
                                              <ArrowUp size={12} />
                                            </button>
                                          )}
                                          {originalIndex < arr.length - 1 && (
                                            <button 
                                              className="btn btn-secondary" 
                                              style={{ padding: "6px", borderRadius: "8px" }}
                                              onClick={() => handleMoveStopDown(originalIndex)}
                                            >
                                              <ArrowDown size={12} />
                                            </button>
                                          )}
                                          <button 
                                            className="btn btn-danger" 
                                            style={{ padding: "6px", borderRadius: "8px" }}
                                            onClick={() => handleRemoveStopStructured(originalIndex)}
                                          >
                                            <X size={12} />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Host Control Panel: Add Stop Form */}
                {canModifyRoute && (
                  <div className="glass-panel" style={{ padding: "30px", height: "fit-content", display: "flex", flexDirection: "column", gap: "20px" }}>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--accent-purple)", display: "flex", alignItems: "center", gap: "8px" }}>
                      <Plus size={18} />
                      <span>Add Route Stop</span>
                    </h3>

                    <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                      {/* Stop Type Selector */}
                      <div className="input-group" style={{ marginBottom: 0 }}>
                        <label className="input-label">Stop Type</label>
                        <div style={{ display: "flex", gap: "10px" }}>
                          <button 
                            className={`btn ${newStopType === "travel" ? "btn-cyan" : "btn-secondary"}`}
                            style={{ padding: "8px 12px", fontSize: "0.85rem", flex: 1 }}
                            onClick={() => setNewStopType("travel")}
                          >
                            Travel
                          </button>
                          <button 
                            className={`btn ${newStopType === "visit" ? "btn-purple" : "btn-secondary"}`}
                            style={{ padding: "8px 12px", fontSize: "0.85rem", flex: 1, background: newStopType === "visit" ? "var(--accent-purple)" : "", borderColor: newStopType === "visit" ? "var(--accent-purple)" : "", color: newStopType === "visit" ? "white" : "" }}
                            onClick={() => setNewStopType("visit")}
                          >
                            Visit
                          </button>
                        </div>
                      </div>

                      <div className="input-group" style={{ marginBottom: 0 }}>
                        <label className="input-label">Stop / Route Name</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Drive to Grand Canyon" 
                          className="input-field" 
                          value={newStopName}
                          onChange={(e) => setNewStopName(e.target.value)}
                        />
                      </div>

                      <div className="input-group" style={{ marginBottom: 0 }}>
                        <label className="input-label">Date / Day</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Day 1 or 2026-05-26" 
                          className="input-field" 
                          value={newStopDate}
                          onChange={(e) => setNewStopDate(e.target.value)}
                        />
                      </div>

                      {newStopType === "travel" ? (
                        <>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
                            <div className="input-group" style={{ marginBottom: 0 }}>
                              <label className="input-label">Start Time (optional)</label>
                              <input 
                                type="text" 
                                placeholder="e.g. 08:00 AM" 
                                className="input-field" 
                                value={newStopStartTime}
                                onChange={(e) => setNewStopStartTime(e.target.value)}
                              />
                            </div>

                            <div className="input-group" style={{ marginBottom: 0 }}>
                              <label className="input-label">Travel Duration (optional)</label>
                              <input 
                                type="text" 
                                placeholder="e.g. 3.5" 
                                className="input-field" 
                                value={newStopDurationHours}
                                onChange={(e) => setNewStopDurationHours(e.target.value)}
                              />
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="input-group" style={{ marginBottom: 0 }}>
                            <label className="input-label">Reach Time (optional)</label>
                            <input 
                              type="text" 
                              placeholder="e.g. 11:30 AM" 
                              className="input-field" 
                              value={newStopReachTime}
                              onChange={(e) => setNewStopReachTime(e.target.value)}
                            />
                          </div>

                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
                            <div className="input-group" style={{ marginBottom: 0 }}>
                              <label className="input-label">Stay Duration (optional)</label>
                              <input 
                                type="text" 
                                placeholder="e.g. 3" 
                                className="input-field" 
                                value={newStopDurationHours}
                                onChange={(e) => setNewStopDurationHours(e.target.value)}
                              />
                            </div>

                            <div className="input-group" style={{ marginBottom: 0 }}>
                              <label className="input-label">Leave Time (optional)</label>
                              <input 
                                type="text" 
                                placeholder="e.g. 03:00 PM" 
                                className="input-field" 
                                value={newStopLeaveTime}
                                onChange={(e) => setNewStopLeaveTime(e.target.value)}
                              />
                            </div>
                          </div>
                        </>
                      )}

                      <button 
                        className="btn btn-primary" 
                        onClick={handleAddStopStructured}
                        style={{ marginTop: "10px" }}
                        disabled={!newStopName.trim()}
                      >
                        <Plus size={16} />
                        <span>Add Stop</span>
                      </button>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* CHAT MODULE */}
          {/* ========================================== */}
          {activeTab === "chat" && (
            <div className="glass-panel" style={{ flex: 1, display: "flex", flexDirection: "column", height: "calc(100vh - 220px)", alignItems: "center", justifyContent: "center", padding: "40px", textAlign: "center" }}>
              <div style={{
                width: "80px", height: "80px", borderRadius: "40px",
                background: "linear-gradient(135deg, rgba(99, 102, 241, 0.2), rgba(217, 70, 239, 0.2))",
                display: "flex", alignItems: "center", justifyContent: "center",
                marginBottom: "24px"
              }}>
                <MessageSquare size={40} style={{ color: "var(--accent-purple)" }} />
              </div>
              <h2 style={{ fontSize: "1.8rem", marginBottom: "12px", background: "linear-gradient(90deg, #fff, var(--text-muted))", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                Chat Coming Soon!
              </h2>
              <p style={{ color: "var(--text-secondary)", fontSize: "1.1rem", maxWidth: "400px", lineHeight: 1.6 }}>
                We are currently building a brand new, exclusive, and high-performance database specifically for real-time group chat. 
                <br /><br />
                Stay tuned for an incredibly fast and seamless communication experience!
              </p>
            </div>
          )}

          {/* ========================================== */}
          {/* MEMORIES MODULE */}
          {/* ========================================== */}
          {activeTab === "memories" && (
            IS_MEMORIES_LOCKED ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "60vh", textAlign: "center" }}>
                <div className="glass-panel" style={{ border: "1px solid var(--border-glass)", borderRadius: "16px", padding: "40px 30px", maxWidth: "450px", background: "rgba(30, 20, 50, 0.3)" }}>
                  <div style={{ fontSize: "3rem", marginBottom: "20px", color: "var(--accent-cyan)", filter: "drop-shadow(0 0 10px rgba(0, 240, 255, 0.4))" }}>🔒</div>
                  <h2 style={{ fontSize: "1.5rem", fontWeight: 700, color: "white", marginBottom: "10px" }}>Memories Locked</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: "1.6" }}>
                    The Shared Memories folder system is locked for now. It will be released in an upcoming update!
                  </p>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              
                {/* External Drive Link Card */}
                <div className="glass-panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "15px", border: "1px solid rgba(0, 240, 255, 0.3)", background: "rgba(0, 240, 255, 0.05)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <Cloud size={24} style={{ color: "var(--accent-cyan)" }} />
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "white", margin: 0 }}>Shared Drive Link</h3>
                  </div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: 0 }}>
                    Access the external shared folder to view or upload full-quality videos and photos.
                  </p>
                  
                  {trip.driveLink ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "15px", flexWrap: "wrap" }}>
                      <a 
                        href={trip.driveLink.startsWith("http") ? trip.driveLink : `https://${trip.driveLink}`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="btn btn-primary"
                        style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "8px" }}
                      >
                        <ExternalLink size={16} />
                        Open Shared Drive
                      </a>
                      {isHost && (
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: "250px" }}>
                          <input 
                            type="text" 
                            className="input-field" 
                            placeholder="Update Drive Link..." 
                            value={driveLinkInput} 
                            onChange={(e) => setDriveLinkInput(e.target.value)}
                            style={{ flex: 1 }}
                          />
                          <button className="btn btn-secondary" onClick={handleUpdateDriveLink}>Update</button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      {isHost ? (
                         <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                           <input 
                             type="text" 
                             className="input-field" 
                             placeholder="Paste Google Drive / Dropbox link here..." 
                             value={driveLinkInput} 
                             onChange={(e) => setDriveLinkInput(e.target.value)}
                             style={{ flex: 1, minWidth: "250px" }}
                           />
                           <button className="btn btn-primary" onClick={handleUpdateDriveLink}>Save Link</button>
                         </div>
                      ) : (
                         <p style={{ color: "var(--text-muted)", fontStyle: "italic", margin: 0 }}>
                           Waiting for Host to add a shared drive link.
                         </p>
                      )}
                    </div>
                  )}
                </div>

              {activeFolder ? (
                <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                  <button 
                    onClick={() => setActiveFolder(null)}
                    className="btn btn-secondary"
                    style={{ padding: "8px 16px", display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: "bold" }}
                  >
                    <ArrowLeft size={16} />
                    <span>Back to Albums</span>
                  </button>
                  <div>
                    <h2 style={{ fontSize: "1.6rem", fontWeight: 800, color: "white", margin: 0 }}>
                      📂 {activeFolder}
                    </h2>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem", margin: "2px 0 0 0" }}>
                      Viewing photos inside this album
                    </p>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
                  <div>
                    <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Shared Memories</h2>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                      Find existing photo folders or upload your memories to share with the group
                    </p>
                  </div>
                </div>
              )}

              {/* Upload Card */}
              <div className="glass-panel" style={{ padding: "24px", border: "1px solid var(--border-glass)" }}>
                <h3 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "15px", color: "white", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span>📸 Add Photo to {activeFolder ? `"${activeFolder}"` : "Album"}</span>
                </h3>
                
                <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                  <div style={{ display: "flex", gap: "15px", alignItems: "center", flexWrap: "wrap" }}>
                    
                    <input
                      type="text"
                      placeholder="Describe this photo (e.g., Beach sunset)..."
                      className="input-field"
                      style={{ flex: 1, minWidth: "250px" }}
                      value={memoryTitle}
                      onChange={(e) => setMemoryTitle(e.target.value)}
                    />

                    {!activeFolder && (
                      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", flex: 1, minWidth: "250px" }}>
                        <select
                          className="input-field"
                          style={{ flex: 1 }}
                          value={uploadFolderSelect}
                          onChange={(e) => setUploadFolderSelect(e.target.value)}
                        >
                          <option value="">Choose an Album...</option>
                          {folders.map((f) => (
                            <option key={f.name} value={f.name}>
                              📂 {f.name} (by {f.createdByName})
                            </option>
                          ))}
                          <option value="__new__" style={{ color: "var(--accent-cyan)", fontWeight: "bold" }}>
                            ➕ [Create New Album...]
                          </option>
                        </select>

                        {uploadFolderSelect === "__new__" && (
                          <input
                            type="text"
                            placeholder="Enter album name..."
                            className="input-field"
                            style={{ flex: 1, border: "1px solid var(--accent-cyan)" }}
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                          />
                        )}
                      </div>
                    )}

                    <div style={{ position: "relative" }}>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        id="photo-upload-input"
                        style={{ display: "none" }}
                        onChange={handlePhotoUpload}
                        disabled={uploadingImage}
                      />
                      <label
                        htmlFor="photo-upload-input"
                        className="btn btn-primary"
                        style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "8px" }}
                      >
                        {uploadingImage ? (
                          <>
                            <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Plus size={16} />
                            <span>Select & Upload</span>
                          </>
                        )}
                      </label>
                    </div>

                  </div>
                </div>
              </div>

              {!activeFolder ? (
                /* ----------------- ALBUM DIRECTORY (FIND) ----------------- */
                <div>
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", color: "var(--accent-purple)", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span>📁 Find Albums & Memories</span>
                  </h3>
                  
                  {folders.length === 0 ? (
                    <div className="glass-panel" style={{ padding: "80px 40px", textAlign: "center" }}>
                      <Image size={48} style={{ color: "var(--text-muted)", marginBottom: "15px" }} />
                      <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "8px" }}>No folders created yet</h3>
                      <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                        Select "+ Create New Album" above to start sharing memories!
                      </p>
                    </div>
                  ) : (
                    <div style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                      gap: "20px"
                    }}>
                      {folders.map((f) => {
                        const isFolderCreator = f.createdBy?.toLowerCase().trim() === currentUser.email.toLowerCase().trim();
                        const canDeleteFolder = isHost || isFolderCreator;
                        return (
                          <div 
                            key={f.name} 
                            onClick={() => setActiveFolder(f.name)}
                            className="glass-panel" 
                            style={{
                              padding: "20px",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              borderRadius: "16px",
                              border: "1px solid var(--border-glass)",
                              background: "rgba(10, 8, 20, 0.45)",
                              cursor: "pointer",
                              transition: "transform 0.2s, box-shadow 0.2s, border-color 0.2s",
                              position: "relative",
                              minHeight: "150px"
                            }}
                            onMouseOver={(e) => {
                              e.currentTarget.style.transform = "translateY(-4px)";
                              e.currentTarget.style.borderColor = "var(--accent-cyan)";
                              e.currentTarget.style.boxShadow = "0 8px 25px rgba(0, 240, 255, 0.15)";
                            }}
                            onMouseOut={(e) => {
                              e.currentTarget.style.transform = "translateY(0)";
                              e.currentTarget.style.borderColor = "var(--border-glass)";
                              e.currentTarget.style.boxShadow = "none";
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                <span style={{ fontSize: "1.8rem" }}>📁</span>
                                {canDeleteFolder && (
                                  <button
                                    className="btn btn-danger"
                                    style={{
                                      padding: "4px 8px",
                                      background: "none",
                                      border: "none",
                                      color: "var(--text-muted)",
                                      cursor: "pointer"
                                    }}
                                    onClick={(e) => handleDeleteFolder(f.name, e)}
                                    title="Delete entire album folder"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                              <h4 style={{ fontSize: "1.15rem", fontWeight: 700, color: "white", marginTop: "12px", marginBottom: "6px", wordBreak: "break-all" }}>
                                {f.name}
                              </h4>
                            </div>
                            
                            <div style={{ borderTop: "1px solid var(--border-glass)", paddingTop: "10px", marginTop: "15px", display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                              <span>By: {f.createdByName}</span>
                              <span>{new Date(f.timestamp).toLocaleDateString()}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* ----------------- INDIVIDUAL PHOTO GALLERY ----------------- */
                <div>
                  {folderPhotos.length === 0 ? (
                    <div className="glass-panel" style={{ padding: "80px 40px", textAlign: "center" }}>
                      <Image size={48} style={{ color: "var(--text-muted)", marginBottom: "15px" }} />
                      <h3 style={{ fontSize: "1.2rem", fontWeight: 700, marginBottom: "8px" }}>No photos in this album</h3>
                      <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                        Be the first to upload a photo into <strong>{activeFolder}</strong> above!
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button
                          className="btn btn-secondary"
                          onClick={() => {
                            if (folderPhotos.length === 0) return;
                            folderPhotos.forEach((photo, idx) => {
                              setTimeout(() => {
                                const link = document.createElement("a");
                                link.href = photo.dataUrl;
                                link.download = `${photo.title.replace(/\s+/g, "_")}_${photo.id}.jpg`;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                              }, idx * 300);
                            });
                          }}
                          style={{ padding: "8px 16px", fontSize: "0.85rem", fontWeight: "bold" }}
                        >
                          Download All Photos in Album 📥
                        </button>
                      </div>
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                        gap: "20px"
                      }}>
                      {folderPhotos.map((m) => {
                        const isMyPhoto = m.uploadedBy.toLowerCase().trim() === currentUser.email.toLowerCase().trim();
                        const canDelete = isHost || isMyPhoto;
                        return (
                          <div key={m.id} className="glass-panel" style={{
                            overflow: "hidden",
                            display: "flex",
                            flexDirection: "column",
                            borderRadius: "16px",
                            border: "1px solid var(--border-glass)",
                            background: "rgba(10, 8, 20, 0.45)",
                            position: "relative"
                          }}>
                            {/* Image Preview Container */}
                            <div 
                              style={{ position: "relative", paddingTop: "75%", overflow: "hidden", cursor: "pointer" }}
                              onClick={() => setSelectedPreviewImage(m.dataUrl)}
                            >
                              <img
                                src={m.dataUrl}
                                alt={m.title}
                                style={{
                                  position: "absolute",
                                  top: 0,
                                  left: 0,
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                  transition: "transform 0.3s"
                                }}
                                onMouseOver={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
                                onMouseOut={(e) => (e.currentTarget.style.transform = "scale(1.0)")}
                              />
                            </div>

                            {/* Details */}
                            <div style={{ padding: "15px", display: "flex", flexDirection: "column", gap: "8px" }}>
                              <h4 style={{ fontSize: "0.95rem", fontWeight: 700, color: "white", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {m.title}
                              </h4>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                                <span>By: {m.uploadedByName}</span>
                                <span>{new Date(m.timestamp).toLocaleDateString()}</span>
                              </div>

                              {/* Action Buttons */}
                              <div style={{ display: "flex", gap: "10px", marginTop: "5px", borderTop: "1px solid var(--border-glass)", paddingTop: "10px" }}>
                                <a
                                  href={m.dataUrl}
                                  download={`${m.title.replace(/\s+/g, "_")}.jpg`}
                                  className="btn btn-secondary"
                                  style={{ flex: 1, padding: "6px 12px", fontSize: "0.8rem", textDecoration: "none", textAlign: "center" }}
                                >
                                  Download 📥
                                </a>
                                {canDelete && (
                                  <button
                                    className="btn btn-danger"
                                    style={{ padding: "6px 12px", fontSize: "0.8rem" }}
                                    onClick={() => handleDeleteMemory(m.id)}
                                  >
                                    Delete 🗑️
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  )}
                </div>
              )}

              {/* Lightbox Photo Preview Modal */}
              {selectedPreviewImage && (
                <div style={{
                  position: "fixed",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  background: "rgba(0, 0, 0, 0.9)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 2500,
                  padding: "20px"
                }} onClick={() => setSelectedPreviewImage(null)}>
                  <button 
                    onClick={() => setSelectedPreviewImage(null)}
                    style={{
                      position: "absolute",
                      top: "20px",
                      right: "20px",
                      background: "rgba(255,255,255,0.1)",
                      border: "none",
                      color: "white",
                      borderRadius: "50%",
                      width: "44px",
                      height: "44px",
                      fontSize: "1.5rem",
                      cursor: "pointer"
                    }}
                  >
                    ✕
                  </button>
                  <img
                    src={selectedPreviewImage}
                    alt="Preview"
                    style={{ maxWidth: "100%", maxHeight: "90vh", borderRadius: "8px", boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}
                    onClick={(e) => e.stopPropagation()} // prevent close on image click
                  />
                </div>
              )}
            </div>
            )
          )}

          {/* ========================================== */}
          {/* BINGO & PHOTO CHALLENGES MODULE */}
          {/* ========================================== */}
          {activeTab === "bingo" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "15px" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Trip Bingo & Photo Challenges 🎲</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    Sightseeing turned into a collaborative game! Spin challenges and upload photo proof.
                  </p>
                </div>
              </div>

              {/* Main Challenge Game Section */}
              <div className="glass-panel" style={{ padding: "30px", border: "1px solid var(--border-glass)", borderRadius: "16px", background: "rgba(30, 20, 50, 0.3)" }}>
                {!bingoState?.activeChallenge || bingoState.activeChallenge.status === "Completed" ? (
                  // No active challenge or last one completed
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "40px 20px" }}>
                    <div style={{ fontSize: "3.5rem", marginBottom: "20px", animation: "pulse 2s infinite" }}>🎲</div>
                    <h3 style={{ fontSize: "1.4rem", fontWeight: 700, color: "white", marginBottom: "10px" }}>
                      Ready for the next Challenge?
                    </h3>
                    <p style={{ color: "var(--text-secondary)", maxWidth: "500px", marginBottom: "30px", fontSize: "0.95rem", lineHeight: "1.5" }}>
                      {bingoState?.activeChallenge?.status === "Completed" 
                        ? `Great job! "${bingoState.activeChallenge.text}" was completed by ${bingoState.activeChallenge.memberName}.`
                        : "No active photo challenge. The Host can spin the wheel to select a random traveler and challenge!"
                      }
                    </p>

                    {canModifyBingo ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "15px", alignItems: "center" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Assign to:</span>
                          <select 
                            value={targetBingoMember} 
                            onChange={(e) => setTargetBingoMember(e.target.value)}
                            className="glass-input"
                            style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)", background: "rgba(0,0,0,0.2)", color: "white", fontSize: "0.9rem", outline: "none" }}
                          >
                            <option value="random">🎲 Random Traveler</option>
                            {members.map(m => (
                              <option key={m.email} value={m.email}>{m.name || m.email}</option>
                            ))}
                          </select>
                        </div>
                        <button 
                          onClick={handleSpinChallenge}
                          className="btn btn-primary"
                          style={{ padding: "14px 28px", fontSize: "1.1rem", fontWeight: 700, borderRadius: "50px", display: "flex", alignItems: "center", gap: "10px", boxShadow: "0 0 15px rgba(0, 240, 255, 0.4)", textTransform: "uppercase", letterSpacing: "0.05em" }}
                        >
                          🎰 Spin Next Challenge
                        </button>
                      </div>
                    ) : (
                      <div className="glass-panel" style={{ padding: "12px 24px", borderRadius: "30px", display: "inline-flex", alignItems: "center", gap: "10px", border: "1px solid rgba(0,240,255,0.2)", background: "rgba(0,240,255,0.05)" }}>
                        <Loader2 size={16} className="animate-spin" style={{ color: "var(--accent-cyan)" }} />
                        <span style={{ color: "var(--accent-cyan)", fontWeight: 600, fontSize: "0.9rem" }}>
                          Waiting for Host or Admin to start a new challenge...
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  // Active Challenge
                  <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "25px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ display: "inline-block", width: "10px", height: "10px", borderRadius: "50%", background: "#ff007f", boxShadow: "0 0 8px #ff007f", animation: "pulse 1.5s infinite" }}></span>
                        <span style={{ color: "#ff007f", fontWeight: 800, fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.1em" }}>Active Photo Challenge</span>
                      </div>
                      
                      <div style={{ background: "rgba(255, 255, 255, 0.03)", padding: "24px", borderRadius: "12px", border: "1px solid rgba(255, 255, 255, 0.05)" }}>
                        <h4 style={{ fontSize: "1.6rem", fontWeight: 800, color: "var(--accent-cyan)", marginBottom: "15px", lineHeight: "1.3" }}>
                          "{bingoState.activeChallenge.text}"
                        </h4>
                        
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "var(--gradient-cyan-purple)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: "bold", fontSize: "0.95rem" }}>
                            {bingoState.activeChallenge.memberName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span style={{ color: "var(--text-secondary)", fontSize: "0.85rem", display: "block" }}>Assigned Player</span>
                            <span style={{ color: "white", fontWeight: 700, fontSize: "1.05rem" }}>{bingoState.activeChallenge.memberName}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Completion actions based on currentUser */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "15px", alignItems: "center", justifyContent: "center", borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: "25px" }}>
                      {currentUser?.email?.toLowerCase().trim() === bingoState.activeChallenge.memberEmail ? (
                        <div style={{ width: "100%", maxWidth: "450px", textAlign: "center" }}>
                          <h5 style={{ color: "white", fontSize: "1.1rem", fontWeight: 700, marginBottom: "15px" }}>
                            🎯 You are up! Upload your proof to complete the challenge:
                          </h5>
                          
                          <label className="btn btn-primary" style={{ padding: "14px 24px", borderRadius: "30px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "10px", margin: "0 auto", boxShadow: "0 4px 15px rgba(0, 240, 255, 0.3)" }}>
                            <Image size={18} />
                            <span>{uploadingBingoImage ? "Compressing & Uploading..." : "📷 Take Photo / Upload"}</span>
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={handleUploadBingoPhoto} 
                              disabled={uploadingBingoImage}
                              style={{ display: "none" }} 
                            />
                          </label>
                          {uploadingBingoImage && (
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", marginTop: "12px", color: "var(--accent-cyan)" }}>
                              <Loader2 size={16} className="animate-spin" />
                              <span style={{ fontSize: "0.85rem" }}>Auto-compressing image to ~80KB limit...</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ textAlign: "center", padding: "10px" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", color: "var(--text-secondary)" }}>
                            <Loader2 size={16} className="animate-spin" style={{ color: "var(--accent-pink)" }} />
                            <span>Waiting for <strong>{bingoState.activeChallenge.memberName}</strong> to capture and upload photo proof...</span>
                          </div>
                        </div>
                      )}

                      {/* Host controls to skip or cancel */}
                      {canModifyBingo && (
                        <div style={{ marginTop: "15px" }}>
                          <button 
                            onClick={handleSkipChallenge}
                            className="btn btn-secondary"
                            style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "8px 16px", borderRadius: "20px", fontSize: "0.85rem", color: "#ef4444", borderColor: "rgba(239, 68, 68, 0.3)", background: "rgba(239, 68, 68, 0.05)" }}
                          >
                            <X size={14} />
                            <span>Host option: Skip/Cancel Challenge</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Hall of Fame: Completed Polaroid Grid */}
              <div>
                <h3 style={{ fontSize: "1.3rem", fontWeight: 700, color: "white", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <Trophy size={20} style={{ color: "gold" }} />
                  <span>Bingo Hall of Fame 🏆</span>
                </h3>
                
                {!bingoState?.history || bingoState.history.length === 0 ? (
                  <div className="glass-panel" style={{ padding: "40px", textAlign: "center", border: "1px solid var(--border-glass)", borderRadius: "12px" }}>
                    <p style={{ color: "var(--text-muted)", margin: 0, fontSize: "0.95rem" }}>
                      No challenges completed yet. Complete a photo challenge to secure your place in the Hall of Fame!
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "25px" }}>
                    {bingoState.history.map((item: any, idx: number) => (
                      <div 
                        key={item.id || idx}
                        id={`bingo-card-${item.id || idx}`}
                        style={{
                          background: "white",
                          padding: "16px 16px 36px 16px",
                          borderRadius: "4px",
                          boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
                          transform: `rotate(${(idx % 3 - 1) * 2.5}deg)`,
                          transition: "all 0.3s ease",
                          cursor: "pointer",
                          border: "1px solid rgba(0,0,0,0.06)",
                          position: "relative"
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.transform = "scale(1.05) rotate(0deg) translateY(-8px)";
                          e.currentTarget.style.boxShadow = "0 15px 35px rgba(0,0,0,0.5)";
                          e.currentTarget.style.zIndex = "10";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.transform = `rotate(${(idx % 3 - 1) * 2.5}deg)`;
                          e.currentTarget.style.boxShadow = "0 10px 25px rgba(0,0,0,0.3)";
                          e.currentTarget.style.zIndex = "1";
                        }}
                      >
                        <button
                          className="bingo-download-btn btn"
                          onClick={(e) => { e.stopPropagation(); handleDownloadBingo(item, idx); }}
                          style={{
                            position: "absolute",
                            top: "8px",
                            right: "8px",
                            background: "rgba(0,0,0,0.5)",
                            color: "white",
                            padding: "6px",
                            borderRadius: "50%",
                            border: "1px solid rgba(255,255,255,0.2)",
                            cursor: "pointer",
                            zIndex: 20,
                            backdropFilter: "blur(4px)"
                          }}
                          title="Download for Social Media"
                        >
                          <Download size={16} />
                        </button>
                        <div style={{ 
                          width: "100%", 
                          height: "250px", 
                          backgroundImage: `url(${item.photoUrl})`,
                          backgroundPosition: "center",
                          backgroundSize: "cover",
                          backgroundRepeat: "no-repeat",
                          border: "1px solid #e2e8f0" 
                        }} />
                        <div style={{ marginTop: "15px", fontFamily: "'Outfit', sans-serif" }}>
                          <p style={{ color: "#1e1b4b", fontSize: "0.9rem", fontWeight: 700, margin: "0 0 6px 0", lineHeight: "1.3", textTransform: "uppercase", letterSpacing: "0.02em" }}>
                            "{item.text}"
                          </p>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2e8f0", paddingTop: "8px", marginTop: "8px" }}>
                            <span style={{ color: "#6b7280", fontSize: "0.75rem", fontWeight: 600 }}>
                              By {item.memberName}
                            </span>
                            <span style={{ color: "#9ca3af", fontSize: "0.75rem" }}>
                              {new Date(item.timestamp).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}
                            </span>
                          </div>
                          
                          <div className="bingo-branding" style={{ display: "none", flexDirection: "column", alignItems: "center", marginTop: "20px", borderTop: "1px dashed #cbd5e1", paddingTop: "15px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#1e1b4b", fontWeight: 800, fontSize: "1.2rem", letterSpacing: "-0.5px" }}>
                              <Navigation size={20} fill="currentColor" color="var(--accent-cyan)" />
                              TripSync
                            </div>
                            <p style={{ color: "#64748b", fontSize: "0.85rem", margin: "6px 0 0 0", fontWeight: 600 }}>
                              #TripSyncBingo #TravelChallenge
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* POLLS MODULE */}
          {/* ========================================== */}
          {activeTab === "polls" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800 }}>Travel Planning Polls</h2>
                  <p style={{ color: "var(--text-secondary)" }}>Vote on lodging, stops, dates, and restaurant selections</p>
                </div>
                <button className="btn btn-primary" onClick={() => setShowPollModal(true)}>
                  <Plus size={16} />
                  <span>Create Poll</span>
                </button>
              </div>

              {polls.length === 0 ? (
                <div className="glass-panel" style={{ padding: "50px", textAlign: "center", color: "var(--text-muted)" }}>
                  No active polls. Create a poll to get your travelers' opinions!
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
                  {polls.map((poll) => {
                    const optionsList = poll.optionsJson.split("|").filter((o: string) => o.trim() !== "");
                    const votesForThisPoll = pollVotes.filter(v => v.pollId === poll.id);
                    const uniqueVotersCount = new Set(votesForThisPoll.map(v => v.voterEmail.toLowerCase().trim())).size;

                    return (
                      <div key={poll.id} className="glass-panel" style={{ padding: "25px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "15px", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                          <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", fontWeight: 600 }}>
                            Created by {poll.creatorName}
                          </span>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <span className="badge" style={{ fontSize: "0.72rem", padding: "3px 6px", borderRadius: "5px", background: poll.allowMultiple ? "rgba(168, 85, 247, 0.15)" : "rgba(99, 102, 241, 0.15)", color: poll.allowMultiple ? "#c084fc" : "#818cf8", fontWeight: 700 }}>
                              {poll.allowMultiple ? "☑️ Multi-Select" : "🔘 Single-Select"}
                            </span>
                            <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--accent-cyan)" }}>
                              {uniqueVotersCount} participant{uniqueVotersCount !== 1 ? "s" : ""}
                            </span>
                          </div>
                        </div>
                        <h3 style={{ fontSize: "1.15rem", fontWeight: 700, marginBottom: "20px" }}>{poll.question}</h3>

                        {/* Options */}
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                          {optionsList.map((option: string) => {
                            const votesForThisOption = votesForThisPoll.filter(v => v.optionSelected === option);
                            const percent = uniqueVotersCount > 0 ? Math.round((votesForThisOption.length / uniqueVotersCount) * 100) : 0;
                            const isMyVote = votesForThisPoll.some(
                              v => v.voterEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim() && v.optionSelected === option
                            );

                            return (
                              <button 
                                key={option}
                                onClick={() => handleVoteInPoll(poll.id, option)}
                                style={{
                                  width: "100%",
                                  background: isMyVote ? "rgba(99, 102, 241, 0.12)" : "rgba(255,255,255,0.03)",
                                  border: `1px solid ${isMyVote ? "rgba(99, 102, 241, 0.4)" : "var(--border-glass)"}`,
                                  borderRadius: "10px",
                                  padding: "12px 18px",
                                  cursor: "pointer",
                                  textAlign: "left",
                                  position: "relative",
                                  overflow: "hidden",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  fontFamily: "inherit"
                                }}
                              >
                                {/* Percentage fill bar */}
                                <div style={{
                                  position: "absolute",
                                  left: 0,
                                  top: 0,
                                  bottom: 0,
                                  width: `${percent}%`,
                                  background: isMyVote ? "rgba(99, 102, 241, 0.2)" : "rgba(168, 85, 247, 0.08)",
                                  zIndex: 1,
                                  transition: "width 0.5s ease"
                                }} />
                                
                                <span style={{ zIndex: 2, fontWeight: 500, color: isMyVote ? "white" : "var(--text-primary)", display: "flex", alignItems: "center", gap: "6px" }}>
                                  {isMyVote && <Check size={14} style={{ color: "var(--accent-cyan)" }} />}
                                  {option}
                                </span>
                                
                                <span style={{ zIndex: 2, fontSize: "0.85rem", fontWeight: 700, color: isMyVote ? "var(--accent-cyan)" : "var(--text-secondary)" }}>
                                  {percent}% ({votesForThisOption.length})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ========================================== */}
                    {/* EXPENSES MODULE */}
          {/* ========================================== */}
          {activeTab === 'expenses' && (
            <div style={{ display: "flex", flexDirection: "column", gap: "30px" }}>
              
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>Expense Ledger</h2>
                  <p style={{ color: "var(--text-secondary)" }}>Track who paid what and settle up.</p>
                </div>
              </div>

              <button 
                className="btn btn-primary" 
                style={{ width: "100%", padding: "16px", display: "flex", justifyContent: "center", alignItems: "center", gap: "10px", fontSize: "1.1rem" }}
                onClick={() => setShowAddExpenseModal(true)}
              >
                <Plus size={20} />
                <span>Add New Expense</span>
              </button>

              {isHost && (() => {
                const categoryTotals = expenses.reduce((acc, exp) => {
                  if (exp.isApproved && exp.category !== "Settlement") {
                    const cat = exp.category || "Other";
                    acc[cat] = (acc[cat] || 0) + Number(exp.amount);
                  }
                  return acc;
                }, {} as Record<string, number>);
                const pieChartData = Object.entries(categoryTotals).map(([name, value]) => ({ name, value })).filter((d: any) => d.value > 0);
                const PIE_COLORS = ['#00F0FF', '#FF007F', '#10B981', '#F59E0B', '#8B5CF6', '#3B82F6', '#EC4899'];
                
                if (pieChartData.length === 0) return null;
                return (
                  <div className="glass-panel" style={{ padding: "30px", border: "1px solid var(--accent-purple)", background: "rgba(139, 92, 246, 0.05)", marginBottom: "10px" }}>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                      <BarChart3 size={18} style={{ color: "var(--accent-purple)" }} />
                      <span>Expenses by Category (Host Only)</span>
                    </h3>
                    <div style={{ width: "100%", height: "300px" }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieChartData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }: any) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                            outerRadius={100}
                            fill="#8884d8"
                            dataKey="value"
                          >
                            {pieChartData.map((_entry, index) => (
                              <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <RechartsTooltip formatter={(value: any) => `$${Number(value).toFixed(2)}`} />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                );
              })()}

              <div className="glass-panel" style={{ padding: "30px", border: "1px solid var(--accent-cyan)", background: "rgba(0, 240, 255, 0.05)" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Wallet size={18} style={{ color: "var(--accent-cyan)" }} />
                  <span>My Balances (Live)</span>
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "20px" }}>
                  <div style={{ padding: "15px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.3)", borderRadius: "12px" }}>
                    <h4 style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "10px" }}>I Need to Pay To:</h4>
                    {simplifiedDebts.filter(d => d.fromEmail === currentUser.email.toLowerCase().trim()).length === 0 ? (
                      <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No outstanding payments.</span>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {simplifiedDebts.filter(d => d.fromEmail === currentUser.email.toLowerCase().trim()).map((d, i) => (
                          <div key={i} style={{ display: "flex", justifyContent: "space-between", color: "var(--text-primary)" }}>
                            <span>{d.toName}</span>
                            <span style={{ color: "#f43f5e", fontWeight: "bold" }}>₹{d.amount.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ padding: "15px", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.3)", borderRadius: "12px" }}>
                    <h4 style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "10px" }}>I Need to Collect From:</h4>
                    {simplifiedDebts.filter(d => d.toEmail === currentUser.email.toLowerCase().trim()).length === 0 ? (
                      <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>Nothing to collect.</span>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {simplifiedDebts.filter(d => d.toEmail === currentUser.email.toLowerCase().trim()).map((d, i) => (
                          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "var(--text-primary)" }}>
                            <span>{d.fromName}</span>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <span style={{ color: "#10b981", fontWeight: "bold" }}>₹{d.amount.toFixed(2)}</span>
                              <button 
                                onClick={() => {
                                  if(window.confirm(`Mark ₹${d.amount.toFixed(2)} as settled by ${d.fromName}?`)) {
                                    handleSettleUp(d.fromEmail, d.fromName, currentUser.email, currentUser.name, d.amount);
                                  }
                                }}
                                style={{ background: "rgba(16, 185, 129, 0.2)", color: "#10b981", border: "1px solid #10b981", borderRadius: "4px", padding: "4px 8px", fontSize: "0.75rem", cursor: "pointer", fontWeight: "bold", transition: "all 0.2s" }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "#10b981"; e.currentTarget.style.color = "white"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(16, 185, 129, 0.2)"; e.currentTarget.style.color = "#10b981"; }}
                              >
                                Settle
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              {/* LIVE EXPENSES SUMMARY CARD */}
              <div className="glass-panel" style={{ padding: "20px 30px", border: "1px solid rgba(168, 85, 247, 0.4)", background: "rgba(168, 85, 247, 0.05)" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "15px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "1.2rem" }}>📊</span>
                  <span>Trip Expenses (Live)</span>
                </h3>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "20px" }}>
                  <div style={{ flex: "1 1 200px", padding: "20px", background: "rgba(0,0,0,0.3)", borderRadius: "12px", border: "1px solid rgba(255,255,255,0.1)", textAlign: "center", boxShadow: "inset 0 0 20px rgba(0,0,0,0.5)" }}>
                    <span style={{ display: "block", color: "var(--text-secondary)", fontSize: "0.95rem", marginBottom: "5px", textTransform: "uppercase", letterSpacing: "1px" }}>Total Group Spend</span>
                    <span style={{ display: "block", fontSize: "2.8rem", fontWeight: 900, color: "var(--accent-purple)", textShadow: "0 0 25px rgba(168, 85, 247, 0.6)", lineHeight: 1 }}>
                      ₹{expenses.filter(e => e.category !== "Settlement").reduce((sum, e) => sum + e.amount, 0).toFixed(2)}
                    </span>
                  </div>
                  
                  <div style={{ flex: "1 1 200px", display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ padding: "15px", background: "rgba(255,255,255,0.03)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.05)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>Your Total Paid</span>
                      <span style={{ fontWeight: "800", color: "white", fontSize: "1.1rem" }}>₹{expenses.filter(e => e.category !== "Settlement" && e.paidByEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim()).reduce((sum, e) => sum + e.amount, 0).toFixed(2)}</span>
                    </div>
                    <div style={{ padding: "15px", background: "rgba(255,255,255,0.03)", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.05)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>Your Total Share</span>
                      <span style={{ fontWeight: "800", color: "white", fontSize: "1.1rem" }}>₹{globalMemberBalances[currentUser.email.toLowerCase().trim()]?.owed.toFixed(2) || "0.00"}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: "30px" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px" }}>Expense History</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {expenses.filter(e => e.category !== "Settlement").length === 0 ? (
                    <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "30px 0" }}>
                      No expenses recorded yet.
                    </div>
                  ) : (
                    expenses.filter(e => e.category !== "Settlement").map((exp) => {
                      const isMine = exp.paidByEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim();
                      
                      let displayDesc = exp.description || "";
                      let customSplits = null;
                      if (exp.description && typeof exp.description === "string" && exp.description.trim().startsWith("{")) {
                        try {
                          const parsed = JSON.parse(exp.description);
                          if (parsed && typeof parsed === "object") {
                            displayDesc = parsed.text || "";
                            if (parsed.splits) customSplits = parsed.splits;
                          }
                        } catch (e) {}
                      }
                      
                      void displayDesc; // suppress unused var

                      let catEmoji = "💰";
                      if (exp.category === "Transport") catEmoji = "🚗";
                      else if (exp.category === "Food") catEmoji = "🍔";
                      else if (exp.category === "Lodging") catEmoji = "🏨";
                      else if (exp.category === "Activities") catEmoji = "🎯";

                      let splitLabel = "Split: Everyone";
                      if (customSplits) {
                        const splitCount = Object.keys(customSplits).length;
                        if (splitCount === members.length) splitLabel = "Split: Everyone";
                        else splitLabel = "Split: " + splitCount + " person(s)";
                      }

                      return (
                        <div key={exp.id} style={{
                          padding: "16px 20px",
                          background: "rgba(255,255,255,0.02)",
                          border: "1px solid var(--border-glass)",
                          borderRadius: "12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}>
                          <div style={{ display: "flex", gap: "15px", alignItems: "center" }}>
                            <span style={{ fontSize: "1.8rem" }}>{catEmoji}</span>
                            <div>
                              <h4 style={{ fontWeight: 600, fontSize: "1.05rem" }}>{exp.title}</h4>
                              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", gap: "8px", marginTop: "2px" }}>
                                <span>Paid by: {isMine ? "You" : exp.paidByName}</span>
                                <span>👥</span>
                                <span style={{ color: "var(--text-muted)" }}>{splitLabel}</span>
                              </span>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                            <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--accent-cyan)" }}>
                              ₹{exp.amount.toFixed(2)}
                            </span>
                            {isHost && (
                              <button onClick={() => handleDeleteExpense(exp.id)} style={{ padding: "4px 8px", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

                {/* GROUP SETTLEMENTS CARD (HOST ONLY) */}
              {isHost && (
                <div className="glass-panel" style={{ padding: "30px", marginTop: "10px", border: "1px solid rgba(16, 185, 129, 0.4)", background: "rgba(16, 185, 129, 0.05)" }}>
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "1.2rem" }}>🤝</span>
                    <span>Group Settlement History (Host View)</span>
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {expenses.filter(e => e.category === "Settlement").length === 0 ? (
                      <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "20px 0" }}>
                        No settlements recorded yet.
                      </div>
                    ) : (
                      expenses.filter(e => e.category === "Settlement").map((exp) => {
                        const receiverEmail = typeof exp.description === "string" ? exp.description : "";
                        const receiverName = members.find(m => m.email.toLowerCase().trim() === receiverEmail?.toLowerCase().trim())?.name || receiverEmail || "someone";

                        return (
                          <div key={exp.id} style={{
                            padding: "15px 20px",
                            background: "rgba(0,0,0,0.2)",
                            border: "1px solid rgba(16, 185, 129, 0.2)",
                            borderRadius: "12px",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center"
                          }}>
                            <div style={{ display: "flex", gap: "15px", alignItems: "center" }}>
                              <span style={{ fontSize: "1.5rem" }}>✅</span>
                              <div>
                                <h4 style={{ fontWeight: 600, fontSize: "1rem" }}>{exp.paidByName} paid {receiverName}</h4>
                                <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", gap: "8px", marginTop: "2px" }}>
                                  <span>{new Date(exp.timestamp).toLocaleDateString()} at {new Date(exp.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                                </span>
                              </div>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                              <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "#10b981" }}>
                                ₹{exp.amount.toFixed(2)}
                              </span>
                              <button onClick={() => handleDeleteExpense(exp.id)} style={{ padding: "4px 8px", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", transition: "color 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.color = "#f43f5e"} onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}>
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* PERSONAL SETTLEMENTS CARD */}
              <div className="glass-panel" style={{ padding: "30px", marginTop: "10px", border: "1px solid rgba(56, 189, 248, 0.4)", background: "rgba(56, 189, 248, 0.05)" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 800, marginBottom: "20px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ fontSize: "1.2rem" }}>👤</span>
                  <span>{isHost ? "My Personal Settlements" : "My Settlement History"}</span>
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {expenses.filter(e => e.category === "Settlement" && (e.paidByEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim() || (e.description && e.description.toLowerCase().trim() === currentUser.email.toLowerCase().trim()))).length === 0 ? (
                    <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "20px 0" }}>
                      No personal settlements recorded yet.
                    </div>
                  ) : (
                    expenses.filter(e => e.category === "Settlement" && (e.paidByEmail.toLowerCase().trim() === currentUser.email.toLowerCase().trim() || (e.description && typeof e.description === "string" && e.description.toLowerCase().trim() === currentUser.email.toLowerCase().trim()))).map((exp) => {
                      const receiverEmail = typeof exp.description === "string" ? exp.description : "";
                      const receiverName = members.find(m => m.email.toLowerCase().trim() === receiverEmail?.toLowerCase().trim())?.name || receiverEmail || "someone";

                      return (
                        <div key={exp.id} style={{
                          padding: "15px 20px",
                          background: "rgba(0,0,0,0.2)",
                          border: "1px solid rgba(56, 189, 248, 0.2)",
                          borderRadius: "12px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center"
                        }}>
                          <div style={{ display: "flex", gap: "15px", alignItems: "center" }}>
                            <span style={{ fontSize: "1.5rem" }}>🤝</span>
                            <div>
                              <h4 style={{ fontWeight: 600, fontSize: "1rem" }}>{exp.paidByName} paid {receiverName}</h4>
                              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", display: "flex", gap: "8px", marginTop: "2px" }}>
                                <span>{new Date(exp.timestamp).toLocaleDateString()} at {new Date(exp.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                              </span>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                            <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "#38bdf8" }}>
                              ₹{exp.amount.toFixed(2)}
                            </span>
                            {/* Trash button hidden here since host deletes from Group card if needed, but we can leave it for host */}
                            {isHost && (
                              <button onClick={() => handleDeleteExpense(exp.id)} style={{ padding: "4px 8px", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", transition: "color 0.2s" }} onMouseEnter={(e) => e.currentTarget.style.color = "#f43f5e"} onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>              {showAddExpenseModal && (
                <div style={{
                  position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center",
                  justifyContent: "center", zIndex: 1000, padding: "20px"
                }}>
                  <div className="glass-panel" style={{ width: "100%", maxWidth: "500px", padding: "30px", maxHeight: "90vh", overflowY: "auto" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                      <h3 style={{ fontSize: "1.4rem", fontWeight: 800 }}>Add New Expense</h3>
                      <button onClick={() => setShowAddExpenseModal(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                        <X size={20} />
                      </button>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                      <div>
                        <label style={{ display: "block", marginBottom: "8px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>Amount (₹)</label>
                        <input type="number" className="input-field" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="0.00" />
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: "8px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>Category</label>
                        <select className="input-field" value={expCategory} onChange={(e) => setExpCategory(e.target.value)} style={{ width: "100%", backgroundColor: "rgba(255,255,255,0.05)" }}>
                          <option value="Food">Food 🍔</option>
                          <option value="Transport">Transport 🚗</option>
                          <option value="Lodging">Lodging 🏨</option>
                          <option value="Activities">Activities 🎯</option>
                          <option value="Other">Other 💰</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: "8px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>Description</label>
                        <input type="text" className="input-field" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="What was this for?" />
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: "8px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>Paid By</label>
                        <select 
                          className="input-field" 
                          value={expPaidBy} 
                          onChange={(e) => setExpPaidBy(e.target.value)} 
                          style={{ width: "100%", backgroundColor: "rgba(255,255,255,0.05)", opacity: 0.7, cursor: "not-allowed" }}
                          disabled
                        >
                          {members.map(m => (
                            <option key={m.email} value={m.email}>{m.name || m.email}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ display: "block", marginBottom: "8px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>Split Between</label>
                        <div style={{ display: "flex", gap: "10px", marginBottom: "10px" }}>
                          <label style={{ display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                            <input type="radio" checked={splitStrategy === "all"} onChange={() => setSplitStrategy("all")} /> All Members
                          </label>
                          <label style={{ display: "flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                            <input type="radio" checked={splitStrategy === "select"} onChange={() => setSplitStrategy("select")} /> Specific Persons
                          </label>
                        </div>
                        {splitStrategy === "select" && (
                          <div style={{ display: "flex", flexDirection: "column", gap: "5px", padding: "10px", background: "rgba(255,255,255,0.03)", borderRadius: "8px" }}>
                            {members.map(m => (
                              <label key={m.email} style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                                <input 
                                  type="checkbox" 
                                  checked={selectedSplitEmails.includes(m.email)}
                                  onChange={(e) => {
                                    if (e.target.checked) setSelectedSplitEmails([...selectedSplitEmails, m.email]);
                                    else setSelectedSplitEmails(selectedSplitEmails.filter(email => email !== m.email));
                                  }}
                                />
                                {m.name || m.email}
                              </label>
                            ))}
                          </div>
                        )}
                      </div>

                      <button className="btn btn-primary" onClick={() => handleAddExpense()} style={{ marginTop: "10px", padding: "14px" }}>
                        Save Expense
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* CHECKLIST MODULE */}
          {/* ========================================== */}
          {activeTab === "checklist" && (
            <div className="glass-panel" style={{ padding: "40px", maxWidth: "750px", margin: "0 auto", width: "100%" }}>
              <h2 style={{ fontSize: "1.8rem", fontWeight: 800, marginBottom: "8px" }}>Shared Planning Checklist</h2>
              <p style={{ color: "var(--text-secondary)", marginBottom: "30px" }}>Check off items collaboratively as they get completed</p>

              {/* Add checklist item */}
              {canModifyChecklist && (
                <div style={{ display: "flex", gap: "10px", marginBottom: "30px" }}>
                  <input 
                    type="text" 
                    placeholder="Enter new checklist item (e.g. Book resort rooms)..." 
                    className="input-field" 
                    value={newChecklistTitle}
                    onChange={(e) => setNewChecklistTitle(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddChecklistItem()}
                  />
                  <button className="btn btn-primary" onClick={handleAddChecklistItem}>
                    <Plus size={16} />
                    <span>Add Item</span>
                  </button>
                </div>
              )}

              {/* Checklist progress */}
              {(() => {
                const myEmail = currentUser.email.toLowerCase().trim();
                const myCheckedCount = checklistItems.filter(item => {
                  const parts = item.title.split("|ticked:");
                  const tickedStr = parts[1] || "";
                  const tickedEmails = tickedStr.split(",").filter((e: string) => e.trim() !== "").map((e: string) => e.trim().toLowerCase().trim());
                  return tickedEmails.includes(myEmail);
                }).length;
                const myProgressPercent = checklistItems.length > 0 ? Math.round((myCheckedCount / checklistItems.length) * 100) : 0;

                return checklistItems.length > 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: "15px", marginBottom: "25px", background: "rgba(255,255,255,0.03)", padding: "12px 18px", borderRadius: "10px" }}>
                    <span style={{ fontSize: "0.88rem", fontWeight: 600, color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                      Your Progress: {myCheckedCount} / {checklistItems.length}
                    </span>
                    <div style={{ flex: 1, height: "8px", background: "rgba(255,255,255,0.05)", borderRadius: "4px", overflow: "hidden" }}>
                      <div style={{
                        width: `${myProgressPercent}%`,
                        height: "100%",
                        background: "var(--success)",
                        borderRadius: "4px",
                        transition: "width 0.4s ease"
                      }} />
                    </div>
                  </div>
                );
              })()}

              {/* List */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {checklistItems.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "30px 0" }}>
                    No checklist items yet. Add tasks above to track together!
                  </div>
                ) : (
                  checklistItems.map((item) => {
                    const myEmail = currentUser.email.toLowerCase().trim();
                    const parts = item.title.split("|ticked:");
                    const displayTitle = parts[0];
                    const tickedStr = parts[1] || "";
                    const tickedEmails = tickedStr.split(",").filter((e: string) => e.trim() !== "").map((e: string) => e.trim().toLowerCase().trim());
                    const isTickedByMe = tickedEmails.includes(myEmail);

                    return (
                      <div key={item.id} style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "14px 20px",
                        background: "rgba(255,255,255,0.02)",
                        border: "1px solid var(--border-glass)",
                        borderRadius: "12px"
                      }}>
                        <label style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "12px",
                          cursor: canModifyChecklist ? "pointer" : "default",
                          flex: 1,
                          textDecoration: isTickedByMe ? "line-through" : "none",
                          color: isTickedByMe ? "var(--text-muted)" : "var(--text-primary)"
                        }}>
                          <input 
                            type="checkbox" 
                            checked={isTickedByMe}
                            disabled={!canModifyChecklist}
                            onChange={() => handleToggleChecklistItem(item.id)}
                            style={{ width: "16px", height: "16px" }}
                          />
                          <span style={{ fontWeight: 500, fontSize: "0.98rem" }}>{displayTitle}</span>
                        </label>

                        {canModifyChecklist && (!item.addedByEmail || item.addedByEmail === myEmail || isHost) && (
                          <button className="btn btn-danger" onClick={() => handleDeleteChecklistItem(item.id)} style={{ padding: "4px 8px", background: "none", border: "none" }}>
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* CREATE POLL MODAL */}
      {showPollModal && (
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
            maxWidth: "460px",
            padding: "35px",
            background: "var(--bg-secondary)",
            borderRadius: "20px"
          }}>
            <h3 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "20px" }}>Create Planning Poll</h3>
            
            <div className="input-group">
              <label className="input-label">Question</label>
              <input
                type="text"
                placeholder="e.g. Which hotel should we book?"
                className="input-field"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
              />
            </div>

            <div className="input-group" style={{ marginBottom: "25px" }}>
              <label className="input-label">Options</label>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {pollOptions.map((option, idx) => (
                  <div key={idx} style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="text"
                      placeholder={`Option ${idx + 1}`}
                      className="input-field"
                      value={option}
                      onChange={(e) => {
                        const newOps = [...pollOptions];
                        newOps[idx] = e.target.value;
                        setPollOptions(newOps);
                      }}
                    />
                    {pollOptions.length > 2 && (
                      <button 
                        type="button" 
                        className="btn btn-danger" 
                        onClick={() => {
                          const newOps = pollOptions.filter((_, i) => i !== idx);
                          setPollOptions(newOps);
                        }}
                        style={{ padding: "8px 12px" }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setPollOptions([...pollOptions, ""])}
                  style={{ alignSelf: "flex-start", padding: "6px 12px", fontSize: "0.8rem" }}
                >
                  <Plus size={12} /> Add option
                </button>
              </div>
            </div>

            <div className="input-group" style={{ marginBottom: "25px", display: "flex", alignItems: "center", gap: "8px" }}>
              <input
                type="checkbox"
                id="allow-multiple"
                checked={pollAllowMultiple}
                onChange={(e) => setPollAllowMultiple(e.target.checked)}
                style={{ cursor: "pointer", width: "18px", height: "18px", accentColor: "var(--accent-purple)" }}
              />
              <label htmlFor="allow-multiple" style={{ cursor: "pointer", fontSize: "0.95rem", color: "var(--text-secondary)", fontWeight: 500, userSelect: "none" }}>
                Allow multiple options (multi-select)
              </label>
            </div>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={() => { setShowPollModal(false); setPollQuestion(""); setPollOptions(["", ""]); setPollAllowMultiple(false); }}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCreatePoll}>
                Create Poll
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CELEBRATION BINGO MODAL */}
      {showCelebrationModal && celebrationData && (
        <div 
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(10, 5, 20, 0.9)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 4000,
            padding: "20px",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
          onClick={() => setShowCelebrationModal(false)}
        >
          <div 
            className="polaroid-frame"
            style={{
              width: "100%",
              maxWidth: "400px",
              cursor: "default",
            }}
            onClick={(e) => e.stopPropagation()} // prevent close on modal card click
          >
            <div style={{ position: "absolute", top: "-50px", left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap" }}>
              <span style={{ fontSize: "2.5rem", animation: "bounce 1s infinite" }}>🎉</span>
            </div>
            
            <img 
              src={celebrationData.photoUrl} 
              alt={celebrationData.text} 
              className="polaroid-image"
            />
            
            <div className="polaroid-caption">
              {celebrationData.text}
            </div>
            
            <div style={{ marginTop: "12px", borderTop: "1px solid #efefef", width: "100%", paddingTop: "12px", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
              <span style={{ color: "#4f46e5", fontWeight: 800, fontSize: "0.95rem" }}>CHALLENGE COMPLETED!</span>
              <span style={{ color: "#71717a", fontSize: "0.8rem", fontWeight: 600 }}>by {celebrationData.memberName}</span>
            </div>

            <button
              onClick={() => setShowCelebrationModal(false)}
              className="btn btn-primary"
              style={{
                marginTop: "20px",
                padding: "10px 24px",
                borderRadius: "20px",
                fontWeight: "bold",
                background: "linear-gradient(90deg, #4f46e5, #06b6d4)",
                boxShadow: "0 4px 12px rgba(79, 70, 229, 0.3)",
                border: "none",
                color: "white",
                cursor: "pointer",
                width: "100%",
              }}
            >
              Awesome! 🎉
            </button>
          </div>
        </div>
      )}



      {/* MOBILE BOTTOM NAVIGATION */}
      <div className="mobile-bottom-nav">
        <button className={activeTab === "route" ? "active" : ""} onClick={() => setActiveTab("route")}>
          <Navigation size={20} />
          <span>Route</span>
        </button>
        <button className={activeTab === "polls" ? "active" : ""} onClick={() => setActiveTab("polls")}>
          <BarChart3 size={20} />
          <span>Polls</span>
        </button>
        <button className={activeTab === "expenses" ? "active" : ""} onClick={() => setActiveTab("expenses")}>
          <PiggyBank size={20} />
          <span>Expenses</span>
        </button>
        <button className={activeTab === "checklist" ? "active" : ""} onClick={() => setActiveTab("checklist")}>
          <ListTodo size={20} />
          <span>Checklist</span>
        </button>
        <button className={activeTab === "members" ? "active" : ""} onClick={() => setActiveTab("members")}>
          <Users size={20} />
          <span>Members</span>
        </button>

        <button className={activeTab === "memories" ? "active" : ""} onClick={() => setActiveTab("memories")}>
          <Image size={20} />
          <span>Memories</span>
        </button>
        <button className={activeTab === "bingo" ? "active" : ""} onClick={() => setActiveTab("bingo")}>
          <Trophy size={20} />
          <span>Bingo</span>
        </button>
        {isHost && (
          <button className={activeTab === "host" ? "active" : ""} onClick={() => setActiveTab("host")}>
            <Shield size={20} />
            <span>Host</span>
          </button>
        )}
      </div>

      {/* Developer Popup Modal */}
      {showDevPopup && trip?.developerPopupImage && (
        <div className="crazy-vibe-overlay" style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 9999,
          padding: "20px"
        }}>
          <div style={{ position: "relative", maxWidth: "90vw", maxHeight: "90vh" }}>
            <button 
              onClick={() => setShowDevPopup(false)}
              style={{
                position: "absolute",
                top: "-20px",
                right: "-20px",
                background: "#ffffff",
                border: "none",
                color: "#ff007f",
                borderRadius: "50%",
                width: "44px",
                height: "44px",
                fontSize: "1.5rem",
                fontWeight: 900,
                cursor: "pointer",
                boxShadow: "0 0 15px rgba(255, 255, 255, 0.8)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10000
              }}
            >
              ✕
            </button>
            <img
              src={trip.developerPopupImage}
              alt="Developer Popup"
              className="crazy-vibe-image"
              style={{ maxWidth: "100%", maxHeight: "85vh", borderRadius: "20px" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

