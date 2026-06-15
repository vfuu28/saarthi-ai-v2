import React, { useState, useEffect, useRef } from "react";
import { MessageSquare, Send, Trash2, Edit3, Plus, Copy, Sparkles, AlertCircle, RefreshCw, Save, Loader2, BookOpen, Check } from "lucide-react";
import { ChatMessage, ChatSession, UserProfile, LanguageCode, AppDocument, Note } from "../types";
import { localDB } from "../lib/indexedDB";
import { queueSyncAction } from "../lib/firebaseUtils";

// Helper utility to verify actual internet reachability (bypasses local false-positives from connected WiFi with no backhaul)
const checkActualInternetReachability = async (): Promise<boolean> => {
  if (!navigator.onLine) return false;
  
  const controller = new AbortController();
  // 3.5s timeout is ample for a lightweight JSON/GET ping, yet responsive enough for quick online/offline transition
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  
  try {
    const response = await fetch(`/api/health?t=${Date.now()}`, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "Cache-Control": "no-cache",
        "Pragma": "no-cache"
      }
    });
    clearTimeout(timeoutId);
    return response.ok;
  } catch (error) {
    clearTimeout(timeoutId);
    console.warn("Actual internet reachability check failed (offline mode fallback activated):", error);
    return false;
  }
};

interface ChatPanelProps {
  user: UserProfile;
  lang: LanguageCode;
  selectedDocForChat?: AppDocument | null;
  onClearDocRef?: () => void;
  speed?: number;
}

export default function ChatPanel({
  user,
  lang,
  selectedDocForChat,
  onClearDocRef,
  speed = 1.0,
}: ChatPanelProps) {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChat, setActiveChat] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Rename thread states
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");

  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Suggested questions based on grade and subject
  const suggestedQuestions = [
    { text: "Explain Photosynthesis in simple terms", hi: "प्रकाश संश्लेषण को आसान शब्दों में समझाएं", mr: "प्रकाश संश्लेषण सोप्या भाषेत स्पष्ट करा" },
    { text: "What is the Pythagorean Theorem?", hi: "पाइथागोरस प्रमेय क्या है?", mr: "पायथागोरसचा सिद्धांत काय आहे?" },
    { text: "Give me active and passive voice examples", hi: "सक्रिय और निष्क्रिय वाक्य के उदाहरण दें", mr: "ऍक्टिव्ह आणि पॅसिव्ह व्हॉईस उदाहरणे द्या" },
    { text: "Tell me about Indian Independence history", hi: "भारतीय स्वतंत्रता इतिहास के बारे में बताएं", mr: "भारतीय स्वातंत्र्याचा इतिहास सांगा" }
  ];

  useEffect(() => {
    // Listen to offline/online events
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    loadChats();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [user.userId]);

  useEffect(() => {
    if (activeChat) {
      loadMessages(activeChat.id);
    } else {
      setMessages([]);
    }
  }, [activeChat]);

  // Handle document references
  useEffect(() => {
    if (selectedDocForChat) {
      handleStartNewChat(`Study Doc: ${selectedDocForChat.title}`);
    }
  }, [selectedDocForChat]);

  const loadChats = async () => {
    const list = await localDB.getChats(user.userId);
    setChats(list);
    if (list.length > 0 && !activeChat) {
      setActiveChat(list[0]);
    }
  };

  const loadMessages = async (chatId: string) => {
    const msgs = await localDB.getMessages(chatId);
    setMessages(msgs);
    scrollToBottom();
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  // 1. START NEW CHAT THREAD
  const handleStartNewChat = async (customTitle?: string) => {
    const title = customTitle || `${getText("New Conversation", "नई बातचीत", "नवीन चर्चा")} #${chats.length + 1}`;
    const newChat: ChatSession = {
      id: `chat_${Date.now()}`,
      userId: user.userId,
      title,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isSynced: false
    };

    await localDB.saveChat(newChat);
    await queueSyncAction(user.userId, "create", "chats", newChat.id, newChat);

    setChats(prev => [newChat, ...prev]);
    setActiveChat(newChat);
    setMessages([]);
    
    if (onClearDocRef) onClearDocRef();
  };

  // 2. DELETE CHAT THREAD
  const handleDeleteChat = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this chat conversation?")) return;

    await localDB.deleteChat(chatId);
    await queueSyncAction(user.userId, "delete", "chats", chatId, null);

    setChats(prev => prev.filter(c => c.id !== chatId));
    if (activeChat?.id === chatId) {
      setActiveChat(null);
    }
  };

  // 3. RENAME THREADS
  const handleRenameSave = async (chatId: string) => {
    if (!renameTitle.trim()) return;
    const all = await localDB.getChats(user.userId);
    const match = all.find(c => c.id === chatId);
    if (match) {
      const updated: ChatSession = {
        ...match,
        title: renameTitle,
        updatedAt: new Date().toISOString()
      };
      await localDB.saveChat(updated);
      await queueSyncAction(user.userId, "update", "chats", chatId, updated);
      
      setChats(prev => prev.map(c => c.id === chatId ? updated : c));
      if (activeChat?.id === chatId) {
        setActiveChat(updated);
      }
    }
    setEditingChatId(null);
  };

  // 4. OFFLINE HEURISTIC KNOWLEDGE BASE SYSTEM
  const getOfflineFallbackResponse = (message: string): string => {
    const msg = message.toLowerCase();
    
    // Mathematics Mathematics Rule matches
    if (msg.includes("math") || msg.includes("pythagor") || msg.includes("trigonom") || msg.includes("triangl") || msg.includes("प्रमेय") || msg.includes("गणित")) {
      return `**[OFFLINE RECOLLECTION - MATHEMATICS]**
The **Pythagorean Theorem** states that in any right-angled triangle, the square of the hypotenuse ($c$) is equal to the sum of the squares of the other two sides ($a$ and $b$):
$$a^2 + b^2 = c^2$$

**Trigonometric Formulas**:
1. $\\sin(\\theta) = \\text{Opposite} / \\text{Hypotenuse}$
2. $\\cos(\\theta) = \\text{Adjacent} / \\text{Hypotenuse}$
3. $\\tan(\\theta) = \\text{Opposite} / \\text{Adjacent}$

*Connect to the internet to query further formulas using Gemini.*`;
    }

    // Science Photo matches
    if (msg.includes("science") || msg.includes("photosynthes") || msg.includes("plant") || msg.includes("sunlight") || msg.includes("प्रकाश संश्लेषण") || msg.includes("विज्ञान")) {
      return `**[OFFLINE RECOLLECTION - SCIENCE]**
**Photosynthesis** is the process by which green plants and other organisms use sunlight to synthesize nutrients from carbon dioxide and water. In plants, photosynthesis generally involves chlorophyll pigment and chloroplasts.

**Chemical Formula**:
$$6\\text{CO}_2 + 6\\text{H}_2\\text{O} + \\text{light} \\rightarrow \\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2$$

*Connect online to verify detailed biology workflows.*`;
    }

    // English Grammar matches
    if (msg.includes("english") || msg.includes("grammar") || msg.includes("active") || msg.includes("passive") || msg.includes("voice") || msg.includes("व्याकरण")) {
      return `**[OFFLINE RECOLLECTION - ENGLISH GRAMMAR]**
**Active Voice**: The subject performs the action.
*Example*: "Rohan wrote an essay."

**Passive Voice**: The subject receives the action.
*Example*: "An essay was written by Rohan."

*Connect online to generate customized grammar worksheets.*`;
    }

    // Indian independence history matches
    if (msg.includes("history") || msg.includes("independ") || msg.includes("freedom") || msg.includes("gandhi") || msg.includes("क्रांति") || msg.includes("इतिहास")) {
      return `**[OFFLINE RECOLLECTION - SOCIAL STUDIES]**
**Indian Independence Struggle**: India gained independence from British rule on **15th August 1947**. Key events include:
- **1920**: Non-Cooperation Movement launched by Mahatma Gandhi.
- **1930**: Salt March (Dandi Satyagraha) protesting the British salt monopoly.
- **1942**: Quit India Movement calling for complete British withdrawal.

*Connect online to query detailed historical dates and profiles.*`;
    }

    return `**[Saarthi AI – Offline Standby Mode]**
I am operating in Offline fallback mode because your device is disconnected from the internet. 

**What you can do offline:**
- Read your pre-saved study notes.
- Solve completed quizzes.
- Query information regarding Mathematics, Science, English, or History.

*Kindly check your internet connection to enable Gemini model answers!*`;
  };

  // 5. SEND CHAT MESSAGE
  const handleSendMessage = async (textToSend?: string) => {
    const rawMsg = textToSend || inputValue;
    if (!rawMsg.trim()) return;

    if (!activeChat) {
      await handleStartNewChat();
    }

    const chatId = activeChat?.id || `chat_${Date.now()}`;
    const userMessage: ChatMessage = {
      id: `msg_user_${Date.now()}`,
      chatId,
      userId: user.userId,
      role: "user",
      content: rawMsg,
      timestamp: new Date().toISOString(),
      isSynced: false
    };

    // Save user query locally
    await localDB.saveMessage(userMessage);
    await queueSyncAction(user.userId, "create", "messages", userMessage.id, userMessage);
    setMessages(prev => [...prev, userMessage]);
    setInputValue("");
    scrollToBottom();

    // Trigger loading bubble
    setIsTyping(true);

    try {
      let assistantResponseText = "";
      let citationsList: any[] = [];

      // Verify actual internet reachability before calling /api/chat
      const actuallyOnline = await checkActualInternetReachability();
      setIsOnline(actuallyOnline);

      if (!actuallyOnline) {
        // Offline heuristic matching
        await new Promise(resolve => setTimeout(resolve, 800)); // typing lag
        assistantResponseText = getOfflineFallbackResponse(rawMsg);

        const botMessage: ChatMessage = {
          id: `msg_bot_${Date.now()}`,
          chatId,
          userId: user.userId,
          role: "assistant",
          content: assistantResponseText,
          timestamp: new Date().toISOString(),
          citations: citationsList,
          isSynced: false
        };

        await localDB.saveMessage(botMessage);
        await queueSyncAction(user.userId, "create", "messages", botMessage.id, botMessage);
        setMessages(prev => [...prev, botMessage]);

        // Update question count statistics
        const profile = await localDB.getProfile(user.userId);
        if (profile) {
          await localDB.saveProfile({
            ...profile,
            questionsAsked: (profile.questionsAsked || 0) + 1,
            learningStreak: Math.max(profile.learningStreak, 1)
          });
        }
      } else {
        // Online Gemini fetch
        // Assemble conversation context
        const contextPayload = {
          message: rawMsg,
          history: messages.map(m => ({ role: m.role, content: m.content })),
          language: lang
        };

        if (selectedDocForChat) {
          contextPayload.message = `[Context of Document: ${selectedDocForChat.title}]\nScanned Text: ${selectedDocForChat.textContent}\n\nStudent Question: ${rawMsg}`;
          citationsList.push({
            sourceId: selectedDocForChat.id,
            sourceTitle: selectedDocForChat.title,
            snippet: selectedDocForChat.textContent.substring(0, 150) + "..."
          });
        }

        try {
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(contextPayload),
          });

          if (!response.ok) {
            throw new Error("Failed to contact Saarthi Express proxy.");
          }

          const result = await response.json();
          assistantResponseText = result.content;

          const botMessage: ChatMessage = {
            id: `msg_bot_${Date.now()}`,
            chatId,
            userId: user.userId,
            role: "assistant",
            content: assistantResponseText,
            timestamp: new Date().toISOString(),
            citations: citationsList,
            isSynced: false
          };

          await localDB.saveMessage(botMessage);
          await queueSyncAction(user.userId, "create", "messages", botMessage.id, botMessage);
          setMessages(prev => [...prev, botMessage]);

          // Update question count statistics
          const profile = await localDB.getProfile(user.userId);
          if (profile) {
            await localDB.saveProfile({
              ...profile,
              questionsAsked: (profile.questionsAsked || 0) + 1,
              learningStreak: Math.max(profile.learningStreak, 1)
            });
          }
        } catch (fetchError) {
          console.warn("Online GPT fetch failed, falling back to offline educational response:", fetchError);
          // If fetch fails for any reason, call getOfflineFallbackResponse(rawMsg)
          assistantResponseText = getOfflineFallbackResponse(rawMsg);

          const botMessage: ChatMessage = {
            id: `msg_bot_${Date.now()}`,
            chatId,
            userId: user.userId,
            role: "assistant",
            content: assistantResponseText,
            timestamp: new Date().toISOString(),
            citations: citationsList,
            isSynced: false
          };

          await localDB.saveMessage(botMessage);
          await queueSyncAction(user.userId, "create", "messages", botMessage.id, botMessage);
          setMessages(prev => [...prev, botMessage]);

          // Update question count statistics
          const profile = await localDB.getProfile(user.userId);
          if (profile) {
            await localDB.saveProfile({
              ...profile,
              questionsAsked: (profile.questionsAsked || 0) + 1,
              learningStreak: Math.max(profile.learningStreak, 1)
            });
          }
        }
      }

    } catch (error) {
      console.error(error);
      const fallbackText = getOfflineFallbackResponse(rawMsg);
      const botMessage: ChatMessage = {
        id: `msg_bot_${Date.now()}`,
        chatId,
        userId: user.userId,
        role: "assistant",
        content: fallbackText,
        timestamp: new Date().toISOString(),
        isSynced: false
      };
      try {
        await localDB.saveMessage(botMessage);
        await queueSyncAction(user.userId, "create", "messages", botMessage.id, botMessage);
      } catch (innerErr) {
        console.error("Failed to persist emergency fallback message", innerErr);
      }
      setMessages(prev => [...prev, botMessage]);
    } finally {
      setIsTyping(false);
      scrollToBottom();
    }
  };

  // Convert Chat message into Study notes directly
  const handleSaveAsStudyNotes = async (msg: ChatMessage) => {
    try {
      const notesKeywords = msg.content.substring(0, 30);
      const newNote: Note = {
        id: `note_${Date.now()}`,
        userId: user.userId,
        title: `Snippet Note: ${notesKeywords}...`,
        summary: "Saved from chat with Saarthi Assistant.",
        keyConcepts: [activeChat?.title || "Educational Topic"],
        definitions: [],
        importantFacts: ["Direct copy of assistant transcripts"],
        contentMarkdown: msg.content,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isSynced: false
      };

      await localDB.saveNote(newNote);
      await queueSyncAction(user.userId, "create", "notes", newNote.id, newNote);
      alert("Education bubble successfully cloned and saved inside your Study Notes!");
    } catch {
      alert("Could not extract note.");
    }
  };

  const handleCopyMessage = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedMessageId(id);
    setTimeout(() => setCopiedMessageId(null), 1500);
  };

  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-1 md:p-4 text-left h-full">
      
      {/* SIDEBAR NAVIGATION: Chat Threads lists */}
      <div className="lg:col-span-3 flex flex-col gap-4 bg-zinc-900/40 border border-zinc-800 p-4 rounded-2xl h-[520px] lg:h-full">
        <button
          onClick={() => handleStartNewChat()}
          className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs shadow-lg shadow-orange-600/10 cursor-pointer transition-all border border-orange-500/10"
        >
          <Plus className="w-4 h-4" />
          {getText("New Conversation", "नई बातचीत", "नवीन चर्चा")}
        </button>

        <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 mt-2">
          {chats.length === 0 ? (
            <div className="text-center py-12 text-zinc-650">
              <MessageSquare className="w-8 h-8 text-zinc-805 mx-auto mb-2 opacity-30" />
              <p className="text-[11px] text-zinc-500 italic">No previous logs.</p>
            </div>
          ) : (
            chats.map((c) => {
              const isEditing = editingChatId === c.id;

              return (
                <div
                  key={c.id}
                  onClick={() => setActiveChat(c)}
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                    activeChat?.id === c.id
                      ? "border-indigo-500/50 bg-indigo-950/10"
                      : "border-zinc-850 bg-zinc-950 hover:bg-zinc-900/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden flex-1 mr-2 text-left">
                    <MessageSquare className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                    {isEditing ? (
                      <input
                        type="text"
                        value={renameTitle}
                        onChange={(e) => setRenameTitle(e.target.value)}
                        onBlur={() => handleRenameSave(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRenameSave(c.id);
                        }}
                        autoFocus
                        className="bg-zinc-950 text-xs border border-zinc-700 px-1.5 py-0.5 rounded text-zinc-200 w-full focus:outline-none"
                      />
                    ) : (
                      <span className="text-xs font-semibold text-zinc-200 truncate pr-1">
                        {c.title}
                      </span>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingChatId(c.id);
                          setRenameTitle(c.title);
                        }}
                        className="p-1 hover:bg-zinc-850 rounded text-zinc-500 hover:text-indigo-400 cursor-pointer transition"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteChat(c.id, e)}
                        className="p-1 hover:bg-red-950/25 rounded text-zinc-500 hover:text-red-400 cursor-pointer transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* CORE CHAT SCREEN */}
      <div className="lg:col-span-9 bg-zinc-90 w-full bg-zinc-900/20 border border-zinc-840 rounded-2xl p-4 md:p-5 h-[560px] lg:h-full flex flex-col justify-between">
        
        {/* TOP STATUS BAR ACCENTS */}
        <div className="flex justify-between items-center pb-3 border-b border-zinc-800/75">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"></span>
            <span className="text-xs font-bold text-zinc-300">
              {activeChat ? activeChat.title : getText("Saarthi Board", "सारथी बोर्ड", "सारथी बोर्ड")}
            </span>
          </div>

          {/* ONLINE OFFLINE STATUS BADGES */}
          <div className="flex items-center gap-1.5">
            {isOnline ? (
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-emerald-400 bg-emerald-950/20 border border-emerald-900/30 px-2 py-0.5 rounded-full uppercase">
                <Sparkles className="w-3 h-3 animate-spin duration-1000" />
                Gemini Online
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-amber-500 bg-amber-950/20 border border-amber-900/30 px-2 py-0.5 rounded-full uppercase">
                <AlertCircle className="w-3 h-3 animate-pulse" />
                Local Offline
              </span>
            )}
          </div>
        </div>

        {/* MESSAGES INNER FEED */}
        <div className="flex-1 overflow-y-auto py-4 flex flex-col gap-4 pr-1">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10 h-full">
              <Sparkles className="w-12 h-12 text-indigo-500/20 animate-pulse mb-3" />
              <h3 className="text-sm font-semibold text-zinc-300 mb-1">
                {getText("Ask Saarthi anything!", "सारथी से कुछ भी पूछें!", "सारथीला कायदे विचार!")}
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm leading-relaxed mb-6">
                {getText(
                  "Ask educational guide queries, copy-paste math homework, or browse topics. Suggested questions below to start seamlessly:",
                  "सवाल पूछें, गृहकार्य में मदद लें या नोट्स बनाएं। शुरू करने के लिए नीचे दिए गए प्रश्नों पर क्लिक करें:",
                  "प्रश्न विचारा, गृहपाठात मदत मिळवा किंवा अभ्यास करा. खालील नमुने वापरा:"
                )}
              </p>

              {/* SUGGESTED BULLETS GRID */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 w-full max-w-lg">
                {suggestedQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      const questionText = lang === "hi" ? q.hi : lang === "mr" ? q.mr : q.text;
                      setInputValue(questionText);
                      handleSendMessage(questionText);
                    }}
                    className="p-3 bg-zinc-950/40 hover:bg-zinc-900/80 rounded-xl border border-zinc-800 text-xs text-left text-zinc-300 hover:text-indigo-400 transition cursor-pointer"
                  >
                    {lang === "hi" ? q.hi : lang === "mr" ? q.mr : q.text}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isBot = m.role === "assistant";

              return (
                <div
                  key={m.id}
                  className={`flex flex-col max-w-[85%] ${
                    isBot ? "self-start items-start" : "self-end items-end"
                  }`}
                >
                  <div
                    className={`p-3.5 rounded-2xl text-xs leading-relaxed text-left whitespace-pre-wrap ${
                      isBot
                        ? "bg-zinc-950 border border-zinc-800 text-zinc-200"
                        : "bg-indigo-600 font-medium text-white shadow-md shadow-indigo-600/5"
                    }`}
                  >
                    {m.content}

                    {/* CITATION BLOCK SOURCED */}
                    {isBot && m.citations && m.citations.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-zinc-900 flex flex-col gap-1.5">
                        <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5" />
                          {getText("Sourced Citations", "सामग्री संदर्भ", "संदर्भ आणि फाईल्स")}
                        </span>
                        {m.citations.map((cit, i) => (
                          <div key={i} className="p-2 bg-zinc-900 hover:bg-zinc-850 rounded border border-zinc-800 text-[10px] text-zinc-400">
                            <strong>{cit.sourceTitle}</strong>: "{cit.snippet}"
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SMALL ACTION HOVER BUTTONS FOR BOT MESSAGES */}
                  {isBot && (
                    <div className="flex gap-2.5 mt-2.5 px-1.5">
                      <button
                        onClick={() => handleCopyMessage(m.content, m.id)}
                        className="flex items-center gap-1 text-[10px] font-bold text-zinc-400 hover:text-indigo-400 cursor-pointer transition"
                        title="Copy text"
                      >
                        {copiedMessageId === m.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleSaveAsStudyNotes(m)}
                        className="flex items-center gap-1 text-[10px] font-bold text-zinc-400 hover:text-indigo-400 cursor-pointer transition"
                        title="Clones this bubble to study notes"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Notes
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* TYPING LOADER */}
          {isTyping && (
            <div className="flex items-center gap-1 p-3 bg-zinc-950 border border-zinc-850 rounded-2xl self-start">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce delay-100"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce delay-200"></span>
            </div>
          )}

          <div ref={messagesEndRef}></div>
        </div>

        {/* INPUT FORM CONTAINER */}
        <div className="flex items-center gap-2 border-t border-zinc-800/80 pt-3.5">
          <input
            type="text"
            placeholder={getText("Query Saarthi AI (e.g. Science formula)...", "सवाल पूछें (उदा. प्रकाश संश्लेषण क्या है)...", "काहीतरी इंग्रजी, हिंदी किंवा मराठीत लिहा...")}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSendMessage();
            }}
            className="flex-1 bg-zinc-950 border border-zinc-800/80 px-4 py-2 text-sm rounded-xl text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
          />
          <button
            onClick={() => handleSendMessage()}
            className="p-2 px-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-lg shadow-indigo-600/10 cursor-pointer transition-all border border-indigo-550/15"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

      </div>

    </div>
  );
}
