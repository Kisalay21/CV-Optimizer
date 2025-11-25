import { GoogleGenAI, Type, Schema } from "@google/genai";
import { AnalysisResponse, FileData } from "../types";

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    matchScore: {
      type: Type.NUMBER,
      description: "The percentage match score (0-100) based on critical keywords.",
    },
    matchingKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of keywords from the JD found in the CV.",
    },
    missingMustHaves: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of Tier 1 (Must-Have) keywords missing from the CV.",
    },
    pointers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          keyword: { type: Type.STRING },
          suggestion: { type: Type.STRING, description: "A suggested bullet point to bridge the gap." },
        },
        required: ["keyword", "suggestion"],
      },
    },
    draftCVContent: {
      type: Type.STRING,
      description: "The full re-written CV content in Harvard/Oxford format (plain text/markdown).",
    },
  },
  required: ["matchScore", "matchingKeywords", "missingMustHaves", "pointers", "draftCVContent"],
};

export const analyzeCV = async (
  apiKey: string,
  cvFile: FileData,
  jobDescription: string
): Promise<AnalysisResponse> => {
  if (!apiKey) throw new Error("API Key is missing");

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `
    ROLE: You are an expert Chief Career Strategist and Senior ATS Technical Architect.
    OBJECTIVE: Perform a deep gap analysis between the User's CV and the Job Description (JD). Maximize the match score.
    
    PROCESS:
    1. Extract text from the provided CV file.
    2. Extract keywords from the JD (Tier 1: Must-Have, Tier 2: Nice-to-Have).
    3. Calculate Match Percentage: (Matches Found / Total Critical Keywords) * 100.
    4. Identify Gaps: Missing Tier 1 keywords.
    5. Generate Pointers: Suggest specific bullet points to address missing keywords.
    6. Rewrite CV:
       - Strict Harvard/Oxford Resume Standard.
       - Reverse-chronological order.
       - Serif font style formatting (implied by text structure).
       - No photos.
       - Clear capitalized section headers.
       - Dates right-aligned.
       - Strong power verbs.
  `;

  const prompt = `
    Here is the Job Description:
    "${jobDescription}"

    Please analyze the attached CV file against this JD.
    Return the result in JSON format including the calculated Match Score, Lists of keywords, Pointers for improvement, and the Full Draft of the optimized CV.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: cvFile.mimeType,
                data: cvFile.base64,
              },
            },
          ],
        },
      ],
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");

    return JSON.parse(text) as AnalysisResponse;
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw error;
  }
};