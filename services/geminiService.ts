
import { GoogleGenAI, Type, Schema, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { AnalysisResponse, FileData } from "../types";

// Schema for CV Optimization Only
const CV_SCHEMA: Schema = {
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

// Schema for Cover Letter Only
const LETTER_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    coverLetter: {
      type: Type.STRING,
      description: "A professional cover letter tailored to the JD, incorporating key skills and addressing gaps.",
    },
  },
  required: ["coverLetter"],
};

export const analyzeCV = async (
  apiKey: string,
  cvFile: FileData,
  jobDescription: string,
  mode: 'cv' | 'letter'
): Promise<AnalysisResponse> => {
  if (!apiKey) throw new Error("API Key is missing");

  const ai = new GoogleGenAI({ apiKey });

  // Select Schema and Prompt based on mode
  const schema = mode === 'cv' ? CV_SCHEMA : LETTER_SCHEMA;
  
  let systemInstruction = `
    ROLE: You are an expert Chief Career Strategist and Senior ATS Technical Architect.
    OBJECTIVE: ${mode === 'cv' ? 'Perform a deep gap analysis and optimize the CV.' : 'Write a high-impact Cover Letter.'}
    
    CRITICAL RULES:
    1. Output strictly valid JSON.
    2. Escape all newlines (\\n) and quotes (\\") within string fields.
    3. Do NOT output Markdown code blocks (e.g. \`\`\`json).
    4. Do NOT output the raw base64 data of the file.
  `;

  if (mode === 'cv') {
    systemInstruction += `
      PROCESS (CV OPTIMIZATION):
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
  } else {
    systemInstruction += `
      PROCESS (COVER LETTER):
      1. Analyze the CV to understand the candidate's core strengths and experience.
      2. Analyze the JD to identify 'Must-Have' requirements.
      3. Generate Cover Letter:
         - Create a compelling, one-page cover letter.
         - Use the candidate's contact info as the header (if available in CV).
         - Address the specific company/role from the JD.
         - Highlight the matches found in the CV.
         - Strategically address any gaps by framing transferrable skills.
         - Maintain the Harvard/Oxford professional tone.
    `;
  }

  const prompt = `
    Here is the Job Description:
    "${jobDescription}"

    ${mode === 'cv' 
      ? 'Perform the Gap Analysis and CV Rewrite.' 
      : 'Generate a tailored Cover Letter based on this JD and the attached CV.'}
    
    Return the result in JSON format matching the schema.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0, // Deterministic output
        maxOutputTokens: 8192,
        safetySettings: [
           { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
           { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
           { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
           { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE }
        ]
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

    let text = response.text;
    if (!text) {
        // Fallback error handling if response is blocked
        if (response.candidates && response.candidates[0].finishReason) {
            throw new Error(`AI Analysis Blocked. Reason: ${response.candidates[0].finishReason}`);
        }
        throw new Error("No response from AI");
    }

    // Sanitize: Remove Markdown code blocks if present
    text = text.replace(/^```json\s*/, '').replace(/\s*```$/, '');

    return JSON.parse(text) as AnalysisResponse;
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw error;
  }
};
