import React, { useState, useEffect } from "react";
import { LayoutGrid, MessageSquare, BookOpen, FileText, Award, User, Settings, Info, Loader2, Sparkles } from "lucide-react";
import { UserProfile, LanguageCode, AppDocument } from "./types";
import { localDB } from "./lib/indexedDB";
import Dashboard from "./components/Dashboard";
import ChatPanel from "./components/ChatPanel";
import DocumentCenter from "./components/DocumentCenter";
import StudyNotes from "./components/StudyNotes";
import QuizGenerator from "./components/QuizGenerator";
import ProfilePanel from "./components/ProfilePanel";
import SettingsPanel from "./components/SettingsPanel";

export default function App() {
  const [activeTab, setActiveTab] = useState<"home" | "chat" | "docs" | "notes" | "quiz" | "profile" | "settings">("home");
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [speechSpeed, setSpeechSpeed] = useState(1.0);
  const [isLoading, setIsLoading] = useState(true);

  // Cross-panel dynamic references
  const [selectedDocRef, setSelectedDocRef] = useState<AppDocument | null>(null);

  // Sidebar counters
  const [counters, setCounters] = useState({
    notes: 0,
    docs: 0,
    quizzes: 0
  });

  useEffect(() => {
    initializeApplication();
  }, []);

  const initializeApplication = async () => {
    try {
      setIsLoading(true);

      // 1. Double check / Seed initial guest profile for immediate testing
      let profile = await localDB.getProfile("guest_user");
      if (!profile) {
        profile = {
          userId: "guest_user",
          name: "Amit Sharma",
          grade: "Grade 10",
          learningStreak: 3,
          questionsAsked: 14,
          quizzesTaken: 5,
          averageScore: 88,
          avatarUrl: "avatar1",
          bio: "10th Standard Student preparing for rural scholarship exams."
        };
        await localDB.saveProfile(profile);
      }
      setUserProfile(profile);

      // Seed mock sample study note if blank to help user preview
      const existingNotes = await localDB.getNotes(profile.userId);
      if (existingNotes.length === 0) {
        const sampleNote = {
          id: "note_sample_1",
          userId: profile.userId,
          title: "Introduction to Solar Cells",
          summary: "Solar cells are electrical devices that convert light energy directly into electricity via the photovoltaic effect.",
          keyConcepts: [
            "Photovoltaic Effect",
            "Silicon Semiconductors",
            "Doping (P-N junction)"
          ],
          definitions: [
            { term: "Photovoltaic", definition: "The generation of voltage and electric current in a material upon exposure to light." },
            { term: "Silicon", definition: "A chemical element with semiconducting properties, widely used in solar engineering." }
          ],
          importantFacts: [
            "First practical solar cell stood at 6% efficiency in 1954.",
            "Operates without mechanical wear and noiselessly."
          ],
          contentMarkdown: "Solar cells consist of p-type and n-type silicon layered together. Photons hitting the cell release electrons, generating circuit pathways.",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          isSynced: false
        };
        await localDB.saveNote(sampleNote);
      }

      await refreshCounters(profile.userId);

    } catch (e) {
      console.error("Initialization Failed:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshCounters = async (userId: string) => {
    const notes = await localDB.getNotes(userId);
    const docs = await localDB.getDocuments(userId);
    const quizzes = await localDB.getQuizzes(userId);

    setCounters({
      notes: notes.length,
      docs: docs.length,
      quizzes: quizzes.length
    });
  };

  // 2. TRIGGER DEMO TOPIC FROM DASHBOARD
  const handleTriggerDemoTopic = async (topic: string) => {
    if (!userProfile) return;
    setIsLoading(true);
    
    try {
      // Direct mock seeding of the clicked topic to avoid loading delays
      let seededNotesTitle = "";
      let descMarkdown = "";

      if (topic.includes("Trigonometric")) {
        seededNotesTitle = "Trigonometric Identites";
        descMarkdown = "Trigonometry involves sin, cos, and tan identities based on Pythagorean side relations: sin²θ + cos²θ = 1.";
      } else if (topic.includes("Photosynthesis")) {
        seededNotesTitle = "Photosynthesis Blueprint";
        descMarkdown = "Plants capture CO2 and H2O in chloroplasts yielding glucose sugars and Oxygen (O2) using solar photons.";
      } else if (topic.includes("Active")) {
        seededNotesTitle = "Grammar Voice Rules";
        descMarkdown = "Active voice details the subject executing verbs directly, while passive receives the object transitions.";
      } else {
        seededNotesTitle = "Indian Freedom Milestones";
        descMarkdown = "Detailed highlights of Mahatma Gandhi's Satyagraha struggles, 1930 salt march, and the Quit India campaign.";
      }

      const sampleSeeded = {
        id: `note_seeded_${Date.now()}`,
        userId: userProfile.userId,
        title: seededNotesTitle,
        summary: `Seeded Demo study material for: ${topic}`,
        keyConcepts: ["Syllabus Foundation", "Self-evaluation glossary"],
        definitions: [
          { term: "Primary Concept", definition: "Fundamental element required for rural board assessment criteria." }
        ],
        importantFacts: ["Direct access provided instantly."],
        contentMarkdown: descMarkdown,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isSynced: false
      };

      await localDB.saveNote(sampleSeeded);
      await refreshCounters(userProfile.userId);
      setActiveTab("notes");
      alert(`Demo Loaded! Opened Study Notes for: ${seededNotesTitle}`);

    } catch (e) {
      console.warn(e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetUserAll = async () => {
    setIsLoading(true);
    await localDB.clearAll();
    setUserProfile(null);
    await initializeApplication();
    setActiveTab("home");
    alert("Saarthi wiped and reset clean!");
  };

  const getLanguageTag = () => {
    switch (language) {
      case "hi": return "सारथी AI";
      case "mr": return "सारथी AI";
      default: return "Saarthi AI";
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#07090F] flex flex-col items-center justify-center text-slate-100 gap-3">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <p className="text-sm font-medium animate-pulse">Consulting Saarthi Engine...</p>
      </div>
    );
  }

  const activeUser = userProfile || {
    userId: "guest_user",
    name: "Guest Student",
    grade: "Grade 10",
    learningStreak: 1,
    questionsAsked: 0,
    quizzesTaken: 0,
    averageScore: 100,
    avatarUrl: "avatar1",
    bio: ""
  };

  return (
    <div className="min-h-screen bg-[#07090F] text-slate-100 flex flex-col md:flex-row font-sans overflow-hidden">
      
      {/* 1. DESKTOP PERMANENT SIDEBAR */}
      <aside className="hidden md:flex flex-col justify-between w-64 bg-[#0B0E17] border-r border-white/5 p-5 shrink-0 self-stretch">
        <div className="flex flex-col gap-6">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col items-start leading-none">
              <span className="font-bold text-sm tracking-tight text-white">{getLanguageTag()}</span>
              <span className="text-[9px] text-slate-500 font-mono mt-0.5 uppercase tracking-wider">Smart Assistant</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1 text-left">
            <button
              onClick={() => setActiveTab("home")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "home" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              Dashboard
            </button>
            <button
              onClick={() => setActiveTab("chat")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "chat" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              AI Chat
            </button>
            <button
              onClick={() => setActiveTab("docs")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "docs" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Study Materials
              <span className="ml-auto bg-white/5 border border-white/10 text-[9px] font-mono px-1.5 py-0.5 rounded text-slate-400">
                {counters.docs}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("notes")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "notes" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <FileText className="w-4 h-4" />
              Syllabus Notes
              <span className="ml-auto bg-white/5 border border-white/10 text-[9px] font-mono px-1.5 py-0.5 rounded text-slate-400">
                {counters.notes}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("quiz")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "quiz" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <Award className="w-4 h-4" />
              Mock Quizzes
              <span className="ml-auto bg-white/5 border border-white/10 text-[9px] font-mono px-1.5 py-0.5 rounded text-slate-400">
                {counters.quizzes}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("profile")}
              className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "profile" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <User className="w-4 h-4" />
              Profile Card
            </button>
          </nav>
        </div>

        {/* Settings button */}
        <button
          onClick={() => setActiveTab("settings")}
          className={`flex items-center gap-3 px-4 py-3 border-l-4 rounded-r-lg text-xs font-semibold transition text-left cursor-pointer ${
            activeTab === "settings" ? "bg-white/5 border-indigo-500 text-white" : "border-transparent text-slate-500 hover:bg-white/5 hover:text-slate-350 hover:text-slate-300"
          }`}
        >
          <Settings className="w-4 h-4" />
          Settings Configs
        </button>
      </aside>
      <header className="md:hidden flex justify-between items-center w-full bg-[#0B0E17] border-b border-white/5 px-4 py-3 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4.5 h-4.5 text-indigo-400 animate-spin" />
          <span className="font-bold text-sm tracking-tight text-white">{getLanguageTag()}</span>
        </div>
        
        <button
          onClick={() => setActiveTab("settings")}
          className="p-1.5 px-2 sm:px-3 bg-white/5 border border-white/10 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          <Settings className="w-4 h-4" />
        </button>
      </header>

      {/* CORE WORKSPACE ENTRY CONTAINER */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 pb-24 md:pb-6 self-stretch relative">
        {/* Atmospheric Backdrop */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_40%_20%,#1e1b4b,transparent_60%)] opacity-30 pointer-events-none z-0"></div>
        <div className="relative z-10 w-full h-full">
          {activeTab === "home" && (
            <Dashboard
              user={activeUser}
              notesCount={counters.notes}
              docsCount={counters.docs}
              quizzesCount={counters.quizzes}
              lang={language}
              onSelectAction={(tab) => {
                setActiveTab(tab);
                // Clear previous dynamic document references on manual navigation shifts
                setSelectedDocRef(null);
              }}
              onTriggerDemoTopic={handleTriggerDemoTopic}
            />
          )}

          {activeTab === "chat" && (
            <ChatPanel
              user={activeUser}
              lang={language}
              speed={speechSpeed}
              selectedDocForChat={selectedDocRef}
              onClearDocRef={() => setSelectedDocRef(null)}
            />
          )}

          {activeTab === "docs" && (
            <DocumentCenter
              user={activeUser}
              lang={language}
              onAskAIAboutDoc={(doc) => {
                setSelectedDocRef(doc);
                setActiveTab("chat");
              }}
              onGenerateNotesFromDoc={(doc) => {
                setSelectedDocRef(doc);
                setActiveTab("notes");
              }}
              onGenerateQuizFromDoc={(doc) => {
                setSelectedDocRef(doc);
                setActiveTab("quiz");
              }}
            />
          )}

          {activeTab === "notes" && (
            <StudyNotes
              user={activeUser}
              lang={language}
              selectedDocument={selectedDocRef}
              onClearDocumentRef={() => setSelectedDocRef(null)}
            />
          )}

          {activeTab === "quiz" && (
            <QuizGenerator
              user={activeUser}
              lang={language}
              selectedDocument={selectedDocRef}
              onClearDocumentRef={() => setSelectedDocRef(null)}
            />
          )}

          {activeTab === "profile" && (
            <ProfilePanel
              user={activeUser}
              lang={language}
              onUpdateProfile={(prof) => setUserProfile(prof)}
              onLogoutClick={() => setUserProfile(null)}
            />
          )}

          {activeTab === "settings" && (
            <SettingsPanel
              user={activeUser}
              lang={language}
              speed={speechSpeed}
              onUpdateLanguage={(lCode) => setLanguage(lCode)}
              onUpdateSpeed={(rSpeed) => setSpeechSpeed(rSpeed)}
              onResetUserData={handleResetUserAll}
            />
          )}
        </div>
      </main>

      {/* MOBILE BOTTOM NAVIGATION TABS */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#0B0E17] border-t border-white/5 px-2 py-2 flex justify-around items-center z-50">
        <button
          onClick={() => { setActiveTab("home"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "home" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          Home
        </button>
        <button
          onClick={() => { setActiveTab("chat"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "chat" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Chat
        </button>
        <button
          onClick={() => { setActiveTab("docs"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "docs" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Files
        </button>
        <button
          onClick={() => { setActiveTab("notes"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "notes" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <FileText className="w-4 h-4" />
          Notes
        </button>
        <button
          onClick={() => { setActiveTab("quiz"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "quiz" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <Award className="w-4 h-4" />
          Quiz
        </button>
        <button
          onClick={() => { setActiveTab("profile"); setSelectedDocRef(null); }}
          className={`flex flex-col items-center gap-1 p-1 text-[9px] font-bold cursor-pointer transition ${
            activeTab === "profile" ? "text-indigo-400 scale-105" : "text-slate-500"
          }`}
        >
          <User className="w-4 h-4" />
          Profile
        </button>
      </nav>

    </div>
  );
}
