import React, { useState, useEffect } from "react";
import { Settings, Languages, Volume2, Database, ShieldAlert, Cpu, Download, RefreshCw } from "lucide-react";
import { AppSettings, UserProfile, LanguageCode } from "../types";
import { localDB } from "../lib/indexedDB";
import { isFirebaseActive, syncQueueToCloud } from "../lib/firebaseUtils";

interface SettingsPanelProps {
  user: UserProfile;
  lang: LanguageCode;
  speed: number;
  onUpdateLanguage: (lang: LanguageCode) => void;
  onUpdateSpeed: (speed: number) => void;
  onResetUserData: () => void;
}

export default function SettingsPanel({
  user,
  lang,
  speed,
  onUpdateLanguage,
  onUpdateSpeed,
  onResetUserData,
}: SettingsPanelProps) {
  
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncCount, setSyncCount] = useState<number | null>(null);

  useEffect(() => {
    // 1. Capture beforeinstallprompt event for PWA
    const handleInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener("beforeinstallprompt", handleInstallPrompt);

    // Check if app is open as standalone
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      alert("Saarthi AI Installer is ready! If not showing, please tap 'Add to Home Screen' in your browser settings.");
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  const handleForcedSync = async () => {
    if (!isFirebaseActive()) {
      alert("Firebase setup is currently disconnected or pending. All records are safe in browser offline cache!");
      return;
    }
    try {
      setIsSyncing(true);
      const count = await syncQueueToCloud(user.userId);
      setSyncCount(count);
      alert(`Synchronized successfully! ${count} backlog study records updated directly in Cloud Firestore.`);
    } catch (e) {
      alert("Internet connection dropped. Synchronization parked.");
    } finally {
      setIsSyncing(false);
    }
  };

  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="flex flex-col gap-6 text-left max-w-2xl mx-auto p-1 md:p-4 font-sans">
      <div className="flex items-center gap-3 border-b border-zinc-900 pb-4">
        <Settings className="w-5 h-5 text-indigo-500" />
        <h1 className="text-base md:text-lg font-bold text-zinc-100">
          {getText("Configure Saarthi Settings", "सारथी सेटिंग्स", "सारथी नियंत्रक")}
        </h1>
      </div>

      {/* 1. LANGUAGE SELECTOR */}
      <div className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-indigo-400" />
          <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
            {getText("App Language", "ऐप की भाषा", "ऍपची भाषा")}
          </h2>
        </div>
        <p className="text-xs text-zinc-500 leading-snug">
          {getText(
            "Configure default language templates. This feeds study summaries, voice guidance, and quiz structures.",
            "डिफ़ॉल्ट भाषा को कस्टमाइज़ करें। इससे सारांश, आवाज और क्विज की भाषा प्रभावित होगी।",
            "ऍपची भाषा बदला. यामुळे सारांश, आवाज आणि चाचणी भाषा बदलेल."
          )}
        </p>

        <div className="grid grid-cols-3 gap-3">
          {(["en", "hi", "mr"] as const).map((lCode) => (
            <button
              key={lCode}
              onClick={() => onUpdateLanguage(lCode)}
              className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                lang === lCode
                  ? "border-indigo-500 bg-indigo-950/10 text-indigo-300"
                  : "border-zinc-820 bg-zinc-950 hover:bg-zinc-900 text-zinc-400"
              }`}
            >
              <span className="text-xs font-bold leading-none">
                {lCode === "en" ? "English" : lCode === "hi" ? "हिन्दी" : "मराठी"}
              </span>
              <span className="text-[10px] opacity-75 font-mono">
                {lCode === "en" ? "en-IN" : lCode === "hi" ? "hi-IN" : "mr-IN"}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. TEXT-TO-SPEECH SOUND OPTIONS */}
      <div className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-indigo-400" />
          <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wilder">
            {getText("Speech Synthesis Rate", "आवाज की गति", "आवाज गती")}
          </h2>
        </div>
        <p className="text-xs text-zinc-500 leading-snug">
          {getText(
            "Change the talking frequency rate of the voicing assistant for self-guided study sheets.",
            "नोट्स और उत्तरों को जोर से पढ़ने के लिए बात करने की गति को कस्टमाइज़ करें।",
            "पुस्तके आणि उत्तरे ऐकण्यासाठी बोलण्याची गती बदला."
          )}
        </p>

        <div className="flex items-center gap-4">
          <input
            type="range"
            min="0.5"
            max="2.0"
            step="0.1"
            value={speed}
            onChange={(e) => onUpdateSpeed(parseFloat(e.target.value))}
            className="flex-1 accent-indigo-500 bg-zinc-950 h-1.5 rounded-lg appearance-none cursor-pointer"
          />
          <span className="text-xs font-bold text-indigo-400 font-mono bg-zinc-950 p-2 border border-zinc-805 rounded-md min-w-[50px] text-center">
            {speed.toFixed(1)}x
          </span>
        </div>
      </div>

      {/* 3. CLOUD BACKUP SYNC MANAGER */}
      <div className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-indigo-400" />
          <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
            {getText("Firebase Sync Manager", "फायरबेस सिंक प्रबंधक", "फायरबेस सिंक व्यवस्थापक")}
          </h2>
        </div>
        <p className="text-xs text-zinc-500 leading-snug">
          {getText(
            "Manual check of locally cached worksheet sync states. Safe offline data parameters are synchronized upon link updates.",
            "स्थानीय नोट्स को फायरबेस क्लाउड पर सिंक करें।",
            "तुमच्या अभ्यासाचा सर्व डेटा फायरबेस क्लाउड वर जतन करा."
          )}
        </p>

        <div className="flex flex-col md:flex-row gap-3 justify-between items-start md:items-center">
          <div className="text-xs text-zinc-400">
            Status:{" "}
            {isFirebaseActive() ? (
              <span className="text-emerald-400 font-bold font-mono">Linked & Authenticated</span>
            ) : (
              <span className="text-amber-500 font-bold font-mono">Offline-First IndexedDB Standby</span>
            )}
          </div>
          <button
            onClick={handleForcedSync}
            disabled={isSyncing}
            className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 font-bold text-xs rounded-lg cursor-pointer disabled:opacity-40 shadow transition-all"
          >
            {isSyncing ? "Syncing..." : "Sync Notes to Cloud Now"}
          </button>
        </div>
      </div>

      {/* 4. PROGRESSIVE WEB APP INSTALL PORTAL */}
      <div className="bg-[#0B0E17]/80 border border-white/5 p-5 rounded-2xl flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-indigo-400" />
          <h2 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
            {getText("Install Native PWA APP", "ऐप इन्स्टॉल करें", "ऍपची स्थापना करा")}
          </h2>
        </div>
        <p className="text-xs text-zinc-500 leading-snug">
          {getText(
            "Saarthi operates fully standalone. Click install to add on your android background launcher or desktop taskbar without browsers.",
            "सारथी को सीधे अपने फोन या कंप्यूटर पर एक नेटिव ऐप के रूप में इंस्टॉल करने के लिए बटन दबाएं।",
            "थेट मोबाईल वर किंवा कॉम्प्युटर वर ऍप इन्स्टॉल करण्यासाठी खालील बटण दाबा."
          )}
        </p>

        <div className="flex justify-between items-center bg-zinc-950 p-3 rounded-xl border border-zinc-900">
          <span className="text-[11px] text-zinc-400 font-mono">
            {isInstalled ? "App Installed Successfully 📲" : "Standalone Launcher Ready"}
          </span>
          {!isInstalled && (
            <button
              onClick={handleInstallClick}
              className="flex items-center gap-1 px-3.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-indigo-400 text-zinc-200 rounded-lg text-xs font-bold border border-zinc-700/60 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {getText("Install on Device", "डिवाइस पर इंस्टॉल करें", "मोबाईल वर इंस्टॉल करा")}
            </button>
          )}
        </div>
      </div>

      {/* 5. DANGER RESET CLEAR LOCAL DESTRUCTION CACHES */}
      <div className="bg-red-950/10 border border-red-900/20 p-5 rounded-2xl flex flex-col gap-4 mt-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-400" />
          <h2 className="text-xs font-bold text-red-300 uppercase class tracking-wider">
            {getText("Danger Zone", "खतरनाक क्षेत्र", "धोकादायक क्षेत्र")}
          </h2>
        </div>
        <p className="text-xs text-zinc-500 leading-snug">
          {getText(
            "Deletes all locally active IndexedDB study cards, files transcribes, history logs, and setting parameters irreversibly.",
            "स्थानीय डेटा और नोट्स को पूरी तरह से हटा दें। यह क्रिया अपरिवर्तनीय है।",
            "मोबाईल मधील सर्व अभ्यासाचे जुने रेकॉर्ड्स डिलीट करा. हे पुन्हा मिळणार नाही."
          )}
        </p>

        <button
          onClick={() => {
            if (confirm("Are you sure you want to clean wipe all local indexedDB caches and reset Saarthi? This is irreversible!")) {
              onResetUserData();
            }
          }}
          className="w-full text-center py-2.5 px-4 bg-red-950/40 border border-red-900/50 text-red-400 hover:bg-red-950/80 rounded-lg text-xs font-bold transition-all cursor-pointer"
        >
          {getText("Clear Local Storage & Recents", "सभी डेटा को साफ करें", "सर्व डेटा नष्ट करा")}
        </button>
      </div>

    </div>
  );
}
