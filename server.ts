import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

// Increase body payload limits for doc uploads & images OCR
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Helper for structured system prompt translation
function getSystemTranslationPrompt(lang: string) {
  if (lang === "hi") {
    return "सभी उत्तर हिंदी में दीजिये। सरल और सुबोध भाषा का उपयोग करें।";
  } else if (lang === "mr") {
    return "सर्व उत्तरे मराठीत द्या. सोपी आणि समजायला सोपी भाषा वापरा.";
  }
  return "Respond in English. Keep explanations clear, instructive and simplified.";
}

// Resiliency helper with exponential backoff retries and fallback models for high demand periods
async function generateContentWithRetryAndFallback(params: any, retries = 3, delay = 500): Promise<any> {
  const modelsToTry = [params.model, "gemini-flash-latest", "gemini-3.1-flash-lite"];
  let lastError: any = null;
  const currentApiKey = process.env.GEMINI_API_KEY || "";
  
  if (!currentApiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server. Please add it to your secrets.");
  }

  const dynamicAI = new GoogleGenAI({
    apiKey: currentApiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  for (const currentModel of modelsToTry) {
    if (!currentModel) continue;
    let currentDelay = delay;
    for (let i = 0; i < retries; i++) {
      try {
        console.log(`[Gemini Request] Using model: ${currentModel} (attempt ${i + 1}/${retries})`);
        return await dynamicAI.models.generateContent({
          ...params,
          model: currentModel
        });
      } catch (err: any) {
        lastError = err;
        const errMsg = err?.message || "";
        const errStatus = err?.status;
        const errStr = JSON.stringify(err);
        
        // Immediately trigger fallback for 503 or unavailable models to keep response fast!
        const isOverloadedOrUnavailable = 
          errMsg.includes("503") || 
          errMsg.includes("UNAVAILABLE") || 
          errMsg.includes("high demand") || 
          errMsg.includes("overloaded") || 
          errStatus === 503 ||
          errStr.includes("503") ||
          errStr.includes("UNAVAILABLE") ||
          errStr.includes("high demand");
          
        if (isOverloadedOrUnavailable) {
          console.warn(`[Gemini Overload] ${currentModel} is currently overloaded or experiencing high demand. Falling back immediately to next model to minimize student waiting times.`);
          break; // Exit retry loop for this model immediately to run fallback model!
        }

        const isRateLimited = 
          errMsg.includes("429") || 
          errStatus === 429 || 
          errStr.includes("429") ||
          errMsg.includes("quota") ||
          errStr.includes("quota");

        if (isRateLimited) {
          console.warn(`[Gemini Warning] Rate limit/Resource exhausted on ${currentModel}. Retrying in ${currentDelay}ms...`);
          await new Promise(resolve => setTimeout(resolve, currentDelay));
          currentDelay = Math.round(currentDelay * 1.5);
        } else {
          // Non-transient errors (invalid schema, configuration, etc.) -> break and try next or throw
          console.error(`[Gemini Error] Non-transient error on ${currentModel}:`, err);
          break;
        }
      }
    }
  }
  throw lastError;
}

// Live health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// 1. CHAT ASSISTANT PROXY
app.post("/api/chat", async (req, res): Promise<any> => {
  try {
    const { message, history = [], language = "en" } = req.body;
    const currentApiKey = process.env.GEMINI_API_KEY || "";

    if (!currentApiKey) {
      return res.status(500).json({ 
        error: "Gemini API Key is not configured on the server. Please add it to your secrets." 
      });
    }

    // Build contents with minimum 10-turn conversation limit (last 10 turns)
    const recentHistory = history.slice(-10);
    const contents: any[] = [];
    
    // Convert history into GoogleGenAI standard contents format
    recentHistory.forEach((h: any) => {
      contents.push({
        role: h.role === "user" ? "user" : "model",
        parts: [{ text: h.content }]
      });
    });

    // Add current user message
    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    const langInstruction = getSystemTranslationPrompt(language);
    const systemInstruction = `You are Saarthi AI, a brilliant, empathetic, and expert educational companion for students. 
Your goal is to guide students in India, especially in areas with low resources and poor connectivity.
Provide clear explanation, break down complex concepts, and support multi-step learning.
${langInstruction} 
If relevant, refer to mathematics, sciences, english, and social studies topics. Keep responses elegant, structured in markdown, and highly educational.`;

    const response = await generateContentWithRetryAndFallback({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    res.json({
      role: "assistant",
      content: response.text || "No response received",
      timestamp: new Date().toISOString(),
      citations: [] // we can inject citations based on retrieved documents in the future
    });
  } catch (error: any) {
    console.error("AI Chat Error:", error);
    res.status(500).json({ error: error.message || "Something went wrong" });
  }
});

// 2. STUDY NOTES GENERATOR PROXY
app.post("/api/generate-notes", async (req, res): Promise<any> => {
  try {
    const { topic, docText = "", language = "en" } = req.body;
    const currentApiKey = process.env.GEMINI_API_KEY || "";

    if (!currentApiKey) {
      return res.status(500).json({ error: "Gemini API Key is missing." });
    }

    const langPrompt = getSystemTranslationPrompt(language);
    const prompt = docText 
      ? `Generate structured study notes based on this uploaded text:\n\n${docText}\n\nAdditional instructions: ${langPrompt}`
      : `Generate high-quality, comprehensive study notes on the topic: "${topic}".\n\nAdditional instructions: ${langPrompt}`;

    const systemInstruction = `You are an expert tutor. Output high quality structured notes.
Explanations must be clear and complete. Format your output strictly using the JSON schema provided.`;

    const response = await generateContentWithRetryAndFallback({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Clear, concise title for notes" },
            summary: { type: Type.STRING, description: "High-level visual summary" },
            keyConcepts: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING }, 
              description: "Key concepts to remember" 
            },
            definitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING, description: "The term/phrase defined" },
                  definition: { type: Type.STRING, description: "Accurate, clear translation/definition" }
                },
                required: ["term", "definition"]
              },
              description: "Glossary of terms"
            },
            importantFacts: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Crucial fact lists, historical events or formulas"
            },
            contentMarkdown: { type: Type.STRING, description: "Fully embellished formatted study note article in markdown" }
          },
          required: ["title", "summary", "keyConcepts", "definitions", "importantFacts", "contentMarkdown"]
        }
      }
    });

    const notesData = JSON.parse(response.text || "{}");
    res.json(notesData);
  } catch (error: any) {
    console.error("Notes Generator Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate study notes" });
  }
});

// 3. QUIZ GENERATOR PROXY
app.post("/api/generate-quiz", async (req, res): Promise<any> => {
  try {
    const { topic, docText = "", language = "en", type = "mcq" } = req.body;
    const currentApiKey = process.env.GEMINI_API_KEY || "";

    if (!currentApiKey) {
      return res.status(500).json({ error: "Gemini API Key is missing." });
    }

    const langPrompt = getSystemTranslationPrompt(language);
    const prompt = docText
      ? `Create a 5-question comprehensive quiz covering this text:\n\n${docText}\n\nQuiz Type constraint: ${type}. Language: ${langPrompt}`
      : `Create a 5-question quiz on the topic: "${topic}".\n\nQuiz Type constraint: ${type}. Language: ${langPrompt}`;

    const systemInstruction = `You are a strict school evaluation system. Create a challenging, educational 5-question quiz.
Format your output strictly using the JSON schema provided. Options should only be populated if the quiz question type is 'mcq'. Make sure the correct answer matches exactly or points to option index if mcq.`;

    const response = await generateContentWithRetryAndFallback({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Title of the quiz" },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, description: "Unique string id, e.g. q1, q2" },
                  type: { type: Type.STRING, description: "Must be one of: mcq, fill_in_the_blank, short_answer" },
                  questionText: { type: Type.STRING, description: "The content question text" },
                  options: { 
                    type: Type.ARRAY, 
                    items: { type: Type.STRING }, 
                    description: "Populate with 4 items only if type is 'mcq'" 
                  },
                  correctAnswer: { type: Type.STRING, description: "The solution string or correct option index / answer" },
                  explanation: { type: Type.STRING, description: "Instructive feedback on why this answer is correct" }
                },
                required: ["id", "type", "questionText", "correctAnswer", "explanation"]
              }
            }
          },
          required: ["title", "questions"]
        }
      }
    });

    const quizData = JSON.parse(response.text || "{}");
    res.json(quizData);
  } catch (error: any) {
    console.error("Quiz Generator Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate quiz" });
  }
});

// 4. MULTIMODAL OCR EXTRACTOR PROXY
app.post("/api/ocr", async (req, res): Promise<any> => {
  try {
    const { fileName, fileType, fileData } = req.body;
    const currentApiKey = process.env.GEMINI_API_KEY || "";

    if (!currentApiKey) {
      return res.status(500).json({ error: "Gemini API Key is missing." });
    }

    let extractedText = "";
    let summaryText = "";

    // If text file
    if (fileType === "text/plain" || fileType === "txt" || fileType === "text/markdown") {
      const buffer = Buffer.from(fileData, "base64");
      extractedText = buffer.toString("utf8");

      // Generate a summary
      const response = await generateContentWithRetryAndFallback({
        model: "gemini-3.5-flash",
        contents: `Provide a detailed summarizing writeup of this text file named ${fileName}:\n\n${extractedText}`,
        config: {
          systemInstruction: "You are an assistant expert at condensing educational worksheets."
        }
      });
      summaryText = response.text || "No summary generated";
    } else {
      // It's an image file (PNG/JPG) -> Multi-modal execution
      const imagePart = {
        inlineData: {
          mimeType: fileType,
          data: fileData, // base64 payload
        },
      };

      const response = await generateContentWithRetryAndFallback({
        model: "gemini-3.5-flash",
        contents: {
          parts: [
            imagePart,
            { text: "Extract any educational or mathematical contents, handwritten or typed notes, tables, and paragraphs exactly from this image. Keep it structured. Also write a summary of the topic shown." }
          ]
        },
        config: {
          systemInstruction: "You are a specialized mathematical OCR parser and educational scanner. Extract everything cleanly."
        }
      });

      const fullOutput = response.text || "";
      const splitIndex = fullOutput.indexOf("### ");
      if (splitIndex !== -1) {
        extractedText = fullOutput.substring(0, splitIndex).trim();
        summaryText = fullOutput.substring(splitIndex).trim();
      } else {
        extractedText = fullOutput;
        summaryText = "Image details successfully scanned and transcribed.";
      }
    }

    res.json({
      textContent: extractedText || "Scanned text is empty.",
      summary: summaryText || "Summary completed."
    });
  } catch (error: any) {
    console.error("OCR API Error:", error);
    res.status(500).json({ error: error.message || "Failed to process and OCR file" });
  }
});

// Serve frontend assets
async function serveApp() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Saarthi AI server running at http://0.0.0.0:${PORT}`);
  });
}

serveApp();
