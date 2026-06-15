import React, { useState, useEffect } from "react";
import { FileText, Sparkles, Download, Trash2, Edit3, Plus, Search, Check, Save, ArrowLeft, Loader2, BookOpen } from "lucide-react";
import { Note, UserProfile, LanguageCode, AppDocument } from "../types";
import { localDB } from "../lib/indexedDB";
import { queueSyncAction } from "../lib/firebaseUtils";

interface StudyNotesProps {
  user: UserProfile;
  lang: LanguageCode;
  selectedDocument?: AppDocument | null;
  onClearDocumentRef?: () => void;
}

export default function StudyNotes({
  user,
  lang,
  selectedDocument,
  onClearDocumentRef,
}: StudyNotesProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Creation state
  const [topicInput, setTopicInput] = useState("");
  
  // Fine editing states
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editMarkdown, setEditMarkdown] = useState("");

  useEffect(() => {
    loadNotes();
  }, [user.userId]);

  useEffect(() => {
    if (selectedDocument) {
      setTopicInput(`Doc Note: ${selectedDocument.title}`);
    }
  }, [selectedDocument]);

  const loadNotes = async () => {
    const list = await localDB.getNotes(user.userId);
    setNotes(list);
  };

  // 1. Generate Notes from Topic or Selected Document Text
  const handleGenerateNotes = async () => {
    if (!topicInput.trim() && !selectedDocument) {
      alert("Please specify a topic or upload/select a source document.");
      return;
    }

    try {
      setIsGenerating(true);
      
      const payload: any = {
        topic: topicInput,
        language: lang
      };

      if (selectedDocument) {
        payload.docText = selectedDocument.textContent;
        payload.topic = selectedDocument.title;
      }

      const response = await fetch("/api/generate-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Failed to contact Gemini proxy.");
      }

      const rawNotes = await response.json();

      // Assemble final note object
      const newNote: Note = {
        id: `note_${Date.now()}`,
        userId: user.userId,
        title: rawNotes.title || topicInput || "Untitled Study Sheet",
        summary: rawNotes.summary || "",
        keyConcepts: rawNotes.keyConcepts || [],
        definitions: rawNotes.definitions || [],
        importantFacts: rawNotes.importantFacts || [],
        contentMarkdown: rawNotes.contentMarkdown || "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isSynced: false
      };

      await localDB.saveNote(newNote);
      await queueSyncAction(user.userId, "create", "notes", newNote.id, newNote);

      setNotes(prev => [newNote, ...prev]);
      setActiveNote(newNote);
      setTopicInput("");
      
      if (onClearDocumentRef) {
        onClearDocumentRef();
      }

      // Update statistics profile
      const prof = await localDB.getProfile(user.userId);
      if (prof) {
        await localDB.saveProfile({
          ...prof,
          learningStreak: Math.max(prof.learningStreak, 1)
        });
      }

      alert("Prstine Study Notes generated successfully!");

    } catch (error) {
      console.error(error);
      alert("Offline Mode Fallback - Generation failed. Connecting to Saarthi server requires online sync.");
    } finally {
      setIsGenerating(false);
    }
  };

  // 2. Save Edited Notes
  const handleSaveEdit = async () => {
    if (!activeNote) return;

    const updated: Note = {
      ...activeNote,
      title: editTitle,
      summary: editSummary,
      contentMarkdown: editMarkdown,
      updatedAt: new Date().toISOString()
    };

    await localDB.saveNote(updated);
    await queueSyncAction(user.userId, "update", "notes", updated.id, updated);

    setNotes(prev => prev.map(n => n.id === updated.id ? updated : n));
    setActiveNote(updated);
    setIsEditing(false);
    alert("Note modifications saved!");
  };

  const startEditing = () => {
    if (!activeNote) return;
    setEditTitle(activeNote.title);
    setEditSummary(activeNote.summary);
    setEditMarkdown(activeNote.contentMarkdown || "");
    setIsEditing(true);
  };

  // 3. Delete Study Sheets
  const handleDeleteNote = async (noteId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!confirm("Are you sure you want to delete this study notes sheet?")) return;

    await localDB.deleteNote(noteId);
    await queueSyncAction(user.userId, "delete", "notes", noteId, null);

    setNotes(prev => prev.filter(n => n.id !== noteId));
    if (activeNote?.id === noteId) {
      setActiveNote(null);
    }
  };

  // 4. PRINT PDF EXPORT DRIVER
  const handleExportPDF = () => {
    if (!activeNote) return;

    // Build print template container dynamically
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Please allow popups to save notes as PDFs.");
      return;
    }

    const conceptsHTML = activeNote.keyConcepts.map(c => `<li>${c}</li>`).join("");
    const factsHTML = activeNote.importantFacts.map(f => `<li>${f}</li>`).join("");
    const defsHTML = activeNote.definitions.map(d => `
      <div style="margin-bottom: 15px; page-break-inside: avoid;">
        <strong style="color: #e65100;">${d.term}:</strong> 
        <span>${d.definition}</span>
      </div>
    `).join("");

    printWindow.document.write(`
      <html>
        <head>
          <title>${activeNote.title} - Saarthi PWA</title>
          <style>
            body {
              font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
              color: #212121;
              line-height: 1.6;
              padding: 40px;
              max-width: 800px;
              margin: 0 auto;
            }
            .header {
              border-bottom: 3px solid #1a237e;
              padding-bottom: 12px;
              margin-bottom: 30px;
              text-align: center;
            }
            .title {
              font-size: 28px;
              color: #1a237e;
              margin: 0 0 8px 0;
            }
            .meta {
              font-size: 11px;
              color: #757575;
              text-transform: uppercase;
              letter-spacing: 1px;
            }
            .box {
              background: #f5f5f5;
              border-left: 5px solid #ff9800;
              padding: 15px;
              margin-bottom: 30px;
              border-radius: 4px;
            }
            h2 {
              font-size: 18px;
              border-bottom: 1px solid #e0e0e0;
              padding-bottom: 6px;
              color: #1a237e;
              margin-top: 30px;
            }
            ul {
              padding-left: 20px;
            }
            li {
              margin-bottom: 8px;
            }
            .footer {
              margin-top: 60px;
              border-top: 1px solid #e0e0e0;
              padding-top: 15px;
              text-align: center;
              font-size: 11px;
              color: #9e9e9e;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1 class="title">${activeNote.title}</h1>
            <div class="meta">Saarthi AI – Offline Smart Note Companion</div>
          </div>

          <div class="box">
            <strong>Core Summary:</strong>
            <p style="margin: 5px 0 0 0;">${activeNote.summary}</p>
          </div>

          <h2>Key Study Concepts</h2>
          <ul>${conceptsHTML || "<li>No core concepts listed.</li>"}</ul>

          <h2>Definitions & Scientific Terms</h2>
          <div>${defsHTML || "<p>No key terms specified.</p>"}</div>

          <h2>Important Study Facts</h2>
          <ul>${factsHTML || "<li>No quick learning facts specified.</li>"}</ul>

          <div class="footer">
            Study card generated offline by Saarthi AI. For student educational reviews only.
          </div>

          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 100);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const filteredNotes = notes.filter(n => 
    n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    n.summary.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-1 md:p-4 text-left">
      {/* LEFT COLUMN: Sidebar Notes lists & Creation Form */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        {/* TOPIC GENERATION PANEL */}
        <div className="bg-[#0B0E17]/80 border border-white/5 rounded-xl p-4 flex flex-col gap-3">
          <h2 className="text-sm font-bold text-zinc-150 text-slate-200 flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-400" />
            {getText("Create New Notes", "नए नोट्स बनाएं", "नवीन नोट्स बनवा")}
          </h2>

          {selectedDocument && (
            <div className="p-2.5 bg-indigo-950/20 border border-indigo-500/20 rounded-lg flex items-center justify-between text-xs text-indigo-200">
              <span className="truncate flex-1 font-medium">Source: {selectedDocument.title}</span>
              <button
                onClick={onClearDocumentRef}
                className="ml-2 hover:text-white underline cursor-pointer text-[10px]"
              >
                Clear
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <input
              type="text"
              placeholder={selectedDocument ? "Click Generate to summarize doc" : getText("Enter educational topic...", "विषय दर्ज करें...", "अभ्यास विषय प्रविष्ट करा...")}
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              disabled={!!selectedDocument || isGenerating}
              className="w-full bg-zinc-950 border border-zinc-800/80 px-3.5 py-2 text-sm rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
            />
            <button
              onClick={handleGenerateNotes}
              disabled={isGenerating}
              className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 font-semibold text-white text-xs shadow-lg shadow-indigo-500/10 disabled:opacity-40 cursor-pointer transition-all w-full mt-1"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Generating Study Sheet...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {getText("Generate with AI", "एआई से जनरेट करें", "एआय सह तयार करा")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* SEARCH NOTES FEED */}
        <div className="bg-[#0B0E17]/80 border border-white/5 rounded-xl p-4 flex flex-col gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={getText("Search study notes...", "नोट्स खोजें...", "नोट्स शोधा...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800/80 pl-10 pr-4 py-2 text-sm rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
            />
          </div>

          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              {getText("My Saved Notes", "मेरे सहेजे गए नोट्स", "माझे जतन केलेले नोट्स")} ({filteredNotes.length})
            </h3>

            {filteredNotes.length === 0 ? (
              <div className="text-center py-8 border border-zinc-800/30 rounded-xl bg-zinc-950/20">
                <FileText className="w-8 h-8 text-zinc-800 mx-auto mb-2" />
                <p className="text-xs text-zinc-500">
                  {getText("No study notes yet", "कोई नोट्स उपलब्ध नहीं हैं", "अजून कोणतेही नोट्स जतन केलेले नाहीत")}
                </p>
              </div>
            ) : (
              filteredNotes.map((note) => (
                <div
                  key={note.id}
                  onClick={() => {
                    setActiveNote(note);
                    setIsEditing(false);
                  }}
                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                    activeNote?.id === note.id
                      ? "border-indigo-500/50 bg-indigo-950/10"
                      : "border-zinc-805 bg-zinc-950 hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="p-1.5 flex items-center justify-center rounded bg-zinc-90 w-7 h-7 bg-zinc-900 border border-zinc-800">
                      <FileText className="w-3.5 h-3.5 text-indigo-400" />
                    </div>
                    <div className="flex flex-col text-left overflow-hidden">
                      <span className="text-xs font-semibold text-zinc-200 truncate w-40 md:w-52">{note.title}</span>
                      <span className="text-[9px] text-zinc-500 font-mono mt-0.5">
                        {new Date(note.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => handleDeleteNote(note.id, e)}
                    className="p-1 hover:bg-red-950/20 text-zinc-500 hover:text-red-400 rounded transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Interactive note reader / manual editing mode */}
      <div className="lg:col-span-8">
        {activeNote ? (
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 md:p-6 backdrop-blur-md flex flex-col h-full">
            
            {/* HEADER INTERACTIVE PANEL */}
            <div className="flex flex-col md:flex-row gap-3 justify-between items-start border-b border-zinc-800/80 pb-4 mb-5">
              <div className="w-full md:max-w-md">
                {isEditing ? (
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 px-3 py-1 bg-zinc-900/80 rounded font-bold text-zinc-100 text-base focus:outline-none w-full"
                  />
                ) : (
                  <h1 className="text-base md:text-lg font-bold text-zinc-100 flex items-center gap-2.5 tracking-tight">
                    <BookOpen className="w-5 h-5 text-indigo-400" />
                    {activeNote.title}
                  </h1>
                )}
                <span className="text-[10px] text-zinc-500 font-mono block mt-1 tracking-wide">
                  UPDATED: {new Date(activeNote.updatedAt).toLocaleString()}
                </span>
              </div>

              <div className="flex gap-2 w-full md:w-auto justify-end">
                {isEditing ? (
                  <>
                    <button
                      onClick={handleSaveEdit}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-all shadow-md shadow-indigo-500/5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </button>
                    <button
                      onClick={() => setIsEditing(false)}
                      className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-xs font-medium cursor-pointer transition"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={startEditing}
                      className="flex items-center gap-1 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-indigo-400 text-zinc-200 rounded-lg text-xs border border-zinc-700/60 font-semibold cursor-pointer transition-all"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {getText("Edit", "संपादित करें", "संपादन करा")}
                    </button>
                    <button
                      onClick={handleExportPDF}
                      className="flex items-center gap-1 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-indigo-400 text-zinc-200 rounded-lg text-xs border border-zinc-700/60 font-semibold cursor-pointer transition-all"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {getText("Export PDF", "पीडीएफ सेव करें", "पीडीएफ जतन करा")}
                    </button>
                    <button
                      onClick={() => handleDeleteNote(activeNote.id)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-red-950/30 hover:bg-red-950 hover:text-red-300 text-red-400 rounded-lg text-xs border border-red-900/40 font-semibold cursor-pointer transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {getText("Delete", "हटाएं", "नष्ट करा")}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* EDITING INTERACTIVE FIELDS OR DISPLAY CARD PANELS */}
            {isEditing ? (
              <div className="flex flex-col gap-4 text-left flex-1">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-slate-400 tracking-wide uppercase">Core Summary</label>
                  <textarea
                    rows={2}
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800/80 p-3 rounded-lg text-zinc-200 text-xs focus:outline-none focus:border-indigo-500/40"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="text-xs font-bold text-slate-400 tracking-wide uppercase">Full Notes Text (Markdown)</label>
                  <textarea
                    rows={12}
                    value={editMarkdown}
                    onChange={(e) => setEditMarkdown(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800/80 p-3.5 rounded-lg text-zinc-300 text-xs font-mono leading-relaxed focus:outline-none focus:border-indigo-500/40"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-6 overflow-y-auto max-h-[480px] pr-1">
                {/* SUMMARY SECTION */}
                <div className="bg-zinc-950/40 border border-zinc-805/50 p-4 rounded-xl flex flex-col gap-1">
                  <span className="text-[10px] font-bold tracking-wider text-indigo-400 uppercase">Core Summary</span>
                  <p className="text-xs text-zinc-350 leading-relaxed font-sans">{activeNote.summary}</p>
                </div>

                {/* KEY CONCEPTS BULLETS */}
                {activeNote.keyConcepts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold tracking-wider text-indigo-400 uppercase">Key Concepts</span>
                    <ul className="list-disc pl-5 text-xs text-zinc-300 flex flex-col gap-1.5">
                      {activeNote.keyConcepts.map((concept, i) => (
                        <li key={i}>{concept}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* TERMS DEFINITIONS GRID */}
                {activeNote.definitions.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold tracking-wider text-indigo-400 uppercase">definitions & formula glossary</span>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {activeNote.definitions.map((def, i) => (
                        <div key={i} className="p-3 bg-zinc-950/20 border border-zinc-805/50 rounded-lg flex flex-col gap-1">
                          <strong className="text-xs font-bold text-indigo-300 font-mono">{def.term}</strong>
                          <span className="text-xs text-zinc-400 leading-relaxed">{def.definition}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* QUICK FACTS SECTION */}
                {activeNote.importantFacts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-bold tracking-wider text-indigo-400 uppercase">Important Quick Facts</span>
                    <div className="p-4 bg-zinc-950/30 rounded-xl border border-zinc-850 flex flex-col gap-2">
                      {activeNote.importantFacts.map((fact, i) => (
                        <div key={i} className="flex gap-2.5 items-start text-xs text-slate-300">
                          <span className="text-indigo-400 mt-1 font-bold">•</span>
                          <span className="leading-relaxed">{fact}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* DETAILED CONTENT MARKDOWN BODY */}
                {activeNote.contentMarkdown && (
                  <div className="flex flex-col gap-2 border-t border-zinc-800/80 pt-4">
                    <span className="text-xs font-bold tracking-wider text-indigo-400 uppercase">Elaborated Study Sheets</span>
                    <div className="text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed font-sans prose prose-invert bg-zinc-950/20 p-4 rounded-lg border border-zinc-900">
                      {activeNote.contentMarkdown}
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>
        ) : (
          <div className="bg-zinc-900/10 border border-zinc-800/40 rounded-xl p-10 h-full flex flex-col items-center justify-center text-center">
            <FileText className="w-12 h-12 text-zinc-800 mb-3 animate-pulse" />
            <h3 className="text-zinc-300 font-bold block mb-1">
              {getText("No Active Notes Sheet", "कोई नोट्स वर्तमान में चयनित नहीं हैं", "अभ्यास पत्रक निवडलेले नाही")}
            </h3>
            <p className="text-xs text-zinc-500 max-w-sm">
              {getText(
                "Create studying notes cards using visual keywords above, or click on an existing historical study card to explore summaries and definitions.",
                "ऊपर नए विषयों को दर्ज करके एआई नोट्स बनाएं या पहले से बने नोट्स का अध्ययन करें",
                "नवीन विषय जोडून एआय नोट्स तयार करा किंवा जुन्या जतन केलेल्या नोट्सचा अभ्यास करा"
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
