
import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { AnalysisResponse, FileData } from "../types";

export interface AnalyzeOptions {
    mode: 'cv' | 'letter';
    includeRewrite: boolean;
}

// Helper to try and fix common truncated JSON issues
const repairTruncatedJSON = (jsonString: string): string => {
    let repaired = jsonString.trim();
    // If it ends with a comma, remove it
    if (repaired.endsWith(',')) {
        repaired = repaired.slice(0, -1);
    }
    // Check for unbalanced braces/brackets and append them
    // This is a naive heuristic but works for simple cutoffs
    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/]/g) || []).length;

    if (openBraces > closeBraces) {
        repaired += "}".repeat(openBraces - closeBraces);
    }
    if (openBrackets > closeBrackets) {
        repaired += "]".repeat(openBrackets - closeBrackets);
    }
    // Ensure it ends with the main object closure if completely missing
    if (!repaired.endsWith('}')) {
        repaired += '}';
    }
    return repaired;
};

export const analyzeCV = async (
  apiKey: string,
  cvFile: FileData,
  jobDescription: string,
  options: AnalyzeOptions
): Promise<AnalysisResponse> => {
  if (!apiKey) throw new Error("API Key is missing");

  const { mode, includeRewrite } = options;
  const ai = new GoogleGenAI({ apiKey });

  // NOTE: When using googleSearch, responseSchema is NOT supported.
  // We must enforce JSON structure via the prompt.
  
  let systemInstruction = `
    ROLE: You are an elite Executive Recruiter and Senior ATS Architect with 20+ years of experience.
    
    CAPABILITY: You have access to REAL-TIME GOOGLE SEARCH.
    ACTION: You MUST first search for the Company Name and Role found in the Job Description. 
    RESEARCH GOAL: Find recent company news, core values, and specific project technologies to tailor the output.
    
    OBJECTIVE: ${mode === 'cv' ? 'Perform a rigorous Gap Analysis and completely rewrite the CV to be "top 1%".' : 'Write a persuasive, executive-level Cover Letter.'}
    
    CRITICAL OUTPUT RULES:
    1. You MUST output a SINGLE VALID JSON object. 
    2. Do NOT output Markdown code blocks (e.g. \`\`\`json). Start with { and end with }.
    3. Do NOT include any conversational text before or after the JSON.
    4. Escape all newlines as \\n and all double quotes as \\" within string fields. e.g., "he said \\"hello\\""
    
    JSON STRUCTURE TO FOLLOW:
    {
      "matchScore": number (0-100),
      "matchingKeywords": ["string", "string"],
      "missingMustHaves": ["string", "string"],
      "pointers": [ { "keyword": "string", "suggestion": "string" } ],
      ${mode === 'cv' && includeRewrite ? `
      "cvSections": [
        { 
          "sectionTitle": "string", 
          "content": ["string_line_1", "string_line_2"] 
        }
      ],` : ''}
      ${mode === 'letter' ? `"coverLetter": "string",` : ''}
    }
  `;

  if (mode === 'cv') {
    systemInstruction += `
      PROCESS (CV OPTIMIZATION):
      1. RESEARCH: Use Google Search to find the company's culture/news.
      2. ANALYZE: Deeply understand the Source CV and the Target Job Description.
      3. GAP ANALYSIS: Identify specific keywords missing from the CV. Be strict.
      4. POINTERS: Generate highly specific suggestions.
      ${includeRewrite ? `
      5. REWRITE STRATEGY (Harvard/Oxford Standard):
         - TONE: Authoritative, Results-Driven, Executive. Use "Power Verbs".
         - FORMAT: Return the CV as structured SECTIONS in the "cvSections" array.
         - FORMATTING RULES (STRICT):
           * Start every bullet point with a simple hyphen ("- ").
           * Do NOT use asterisks (*) or double asterisks (**) anywhere. Do NOT bold text using markdown.
         - VISUAL DISTINCTION (CRITICAL):
           * ORIGINAL CONTENT: Keep in standard sentence case (e.g., "- Led a team of 10 developers.").
           * NEW/ADDED CONTENT: Any specific keywords, phrases, or entire bullet points you ADD to match the JD that were not in the original CV MUST be written in ALL CAPS.
             (e.g., "- Managed project timelines and OPTIMIZED WORKFLOWS USING AGILE METHODOLOGIES.")
             This is to help the user identify exactly what was added by the AI.
         - CONTENT: 
           * Transform passive duties into active achievements.
           * Integrate JD keywords naturally.
           * Ensure dates are strictly right-aligned.
           * Sections: HEADER, SUMMARY (Tailored to company news/values), SKILLS, EXPERIENCE, EDUCATION.
         ` 
      : ''
      }
    `;
  } else {
    systemInstruction += `
      PROCESS (COVER LETTER):
      1. RESEARCH: Use Google Search to find the company's recent achievements or "About Us" values.
      2. GENERATE: Write a cover letter that explicitly mentions these findings.
         - Tone: Confident, Professional.
         - Structure: Hook -> Bridge -> Ask.
         - Mention the specific company and role.
    `;
  }

  const prompt = `
    JOB DESCRIPTION:
    "${jobDescription}"

    ${mode === 'cv' 
      ? `PERFORM ELITE CV OPTIMIZATION. ${includeRewrite ? 'Rewrite the CV to target this role specifically.' : 'Analyze gaps only.'}` 
      : 'Generate a tailored Cover Letter.'}
    
    Use Google Search to enhance relevance.
    Return strictly JSON.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview", 
      config: {
        systemInstruction: systemInstruction,
        // responseSchema REMOVED because it conflicts with googleSearch tool
        temperature: 0, 
        maxOutputTokens: 20000,
        thinkingConfig: { thinkingBudget: 16384 },
        tools: [{ googleSearch: {} }], // Enable Real-Time Search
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
        if (response.candidates && response.candidates[0].finishReason) {
            throw new Error(`AI Analysis Blocked. Reason: ${response.candidates[0].finishReason}`);
        }
        throw new Error("No response from AI");
    }

    // Sanitize: Find the JSON object manually since Schema is disabled
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
        text = jsonMatch[0];
    } else {
        // Fallback cleanup
        text = text.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    }

    let result: any;
    try {
        result = JSON.parse(text);
    } catch (e) {
        console.warn("Initial JSON parse failed, attempting repair...");
        const repairedText = repairTruncatedJSON(text);
        try {
            result = JSON.parse(repairedText);
        } catch (finalError) {
             console.error("Failed to parse JSON even after repair:", finalError);
             throw new Error("The AI response was malformed. Please try again.");
        }
    }

    // Transform cvSections if present
    if (result.cvSections && Array.isArray(result.cvSections)) {
        result.cvSections = result.cvSections.map((s: any) => ({
            ...s,
            content: Array.isArray(s.content) ? s.content.join('\n') : (s.content || '')
        }));

        result.draftCVContent = result.cvSections
            .map((s: any) => `${s.sectionTitle?.toUpperCase() || ''}\n${s.content || ''}`)
            .join('\n\n');
    }

    const finalResult = result as AnalysisResponse;

    // Attach usage metadata if available
    if (response.usageMetadata) {
      finalResult.tokenUsage = {
        promptTokens: response.usageMetadata.promptTokenCount || 0,
        responseTokens: response.usageMetadata.candidatesTokenCount || 0,
        totalTokens: response.usageMetadata.totalTokenCount || 0
      };
    }
    
    // Attach Grounding (Search) Metadata
    if (response.candidates && response.candidates[0].groundingMetadata) {
        finalResult.groundingMetadata = response.candidates[0].groundingMetadata;
    }

    return finalResult;
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    if (error instanceof Error && error.message.includes('MAX_TOKENS')) {
        throw new Error("AI Analysis Blocked: The CV and JD are too long.");
    }
    if (error instanceof Error && (error.message.includes('error code: 6') || error.message.includes('403'))) {
        throw new Error("API Error: Access Denied. Ensure 'Generative Language API' is enabled.");
    }
    throw error;
  }
};
