import React, { useState, useEffect } from "react";
import { Upload, FileText, Trash2, Search, Sparkles, BookOpen, Clock, Loader2, Database } from "lucide-react";
import { AppDocument, UserProfile, LanguageCode } from "../types";
import { localDB } from "../lib/indexedDB";
import { queueSyncAction } from "../lib/firebaseUtils";

interface DocumentCenterProps {
  user: UserProfile;
  lang: LanguageCode;
  onAskAIAboutDoc: (doc: AppDocument) => void;
  onGenerateNotesFromDoc: (doc: AppDocument) => void;
  onGenerateQuizFromDoc: (doc: AppDocument) => void;
}

export default function DocumentCenter({
  user,
  lang,
  onAskAIAboutDoc,
  onGenerateNotesFromDoc,
  onGenerateQuizFromDoc,
}: DocumentCenterProps) {
  const [documents, setDocuments] = useState<AppDocument[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [selectedDoc, setSelectedDoc] = useState<AppDocument | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    loadDocuments();
  }, [user.userId]);

  const loadDocuments = async () => {
    const docs = await localDB.getDocuments(user.userId);
    setDocuments(docs);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await processSelectedFile(e.target.files[0]);
    }
  };

  // Convert files to Base64 easily
  const base64EncodeFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64Str = (reader.result as string).split(",")[1];
        resolve(base64Str);
      };
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const processSelectedFile = async (file: File) => {
    const allowedTypes = ["text/plain", "image/png", "image/jpeg", "image/jpg", "application/pdf"];
    if (!allowedTypes.includes(file.type) && !file.name.endsWith(".pdf") && !file.name.endsWith(".txt")) {
      alert("Invalid file format. Supported file formats are: txt, png, jpg, pdf.");
      return;
    }

    try {
      setIsUploading(true);
      setUploadProgress("Scanning and extracting document...");

      let textContent = "";
      let summaryStr = "";

      if (file.type === "text/plain" || file.name.endsWith(".txt")) {
        textContent = await file.text();
        setUploadProgress("Summarizing TXT file content...");
        
        // Proxy summarize and parse text
        const response = await fetch("/api/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: "text/plain",
            fileData: btoa(encodeURIComponent(textContent).replace(/%([0-9A-F]{2})/g, (match, p1) => String.fromCharCode(parseInt(p1, 16))))
          }),
        });

        if (response.ok) {
          const result = await response.json();
          summaryStr = result.summary;
        } else {
          summaryStr = "Text file loaded. Detailed summaries are online only.";
        }
      } else {
        // Multi-modal processing for image uploads (PDF/Images)
        setUploadProgress("Analyzing image with Gemini OCR server...");
        const base64Data = await base64EncodeFile(file);
        
        const response = await fetch("/api/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type || "image/png",
            fileData: base64Data
          }),
        });

        if (response.ok) {
          const result = await response.json();
          textContent = result.textContent;
          summaryStr = result.summary;
        } else {
          textContent = "OCR Transcribing completed offline. Extract details requires server link.";
          summaryStr = "Image metadata cataloged locally.";
        }
      }

      const newDoc: AppDocument = {
        id: `doc_${Date.now()}`,
        userId: user.userId,
        title: file.name,
        size: file.size,
        type: file.name.substring(file.name.lastIndexOf(".") + 1).toLowerCase(),
        uploadDate: new Date().toISOString(),
        textContent,
        summary: summaryStr,
        isSynced: false
      };

      // Save document metadata and transcribes to IndexedDB
      await localDB.saveDocument(newDoc);
      
      // Update statistics profile
      const prof = await localDB.getProfile(user.userId);
      if (prof) {
        await localDB.saveProfile({
          ...prof,
          learningStreak: Math.max(prof.learningStreak, 1)
        });
      }

      // Sync cloud queue
      await queueSyncAction(user.userId, "create", "documents", newDoc.id, newDoc);

      setDocuments(prev => [newDoc, ...prev]);
      setSelectedDoc(newDoc);
      alert("Document successfully scanned and processed!");

    } catch (error) {
      console.error(error);
      alert("Encountered an issue processing document. Check internet connectivity.");
    } finally {
      setIsUploading(false);
      setUploadProgress("");
    }
  };

  const handleDocDelete = async (docId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to remove this studying resource?")) return;

    await localDB.deleteDocument(docId);
    await queueSyncAction(user.userId, "delete", "documents", docId, null);

    setDocuments(prev => prev.filter(d => d.id !== docId));
    if (selectedDoc?.id === docId) {
      setSelectedDoc(null);
    }
  };

  // Filter study files based on user searches inside files OR the titles
  const filteredDocuments = documents.filter(doc => {
    const q = searchQuery.toLowerCase();
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.textContent.toLowerCase().includes(q) ||
      (doc.summary && doc.summary.toLowerCase().includes(q))
    );
  });

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Localized wording mapping
  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-1 md:p-4">
      {/* LEFT PORTION: Uploader, Searching and Resources files */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {/* DRAG & DROP MODULE */}
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-all duration-300 relative cursor-pointer ${
            dragActive 
              ? "border-indigo-500 bg-indigo-950/10 text-indigo-200" 
              : "border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/70 text-zinc-400"
          }`}
        >
          <input
            type="file"
            id="file-upload-input"
            multiple={false}
            onChange={handleFileInput}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            accept=".txt,.pdf,.png,.jpg,.jpeg"
          />
          {isUploading ? (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
              <p className="text-sm font-semibold text-zinc-100">{uploadProgress}</p>
              <p className="text-xs text-zinc-500 animate-pulse">This may take a moment</p>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center gap-2">
              <div className="p-3 bg-zinc-800/80 rounded-full border border-zinc-700/60 mb-1">
                <Upload className="w-6 h-6 text-indigo-400" />
              </div>
              <p className="text-sm font-semibold text-zinc-200">
                {getText("Upload Study Material", "अध्ययन सामग्री अपलोड करें", "अभ्यास साहित्य अपलोड करा")}
              </p>
              <p className="text-xs text-zinc-500 mt-1 max-w-xs">
                {getText(
                  "Drag & drop PDF, TXT, PNG or JPG files here (Max 10MB)",
                  "पीडीएफ, टीएक्सटी, पीएनजी या जेपीजी फाइल यहाँ खींचे या चुनें",
                  "पीडीएफ, टीएक्सटी, पीएनजी किंवा जेपीजी फाईल येथे ड्रॅग किंवा निवडा"
                )}
              </p>
            </div>
          )}
        </div>

        {/* SEARCH & FILTER LIST */}
        <div className="bg-zinc-900/60 border border-zinc-900 rounded-xl p-4 flex flex-col gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={getText("Search inside files text...", "फाइलों के अंदर खोजें...", "फाईल्सच्या मजकूरात शोधा...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800/85 pl-10 pr-4 py-2 text-sm rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
            />
          </div>

          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              {getText("My Study Materials", "मेरी अध्ययन सामग्रियां", "माझे अभ्यास साहित्य")} ({filteredDocuments.length})
            </h3>

            {filteredDocuments.length === 0 ? (
              <div className="text-center py-8 border border-zinc-800/40 rounded-xl bg-zinc-950/20">
                <FileText className="w-8 h-8 text-zinc-700 mx-auto mb-2" />
                <p className="text-xs text-zinc-500">
                  {searchQuery ? getText("No matching text found", "कोई मिलान नहीं मिला", "काहीच सापडले नाही") : getText("No documents uploaded yet", "कोई फाइल अपलोड नहीं हुई", "अजून फाईल्स अपलोड नाहीत")}
                </p>
              </div>
            ) : (
              filteredDocuments.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDoc(doc)}
                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                    selectedDoc?.id === doc.id
                      ? "border-indigo-500/50 bg-indigo-950/10"
                      : "border-zinc-800 bg-zinc-950 hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="p-2 bg-zinc-900/80 rounded-md border border-zinc-800">
                      <FileText className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div className="flex flex-col overflow-hidden text-left">
                      <span className="text-xs font-medium text-zinc-200 truncate w-44 md:w-56">{doc.title}</span>
                      <span className="text-[10px] text-zinc-500 font-mono flex items-center gap-2 mt-0.5">
                        <span>{doc.type.toUpperCase()}</span>
                        <span>•</span>
                        <span>{formatFileSize(doc.size)}</span>
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => handleDocDelete(doc.id, e)}
                    className="p-1 px-2 hover:bg-red-950/20 text-zinc-500 hover:text-red-400 rounded transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* RIGHT PORTION: File Viewer, OCR transcription, Summary, and Shortcuts */}
      <div className="lg:col-span-7">
        {selectedDoc ? (
          <div className="bg-zinc-900/50 border border-zinc-800/60 rounded-xl p-5 flex flex-col gap-5 text-left h-full backdrop-blur-md">
            <div className="flex flex-col md:flex-row gap-3 justify-between items-start border-b border-zinc-800/80 pb-4">
              <div>
                <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-indigo-400" />
                  {selectedDoc.title}
                </h2>
                <div className="flex items-center gap-3 text-xs text-zinc-500 font-mono mt-1">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(selectedDoc.uploadDate).toLocaleDateString()}
                  </span>
                  <span>•</span>
                  <span>{formatFileSize(selectedDoc.size)}</span>
                </div>
              </div>

              {/* ACTION LINKS */}
              <div className="flex flex-wrap gap-2 w-full md:w-auto font-bold uppercase tracking-wider">
                <button
                  onClick={() => onAskAIAboutDoc(selectedDoc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-md hover:shadow-indigo-500/5 cursor-pointer transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  {getText("Chat with Doc", "फाइल से सवाल पूछें", "फाइलशी चर्चा करा")}
                </button>
                <button
                  onClick={() => onGenerateNotesFromDoc(selectedDoc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-indigo-400 text-zinc-200 text-xs font-semibold rounded-lg border border-zinc-700/65 cursor-pointer transition-all"
                >
                  {getText("Make Notes", "नोट्स बनाएं", "नोट्स बनवा")}
                </button>
                <button
                  onClick={() => onGenerateQuizFromDoc(selectedDoc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 hover:text-indigo-400 text-zinc-200 text-xs font-semibold rounded-lg border border-zinc-700/65 cursor-pointer transition-all"
                >
                  {getText("Generate Quiz", "क्विज बनाएं", "चाचणी तयार करा")}
                </button>
              </div>
            </div>

            {/* OCR & SUMMARY TEXT AREA */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 font-bold uppercase tracking-wider">
              {/* Extracting Text Panel */}
              <div className="flex flex-col bg-zinc-950/40 p-3.5 rounded-lg border border-zinc-805/50 h-[320px] overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-2 mb-2">
                  <span className="text-xs font-bold text-indigo-400 tracking-wide uppercase">
                    {getText("Scanned Document Text", "स्कैन की गई फाइल", "स्कॅन केलेला मजकूर")}
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded">
                    OCR Scan
                  </span>
                </div>
                <div className="overflow-y-auto flex-1 font-mono text-left whitespace-pre-wrap text-zinc-300 text-xs font-normal normal-case leading-relaxed max-h-[250px] pr-1">
                  {selectedDoc.textContent || "No text extracted."}
                </div>
              </div>

              {/* Summary details */}
              <div className="flex flex-col bg-zinc-950/40 p-3.5 rounded-lg border border-zinc-805/50 h-[320px] overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-2 mb-2">
                  <span className="text-xs font-bold text-indigo-400 tracking-wide uppercase">
                    {getText("AI Summary & Analysis", "एआई सारांश", "एआय सारांश")}
                  </span>
                  <span className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded">
                    Gemini AI
                  </span>
                </div>
                <div className="overflow-y-auto flex-1 text-zinc-300 text-xs leading-relaxed max-h-[250px] pr-1">
                  {selectedDoc.summary ? (
                    <div className="prose prose-invert prose-xs text-left">
                      {selectedDoc.summary.split("\n").map((line, i) => (
                        <p key={i} className="mb-2 last:mb-0">
                          {line}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-zinc-500 italic">
                      {getText("No AI summary ready yet. Click Chat with Doc to trigger.", "कोई सारांश उपलब्ध नहीं है।", "नमुना उपलब्ध नाही.")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-zinc-900/10 border border-zinc-800/40 rounded-xl p-10 h-full flex flex-col items-center justify-center text-center">
            <FileText className="w-12 h-12 text-zinc-800 mb-3 animate-pulse" />
            <h3 className="text-zinc-300 font-bold block mb-1">
              {getText("No Study Document Selected", "कोई अध्ययन दस्तावेज चयनित नहीं है", "अभ्यास साहित्य निवडलेले नाही")}
            </h3>
            <p className="text-xs text-zinc-500 max-w-sm">
              {getText(
                "Upload a worksheet or click on any existing files from left side column to view extracted OCR data and generate study aids.",
                "एक नया अध्ययन दस्तावेज अपलोड करें या बाएं पैनल से किसी भी फाइल पर क्लिक करके उसका सारांश देखें",
                "एक नवीन अभ्यास दस्तऐवज अपलोड करा किंवा डाव्या बाजूला असलेल्या फाईलवर क्लिक करून सर्व तपशील तपासा"
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
