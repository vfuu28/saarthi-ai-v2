import React from "react";
import { Award, FileText, Upload, Sparkles, Flame, HelpCircle, MessageSquare, ArrowRight, BookOpen, LineChart, Cpu, LayoutGrid } from "lucide-react";
import { UserProfile, LanguageCode } from "../types";

interface DashboardProps {
  user: UserProfile;
  notesCount: number;
  docsCount: number;
  quizzesCount: number;
  lang: LanguageCode;
  onSelectAction: (tabName: "chat" | "docs" | "notes" | "quiz") => void;
  onTriggerDemoTopic: (topic: string) => void;
}

export default function Dashboard({
  user,
  notesCount,
  docsCount,
  quizzesCount,
  lang,
  onSelectAction,
  onTriggerDemoTopic,
}: DashboardProps) {

  // Localized text translations helper
  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  const demoTopics = [
    {
      subject: getText("Mathematics", "गणित", "गणित"),
      topic: "Trigonometric Identites & Pythagorean Theorem",
      desc: getText("Sine, Cosine, Angles, and Formulas", "त्रिकोणमिति और सूत्र", "त्रिकोणमितीय सूत्र आणि नियम"),
      color: "from-blue-600/30 to-indigo-600/10 border-blue-900/40 text-blue-300"
    },
    {
      subject: getText("Science", "विज्ञान", "विज्ञान"),
      topic: "Photosynthesis & Solar Energy Absorption",
      desc: getText("Chloroplasts, Carbon cycles, and plant glucose", "प्रकाश संश्लेषण और पौधे", "वनस्पतींमधील प्रकाशसंश्लेषण प्रक्रिया"),
      color: "from-emerald-600/30 to-teal-600/10 border-emerald-900/40 text-emerald-300"
    },
    {
      subject: getText("English", "अंग्रेजी", "इंग्रजी"),
      topic: "Active vs Passive Voice grammar and syntax",
      desc: getText("Grammatical sentence building rules", "सक्रिय और निष्क्रिय वाक्य व्याकरण", "ऍक्टिव्ह आणि पॅसिव्ह व्हॉईस नियम"),
      color: "from-amber-600/30 to-orange-600/10 border-amber-900/40 text-amber-300"
    },
    {
      subject: getText("Social Studies", "सामाजिक विज्ञान", "सामाजिक शास्त्रे"),
      topic: "The Indian Freedom Movement & Independence",
      desc: getText("Satyagraha, Mahatma Gandhi, and history timeline", "भारतीय स्वतंत्रता संग्राम का इतिहास", "भारतीय स्वातंत्र्य लढा इतिहास"),
      color: "from-red-600/30 to-pink-600/10  border-red-900/40 text-red-300"
    }
  ];

  return (
    <div className="flex flex-col gap-6 text-left p-1 md:p-4">
      {/* WELCOME BAR */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center w-full bg-gradient-to-r from-indigo-950/40 to-slate-900/10 p-5 rounded-2xl border border-white/5 backdrop-blur-md gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <Cpu className="w-6 h-6 text-indigo-400 animate-pulse" />
            {getText("Namaste", "नमस्ते", "नमस्कार")}, {user.name || "Student"}!
          </h1>
          <p className="text-xs text-zinc-405 text-slate-400 mt-1">
            {getText(
              "Welcome to Saarthi AI — your smart learning companion.",
              "सारथी एआई में आपका स्वागत है — आपका ऑफलाइन शैक्षणिक साथी।",
              "सारथी एआय मध्ये आपले स्वागत आहे — तुमचा अभ्यास मार्गदर्शक."
            )}{" "}
            ({user.grade})
          </p>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-1.5 bg-indigo-950/20 border border-indigo-500/20 text-indigo-300 text-xs rounded-xl font-bold animate-pulse">
          <Flame className="w-4 h-4 fill-indigo-500 text-indigo-500" />
          <span>{user.learningStreak} {getText("Days Streak!", "दिनों का लय!", "दिवसांचे सातत्य!")}</span>
        </div>
      </div>

      {/* METRIC STATISTICS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 md:gap-4">
        {/* Flame Streak */}
        <div className="bg-[#0B0E17]/80 border border-white/5 p-4 rounded-xl flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Learning Streak</span>
            <Flame className="w-4 h-4 text-indigo-400 fill-indigo-400/30" />
          </div>
          <span className="text-xl md:text-2xl font-bold text-slate-100">{user.learningStreak} {getText("days", "दिन", "दिवस")}</span>
          <span className="text-[10px] text-slate-500 mt-1 block">Consecutive study days</span>
        </div>

        {/* Notes counter */}
        <div 
          onClick={() => onSelectAction("notes")}
          className="bg-[#0B0E17]/80 border border-white/5 p-4 rounded-xl flex flex-col gap-1 hover:border-indigo-500/30 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Notes generated</span>
            <FileText className="w-4 h-4 text-indigo-400" />
          </div>
          <span className="text-xl md:text-2xl font-bold text-slate-100">{notesCount} {getText("sheets", "पत्रक", "पत्रक")}</span>
          <span className="text-[10px] text-slate-500 mt-1 block">Click to read notes</span>
        </div>

        {/* Document files counters */}
        <div 
          onClick={() => onSelectAction("docs")}
          className="bg-[#0B0E17]/80 border border-white/5 p-4 rounded-xl flex flex-col gap-1 hover:border-indigo-500/30 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Source Files</span>
            <Upload className="w-4 h-4 text-emerald-400" />
          </div>
          <span className="text-xl md:text-2xl font-bold text-slate-100">{docsCount} {getText("docs", "फाइलें", "फाईल्स")}</span>
          <span className="text-[10px] text-slate-500 mt-1 block">Click to upload material</span>
        </div>

        {/* Quizzes Taken */}
        <div 
          onClick={() => onSelectAction("quiz")}
          className="bg-[#0B0E17]/80 border border-white/5 p-4 rounded-xl flex flex-col gap-1 hover:border-indigo-500/30 cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Quizzes Solved</span>
            <HelpCircle className="w-4 h-4 text-blue-400" />
          </div>
          <span className="text-xl md:text-2xl font-bold text-slate-100">{quizzesCount} {getText("quizzes", "क्विज", "परीक्षा")}</span>
          <span className="text-[10px] text-slate-500 mt-1 block">Accuracy: {user.averageScore}%</span>
        </div>

        {/* AI queries asked */}
        <div 
          onClick={() => onSelectAction("chat")}
          className="bg-[#0B0E17]/80 border border-white/5 p-4 rounded-xl flex grid-cols-1 flex-col gap-1 hover:border-indigo-500/30 cursor-pointer transition-all col-span-2 lg:col-span-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Topics Explored</span>
            <MessageSquare className="w-4 h-4 text-violet-400" />
          </div>
          <span className="text-xl md:text-2xl font-bold text-slate-100">{user.questionsAsked} {getText("asked", "पूछे गए", "विचारलेले")}</span>
          <span className="text-[10px] text-slate-500 mt-1 block">Click to open Chat board</span>
        </div>
      </div>

      {/* BENCHMARK / DEMO KNOWLEDGE BASE BANNER */}
      <div className="flex flex-col gap-3.5 bg-[#0B0E17]/80 p-5 rounded-2xl border border-white/5">
        <div className="flex justify-between items-center pb-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-200">
              {getText("Demo Mode: Quick Study Guides", "डेमो मोड: त्वरित अध्ययन गाइड्स", "डेमो मोड: जलद अभ्यास मार्गदर्शक")}
            </h2>
          </div>
          <span className="font-mono text-[9px] bg-indigo-950/20 border border-indigo-500/20 text-indigo-400 font-bold px-2 py-0.5 rounded uppercase">
            Test Instantly
          </span>
        </div>
        <p className="text-xs text-slate-400 max-w-2xl leading-relaxed mt-0.5">
          {getText(
            "Test Saarthi AI immediately without typing! Click on any syllabus topic card below to automatically load custom AI study guides, summaries, and assessments.",
            "बिना टाइप किए तुरंत टेस्ट करें! नीचे दी गई किसी भी अध्ययन कार्ड पर क्लिक करके त्वरित नोट्स बनायें या चैट शुरू करें।",
            "काहीही टाईप न करता त्वरित अभ्यास सुरू करा! खाली दिलेल्या कोणत्याही कार्ड वर क्लिक करून अभ्यास साहित्य तयार करा."
          )}
        </p>

        {/* CARDS FEED */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
          {demoTopics.map((item, idx) => (
            <div
              key={idx}
              onClick={() => onTriggerDemoTopic(item.topic)}
              className={`p-4 bg-gradient-to-br ${item.color} border rounded-xl flex flex-col justify-between items-start text-left cursor-pointer hover:scale-[1.02] hover:border-indigo-500/30 transition-all min-h-[125px]`}
              title="Click to generate nodes"
            >
              <div className="flex flex-col gap-1 w-full text-left">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-85 block">{item.subject}</span>
                <span className="text-xs font-bold text-slate-100 mt-1 leading-snug line-clamp-2">{item.topic}</span>
              </div>
              <div className="flex justify-between items-center w-full mt-3 pt-2 border-t border-white/5">
                <span className="text-[10px] opacity-75 truncate max-w-[120px]">{item.desc}</span>
                <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 text-indigo-450 text-indigo-400" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* OFFLINE FEATURE GUIDE ACCENT CONTAINER */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Performance card */}
        <div className="bg-[#0B0E17]/85 border border-white/5 p-5 rounded-2xl flex items-start gap-4">
          <div className="p-3 bg-[#07090F] border border-white/5 text-indigo-400 rounded-xl">
            <LineChart className="w-5 h-5 animate-pulse" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-300">
              {getText("Comprehensive Stats", "समग्र प्रदर्शन", "एकूण कामगिरी")}
            </span>
            <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed">
              {getText(
                "Your details are tracked locally. Solve additional quizzes to improve your correct answers metrics on your study card.",
                "क्विज हल करें और अपनी सटीकता दर में सुधार करें। सभी आंकड़े स्थानीय रूप से संग्रहीत होते हैं।",
                "चाचणी सोडवून चांगली प्रगती करा. सर्व आकडेवारी जतन केली आहे."
              )}
            </p>
          </div>
        </div>

        {/* Offline notice */}
        <div className="bg-[#0B0E17]/85 border border-white/5 p-5 rounded-2xl flex items-start gap-4">
          <div className="p-3 bg-[#07090F] border border-white/5 text-emerald-400 rounded-xl">
            <Cpu className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-slate-300">
              {getText("Rural Internet Guard", "ग्रामीण ऑफलाइन सुविधा", "ऑफलाईन अभ्यास प्रणाली")}
            </span>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              {getText(
                "Saarthi operates fully offline! Notes, file lists, quiz cards, and settings are saved on cache. Pushes to cloud automatically when internet is available.",
                "यह ऐप पूरी तरह से ऑफलाइन काम करता है! इंटरनेट आने पर सारा डेटा अपने आप क्लाउड पर सिंक हो जाता है।",
                "सारथी इंटरनेट नसतानाही पूर्ण काम करते! डेटा आल्यावर क्लाउड वर सिंक होईल."
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
