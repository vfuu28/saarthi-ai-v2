import React, { useState } from "react";
import { User, LogIn, LogOut, Mail, Lock, UserPlus, KeyRound, Award, BookOpen, AlertCircle, Sparkles } from "lucide-react";
import { UserProfile, LanguageCode } from "../types";
import { localDB } from "../lib/indexedDB";
import { isFirebaseActive, auth } from "../lib/firebaseUtils";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "firebase/auth";

interface ProfilePanelProps {
  user: UserProfile;
  lang: LanguageCode;
  onUpdateProfile: (profile: UserProfile | any) => void;
  onLogoutClick?: () => void;
}

export default function ProfilePanel({
  user,
  lang,
  onUpdateProfile,
  onLogoutClick,
}: ProfilePanelProps) {
  
  const [profileName, setProfileName] = useState(user.name);
  const [profileGrade, setProfileGrade] = useState(user.grade);
  const [profileBio, setProfileBio] = useState(user.bio || "");
  const [selectedAvatar, setSelectedAvatar] = useState(user.avatarUrl || "avatar1");

  // Firebase auth forms details
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [authProgress, setAuthProgress] = useState(false);

  const avatars = [
    { id: "avatar1", emoji: "🎓", label: "Scholar" },
    { id: "avatar2", emoji: "🧭", label: "Explorer" },
    { id: "avatar3", emoji: "🚀", label: "Innovator" },
    { id: "avatar4", emoji: "🎨", label: "Creator" },
    { id: "avatar5", emoji: "🧠", label: "Thinker" },
    { id: "avatar6", emoji: "🔬", label: "Scientist" }
  ];

  const gradesList = [
    "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"
  ];

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UserProfile = {
      ...user,
      name: profileName,
      grade: profileGrade,
      bio: profileBio,
      avatarUrl: selectedAvatar
    };

    await localDB.saveProfile(updated);
    onUpdateProfile(updated);
    alert("Profile configurations saved successfully!");
  };

  const handleFirebaseAuthAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFirebaseActive()) {
      alert("Firebase credentials are pending cloud provisioning. Try again later!");
      return;
    }
    if (!email || !password) {
      alert("Please specify email and password.");
      return;
    }

    try {
      setAuthProgress(true);
      if (isSignUp) {
        // Register flow
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const signedInUser = userCredential.user;
        
        const localProf: UserProfile = {
          userId: signedInUser.uid,
          email: signedInUser.email || email,
          name: profileName || signedInUser.email?.split("@")[0] || "Student",
          grade: profileGrade,
          learningStreak: 1,
          questionsAsked: 0,
          quizzesTaken: 0,
          averageScore: 100,
          avatarUrl: selectedAvatar,
          bio: profileBio
        };
        await localDB.saveProfile(localProf);
        onUpdateProfile(localProf);
        alert(`Account created successfully! Welcome, ${localProf.name}!`);
      } else {
        // Login flow
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const signedInUser = userCredential.user;

        // Pull previous profile if available
        const currentProfile = await localDB.getProfile(signedInUser.uid);
        if (currentProfile) {
          onUpdateProfile(currentProfile);
        } else {
          const freshProf: UserProfile = {
            userId: signedInUser.uid,
            email: signedInUser.email || email,
            name: signedInUser.email?.split("@")[0] || "Student",
            grade: "Grade 10",
            learningStreak: 1,
            questionsAsked: 0,
            quizzesTaken: 0,
            averageScore: 100,
            avatarUrl: "avatar1",
            bio: ""
          };
          await localDB.saveProfile(freshProf);
          onUpdateProfile(freshProf);
        }
        alert("Logged in successfully to cloud sync!");
      }
    } catch (err: any) {
      console.error(err);
      alert(`FireAuth Action failed: ${err.message || "Invalid credentials"}`);
    } finally {
      setAuthProgress(false);
    }
  };

  const handleSignOutAction = async () => {
    if (isFirebaseActive()) {
      await signOut(auth);
    }
    if (onLogoutClick) {
      onLogoutClick();
    }
    alert("Logged out of session.");
  };

  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-1 md:p-4 text-left font-sans">
      
      {/* LEFT PORTION: Client profile detailer */}
      <form onSubmit={handleProfileSave} className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-zinc-900 pb-3 mb-1">
          <User className="w-5 h-5 text-indigo-500" />
          <h2 className="text-sm font-bold text-zinc-200">
            {getText("Student Profile Card", "छात्र प्रोफ़ाइल", "विद्यार्थी माहिती")}
          </h2>
        </div>

        {/* AVATAR GRID PICKER */}
        <div className="flex flex-col gap-2">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Pick Avatar Icon</label>
          <div className="grid grid-cols-6 gap-2 w-full">
            {avatars.map((av) => (
              <button
                type="button"
                key={av.id}
                onClick={() => setSelectedAvatar(av.id)}
                className={`p-2.5 rounded-xl border text-center text-xl transition-all cursor-pointer ${
                  selectedAvatar === av.id
                    ? "border-indigo-500 bg-indigo-950/10 scale-105"
                    : "border-zinc-800 bg-zinc-950 hover:bg-zinc-900"
                }`}
                title={av.label}
              >
                {av.emoji}
              </button>
            ))}
          </div>
        </div>

        {/* NAME ENTRY */}
        <div className="flex flex-col gap-1.5 mt-1">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Student Name</label>
          <input
            type="text"
            required
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800/80 px-3 py-2 text-xs rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80"
          />
        </div>

        {/* GRADE DROPDOWN SELECTION */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Syllabus Grade</label>
          <select
            value={profileGrade}
            onChange={(e) => setProfileGrade(e.target.value as any)}
            className="w-full bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 cursor-pointer"
          >
            {gradesList.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
        </div>

        {/* BIO BIO FIELD */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Learning Bio</label>
          <textarea
            rows={2}
            value={profileBio}
            placeholder="e.g. Preparing for CBSE Board Exams"
            onChange={(e) => setProfileBio(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80"
          />
        </div>

        <button
          type="submit"
          className="w-full text-center py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 font-bold text-xs rounded-xl text-white cursor-pointer transition-all shadow shadow-indigo-500/5 mt-2"
        >
          Save Student Changes
        </button>
      </form>

      {/* RIGHT PORTION: FireAuth credentials or Standalone profile */}
      <div className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2 border-b border-zinc-900 pb-3 mb-1">
          <KeyRound className="w-5 h-5 text-indigo-500" />
          <h2 className="text-sm font-bold text-zinc-200">
            {getText("Saarthi Cloud Synchronization", "क्लाउड क्रेडेंशियल्स", "क्लाउड खाते माहिती")}
          </h2>
        </div>

        {/* Firebase logged in details card */}
        {user.email && user.userId !== "guest_user" ? (
          <div className="flex flex-col gap-5 h-full justify-between py-2 text-left">
            <div className="flex flex-col gap-3 bg-zinc-950 p-4 border border-zinc-90 w-full rounded-xl">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">☁️</span>
                <div className="flex flex-col text-left">
                  <span className="text-xs font-bold text-zinc-200 truncate">{user.email}</span>
                  <span className="text-[10px] text-emerald-400 font-mono">Linked with Cloud Firestore</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center border-t border-zinc-900 pt-3 mt-1.5 font-mono text-[10px] text-zinc-500">
                <div className="flex flex-col">
                  <strong>{user.questionsAsked}</strong>
                  <span>Queries</span>
                </div>
                <div className="flex flex-col">
                  <strong>{user.quizzesTaken}</strong>
                  <span>Quizzes</span>
                </div>
                <div className="flex flex-col">
                  <strong>{user.learningStreak} days</strong>
                  <span>Streak</span>
                </div>
              </div>
            </div>

            <button
              onClick={handleSignOutAction}
              className="w-full text-center py-2 px-4 bg-zinc-800 hover:bg-zinc-7 hover:text-red-400 text-zinc-300 rounded-lg text-xs font-bold transition-all border border-zinc-750 cursor-pointer"
            >
              Sign Out of Cloud
            </button>
          </div>
        ) : (
          /* Firebase Auth forms log input */
          <form onSubmit={handleFirebaseAuthAction} className="flex flex-col gap-3.5 text-left py-1">
            <p className="text-xs text-zinc-500 leading-snug">
              {getText(
                "Establish Cloud Sync logs. If Firebase Auth rules are pending activation, you can continue offline as Guest.",
                "नोट्स को अन्य उपकरणों पर सिंक करने के लिए क्रेडेंशियल दर्ज करें। आप गेस्ट के रूप में ऑफ़लाइन जारी रख सकते हैं।",
                "डेटा बॅकअप ठेवण्यासाठी लॉगिन करा. आपण गेस्ट म्हणून ऑफलाईन वापर चालू ठेवू शकता."
              )}
            </p>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-zinc-650" />
                <input
                  type="email"
                  placeholder="e.g. rahul@school.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-840 pl-9 pr-3 py-2 text-xs rounded-lg text-zinc-200 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Secure Password</label>
              <div className="relative">
                <Lock className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-zinc-650" />
                <input
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-840 pl-9 pr-3 py-2 text-xs rounded-lg text-zinc-200 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authProgress}
              className="w-full text-center py-2 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-indigo-400 border border-zinc-700/60 text-xs font-bold cursor-pointer disabled:opacity-40 shadow transition-all"
            >
              {authProgress ? (
                "Authenticating..."
              ) : isSignUp ? (
                <span className="flex items-center justify-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5" /> Register Student Account
                </span>
              ) : (
                <span className="flex items-center justify-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5" /> Sign In to Cloud Sync
                </span>
              )}
            </button>

            <div className="text-center pt-1 border-t border-zinc-900 mt-1">
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-xs text-indigo-400 hover:text-indigo-200 underline cursor-pointer"
              >
                {isSignUp ? "Already have a cloud account? Sign In" : "Need a syllabus sync account? Register"}
              </button>
            </div>
          </form>
        )}
      </div>

    </div>
  );
}
