import React, { useState, useEffect } from "react";
import { HelpCircle, Sparkles, Check, X, Award, Search, Trash2, ListChecks, CheckCircle2, RotateCcw, Loader2 } from "lucide-react";
import { Quiz, QuizQuestion, UserProfile, LanguageCode, AppDocument } from "../types";
import { localDB } from "../lib/indexedDB";
import { queueSyncAction } from "../lib/firebaseUtils";

interface QuizGeneratorProps {
  user: UserProfile;
  lang: LanguageCode;
  selectedDocument?: AppDocument | null;
  onClearDocumentRef?: () => void;
}

export default function QuizGenerator({
  user,
  lang,
  selectedDocument,
  onClearDocumentRef,
}: QuizGeneratorProps) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [quizTopic, setQuizTopic] = useState("");
  const [quizType, setQuizType] = useState<"mcq" | "fill_in_the_blank" | "short_answer">("mcq");

  // Quiz taking state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [earnedScore, setEarnedScore] = useState(0);

  useEffect(() => {
    loadQuizzes();
  }, [user.userId]);

  useEffect(() => {
    if (selectedDocument) {
      setQuizTopic(`Quiz: ${selectedDocument.title}`);
    }
  }, [selectedDocument]);

  const loadQuizzes = async () => {
    const list = await localDB.getQuizzes(user.userId);
    setQuizzes(list);
  };

  // 1. Generate Quiz from Topic or Selected Document
  const handleGenerateQuiz = async () => {
    if (!quizTopic.trim() && !selectedDocument) {
      alert("Please specify a topic or choose an uploaded worksheet.");
      return;
    }

    try {
      setIsGenerating(true);
      setAnswers({});
      setQuizSubmitted(false);

      const payload: any = {
        topic: quizTopic,
        type: quizType,
        language: lang
      };

      if (selectedDocument) {
        payload.docText = selectedDocument.textContent;
        payload.topic = selectedDocument.title;
      }

      const response = await fetch("/api/generate-quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error("Failed to generate quiz.");
      }

      const rawQuiz = await response.json();

      const newQuiz: Quiz = {
        id: `quiz_${Date.now()}`,
        userId: user.userId,
        title: rawQuiz.title || quizTopic || "Untitled Quiz",
        questions: rawQuiz.questions || [],
        score: 0,
        maxScore: (rawQuiz.questions || []).length,
        answers: {},
        completed: false,
        isSynced: false
      };

      await localDB.saveQuiz(newQuiz);
      await queueSyncAction(user.userId, "create", "quizzes", newQuiz.id, newQuiz);

      setQuizzes(prev => [newQuiz, ...prev]);
      setActiveQuiz(newQuiz);
      setQuizTopic("");
      
      if (onClearDocumentRef) onClearDocumentRef();

      // Update student metrics
      const prof = await localDB.getProfile(user.userId);
      if (prof) {
        await localDB.saveProfile({
          ...prof,
          learningStreak: Math.max(prof.learningStreak, 1)
        });
      }

    } catch (error) {
      console.error(error);
      alert("Offline Mode Fallback - Generation failed. Connecting to Saarthi server requires online sync.");
    } finally {
      setIsGenerating(false);
    }
  };

  // 2. Select Option / Provide Answer
  const handleAnswerChange = (qId: string, answerVal: string) => {
    if (quizSubmitted) return;
    setAnswers(prev => ({
      ...prev,
      [qId]: answerVal
    }));
  };

  // 3. Evaluate Quiz Answers
  const handleEvaluateQuiz = async () => {
    if (!activeQuiz) return;

    // Ensure all questions have answers
    const unansweredCount = activeQuiz.questions.filter(q => !answers[q.id]).length;
    if (unansweredCount > 0) {
      if (!confirm(`You have not answered ${unansweredCount} questions. Submit anyway?`)) {
        return;
      }
    }

    let correctCount = 0;
    activeQuiz.questions.forEach((q) => {
      const userAnswer = (answers[q.id] || "").trim().toLowerCase();
      const correctAnswer = q.correctAnswer.trim().toLowerCase();

      if (q.type === "mcq") {
        // Matches exact index choice or exact string
        if (userAnswer === correctAnswer || userAnswer.startsWith(correctAnswer) || correctAnswer.startsWith(userAnswer)) {
          correctCount++;
        }
      } else {
        // Soft string checking for fill blank / short answers
        if (correctAnswer.includes(userAnswer) || userAnswer.includes(correctAnswer) || userAnswer === correctAnswer) {
          correctCount++;
        }
      }
    });

    const evaluatedQuiz: Quiz = {
      ...activeQuiz,
      score: correctCount,
      answers,
      completed: true,
      completedAt: new Date().toISOString()
    };

    await localDB.saveQuiz(evaluatedQuiz);
    await queueSyncAction(user.userId, "update", "quizzes", evaluatedQuiz.id, evaluatedQuiz);

    // Save student analytics update
    const profile = await localDB.getProfile(user.userId);
    if (profile) {
      const allQuizzes = await localDB.getQuizzes(user.userId);
      const completedList = allQuizzes.filter(q => q.completed);
      const avgScore = completedList.length > 0 
        ? Math.round((completedList.reduce((acc, q) => acc + (q.score / q.maxScore), 0) / completedList.length) * 100)
        : 100;

      await localDB.saveProfile({
        ...profile,
        quizzesTaken: completedList.length,
        averageScore: avgScore
      });
    }

    setEarnedScore(correctCount);
    setQuizSubmitted(true);
    setActiveQuiz(evaluatedQuiz);
    alert(`Well done! You scored ${correctCount}/${activeQuiz.maxScore}! Check corrections below.`);
    loadQuizzes();
  };

  // 4. Retake Active Quiz
  const handleRetakeQuiz = () => {
    setAnswers({});
    setQuizSubmitted(false);
    if (activeQuiz) {
      setActiveQuiz({
        ...activeQuiz,
        completed: false,
        score: 0,
        answers: {}
      });
    }
  };

  // 5. Delete Quiz History
  const handleDeleteQuiz = async (quizId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Remove this quiz card from history?")) return;

    await localDB.deleteQuiz(quizId);
    await queueSyncAction(user.userId, "delete", "quizzes", quizId, null);

    setQuizzes(prev => prev.filter(q => q.id !== quizId));
    if (activeQuiz?.id === quizId) {
      setActiveQuiz(null);
      setQuizSubmitted(false);
    }
  };

  // Load existing quiz for review
  const handleSelectQuizForReview = (quiz: Quiz) => {
    setActiveQuiz(quiz);
    setAnswers(quiz.answers || {});
    setQuizSubmitted(quiz.completed);
    setEarnedScore(quiz.score);
  };

  const filteredQuizzes = quizzes.filter(q => 
    q.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getText = (en: string, hi: string, mr: string) => {
    return lang === "hi" ? hi : lang === "mr" ? mr : en;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-1 md:p-4 text-left">
      {/* LEFT COLUMN: Setup form & lists of tests */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        {/* QUIZ SETUP PANEL */}
        <div className="bg-zinc-900/60 border border-zinc-805 rounded-xl p-4 flex flex-col gap-3.5">
          <h2 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-orange-400" />
            {getText("Generate Quick Quiz", "त्वरित क्विज जनरेट करें", "नवीन चाचणी तयार करा")}
          </h2>

          {selectedDocument && (
            <div className="p-2.5 bg-indigo-950/20 border border-indigo-500/20 rounded-lg flex items-center justify-between text-xs text-indigo-200">
              <span className="truncate flex-1 font-medium">Doc Source: {selectedDocument.title}</span>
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
              placeholder={selectedDocument ? "Click Generate to test on doc" : getText("Topic: e.g. Photosynthesis...", "विषय दर्ज करें...", "अभ्यास विषय: उदा. गुरुत्वाकर्षण...")}
              value={quizTopic}
              disabled={!!selectedDocument || isGenerating}
              onChange={(e) => setQuizTopic(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800/80 px-3.5 py-2 text-sm rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
            />

            {/* SELECTION TYPES */}
            <div className="grid grid-cols-3 gap-2 mt-1">
              {(["mcq", "fill_in_the_blank", "short_answer"] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setQuizType(type)}
                  disabled={isGenerating}
                  className={`py-1.5 px-2 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                    quizType === type
                      ? "border-indigo-500/40 bg-indigo-950/20 text-indigo-400"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {type === "mcq" ? "MCQ" : type === "fill_in_the_blank" ? "Fills" : "Short Q"}
                </button>
              ))}
            </div>

            <button
              onClick={handleGenerateQuiz}
              disabled={isGenerating}
              className="flex items-center justify-center gap-2 py-2 px-4 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 font-semibold text-white text-xs shadow-lg shadow-indigo-500/10 disabled:opacity-40 cursor-pointer transition-all w-full mt-2"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Generating Questions...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {getText("Build Interactive Quiz", "क्विज बनाएं", "चाचणी तयार करा")}
                </>
              )}
            </button>
          </div>
        </div>

        {/* SEARCH WORKBOOKS FEED */}
        <div className="bg-[#0B0E17]/80 border border-white/5 rounded-xl p-4 flex flex-col gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder={getText("Search quiz list...", "क्विज खोजें...", "चाचण्या शोधा...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800/80 pl-10 pr-4 py-2 text-sm rounded-lg text-zinc-200 focus:outline-none focus:border-indigo-500/80 transition-all font-sans"
            />
          </div>

          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1">
              {getText("Quiz Analytics Dashboard", "परीक्षा इतिहास", "चाचणीचा इतिहास")} ({filteredQuizzes.length})
            </h3>

            {filteredQuizzes.length === 0 ? (
              <div className="text-center py-8 border border-zinc-800/30 rounded-xl bg-zinc-950/20">
                <ListChecks className="w-8 h-8 text-zinc-800 mx-auto mb-2 animate-pulse" />
                <p className="text-xs text-zinc-500">
                  {getText("No quiz worksheets", "कोई क्विज कार्ड नहीं है", "अजून कोणतीही चाचणी सोडवलेली नाही")}
                </p>
              </div>
            ) : (
              filteredQuizzes.map((quiz) => (
                <div
                  key={quiz.id}
                  onClick={() => handleSelectQuizForReview(quiz)}
                  className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-all ${
                    activeQuiz?.id === quiz.id
                      ? "border-indigo-500/50 bg-indigo-950/10"
                      : "border-zinc-805 bg-zinc-950 hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="p-1.5 rounded bg-zinc-900 border border-zinc-800 text-indigo-400">
                      <HelpCircle className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex flex-col text-left overflow-hidden">
                      <span className="text-xs font-semibold text-zinc-200 truncate w-40 md:w-52">{quiz.title}</span>
                      <span className="text-[10px] text-zinc-500 font-mono mt-0.5">
                        {quiz.completed 
                          ? `${getText("Completed", "पूर्ण", "पूर्ण")}: ${quiz.score}/${quiz.maxScore}` 
                          : getText("Unsolved Test", "अधूरी परीक्षा", "अधुरी चाचणी")}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={(e) => handleDeleteQuiz(quiz.id, e)}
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

      {/* RIGHT COLUMN: Active testing paper / Scoreboard results */}
      <div className="lg:col-span-8">
        {activeQuiz ? (
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 md:p-6 backdrop-blur-md flex flex-col h-full">
            
            {/* PAPER HEADER */}
            <div className="flex flex-col md:flex-row justify-between items-start border-b border-zinc-800/80 pb-4 mb-5 gap-3">
              <div>
                <h1 className="text-base md:text-lg font-bold text-zinc-100 flex items-center gap-2 tracking-tight">
                  <Award className="w-5 h-5 text-indigo-400" />
                  {activeQuiz.title}
                </h1>
                <p className="text-[10px] text-zinc-500 font-mono mt-1">
                  TYPE: {activeQuiz.questions?.[0]?.type?.toUpperCase() || "MIXED"} • {activeQuiz.questions.length} QUESTIONS
                </p>
              </div>

              {quizSubmitted && (
                <div className="flex items-center gap-3 bg-zinc-950/65 border border-zinc-800/80 p-2.5 rounded-lg">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono">My Score</span>
                    <span className="text-sm font-bold text-indigo-400">
                      {earnedScore} / {activeQuiz.maxScore} ({Math.round((earnedScore / activeQuiz.maxScore) * 100)}%)
                    </span>
                  </div>
                  <button
                    onClick={handleRetakeQuiz}
                    className="p-2 mb-0.5 hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                    title="Retake Quiz"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* TESTING SHEETS AND CARD FEED */}
            <div className="flex flex-col gap-5 overflow-y-auto max-h-[480px] pr-1">
              {activeQuiz.questions.map((q, qIndex) => {
                const isCorrect = (answers[q.id] || "").trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                const studentSelection = answers[q.id];

                return (
                  <div 
                    key={q.id} 
                    className={`p-4 rounded-xl border ${
                      quizSubmitted
                        ? isCorrect
                          ? "border-emerald-500/30 bg-emerald-950/5"
                          : "border-red-500/30 bg-red-950/5"
                        : "border-zinc-800/80 bg-zinc-950/40"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="text-xs font-bold text-indigo-400 font-mono mt-0.5">
                        Q{qIndex + 1}.
                      </span>
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-zinc-200 leading-relaxed">{q.questionText}</p>

                        {/* RENDER ACTIVE CHOICES FORMATS */}
                        {q.type === "mcq" && q.options ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 mt-3">
                            {q.options.map((option, optIdx) => {
                              const optLetter = String.fromCharCode(65 + optIdx); // A, B, C, D
                              const isSelected = studentSelection === option || studentSelection === optLetter || studentSelection === String(optIdx);

                              return (
                                <button
                                  key={optIdx}
                                  onClick={() => handleAnswerChange(q.id, option)}
                                  disabled={quizSubmitted}
                                  className={`p-3 rounded-lg border text-xs text-left font-medium transition-all cursor-pointer ${
                                    isSelected
                                      ? "border-indigo-500/60 bg-indigo-950/10 text-indigo-200"
                                      : "border-zinc-800/60 bg-zinc-950 hover:bg-zinc-900/60 text-zinc-300"
                                  }`}
                                >
                                  <span className="font-bold text-indigo-400 mr-2">{optLetter}.</span>
                                  {option}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          // Text input for fills & shorts
                          <div className="mt-3">
                            <input
                              type="text"
                              placeholder={getText("Write your answer here...", "अपना उत्तर यहाँ लिखें...", "तुमचे उत्तर येथे लिहा...")}
                              value={studentSelection || ""}
                              onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                              disabled={quizSubmitted}
                              className="w-full bg-zinc-950 border border-zinc-805 px-3 py-2 text-xs rounded-md text-zinc-200 focus:outline-none focus:border-indigo-500/40"
                            />
                          </div>
                        )}

                        {/* DISPLAY CORRECTIONS ON SUBMISSION */}
                        {quizSubmitted && (
                          <div className="mt-3.5 pt-3.5 border-t border-zinc-900 flex flex-col gap-1 text-xs">
                            <span className="flex items-center gap-1.5 font-bold">
                              {isCorrect ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-400 fill-emerald-400/10" />
                                  <span className="text-emerald-400">Correct Answer</span>
                                </>
                              ) : (
                                <>
                                  <X className="w-4 h-4 text-red-400" />
                                  <span className="text-red-400">Incorrect</span>
                                </>
                              )}
                            </span>
                            
                            <p className="text-zinc-300 mt-1">
                              <strong>{getText("Your Answer", "आपका उत्तर", "तुमचे उत्तर")}:</strong> {studentSelection || getText("Not answered", "उत्तर नहीं दिया", "उत्तर दिलेले नाही")}
                            </p>
                            <p className="text-zinc-300">
                              <strong>{getText("Correct Solution", "सही उत्तर", "योग्य उत्तर")}:</strong> {q.correctAnswer}
                            </p>
                            {q.explanation && (
                              <p className="text-zinc-500 italic mt-1 text-[11px] leading-relaxed">
                                <strong>{getText("AI Explanation", "स्पष्टीकरण", "स्पष्टीकरण")}:</strong> {q.explanation}
                              </p>
                            )}
                          </div>
                        )}

                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* EVALUATOR CONTROLLER BAR */}
            {!quizSubmitted && (
              <div className="mt-6 border-t border-zinc-800/50 pt-4 flex justify-end">
                <button
                  onClick={handleEvaluateQuiz}
                  className="flex items-center gap-1.5 px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-lg shadow-indigo-600/10 cursor-pointer transition-all"
                >
                  <Check className="w-4 h-4" />
                  {getText("Submit Answers & Score", "क्विज सबमिट करें", "चाचणी जमा करा")}
                </button>
              </div>
            )}

          </div>
        ) : (
          <div className="bg-zinc-900/10 border border-zinc-800/40 rounded-xl p-10 h-full flex flex-col items-center justify-center text-center">
            <Award className="w-12 h-12 text-zinc-800 mb-3 animate-pulse" />
            <h3 className="text-zinc-300 font-bold block mb-1">
              {getText("No Active Quiz Workbook", "कोई क्विज वर्तमान में सक्रिय नहीं है", "चाचणी निवडलेली नाही")}
            </h3>
            <p className="text-xs text-zinc-500 max-w-sm">
              {getText(
                "Generate custom mock quizzes to assess your proficiency, or review historical submissions from the list on the left side panel.",
                "स्व-मूल्यांकन के लिए ऊपर नए प्रश्न सेट जनरेट करें या परीक्षा सूची से चुनें",
                "स्वतःचे मूल्यमापन करण्यासाठी नवीन चाचणी तयार करा किंवा जुनी चाचणी तपासा"
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
