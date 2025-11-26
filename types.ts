
export interface Pointer {
  keyword: string;
  suggestion: string;
}

export interface TokenUsage {
  promptTokens: number;
  responseTokens: number;
  totalTokens: number;
}

export interface CVSection {
  sectionTitle: string;
  content: string;
}

export interface WebSource {
    uri?: string;
    title?: string;
}

export interface GroundingMetadata {
    searchEntryPoint?: { renderedContent?: string };
    groundingChunks?: Array<{
        web?: WebSource;
    }>;
}

export interface AnalysisResponse {
  matchScore?: number;
  matchingKeywords?: string[];
  missingMustHaves?: string[];
  pointers?: Pointer[];
  draftCVContent?: string; // Kept for fallback/compat
  cvSections?: CVSection[]; // New structured format
  coverLetter?: string;
  tokenUsage?: TokenUsage;
  groundingMetadata?: GroundingMetadata; // New: Search sources
}

export enum AnalysisStatus {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  COMPLETE = 'COMPLETE',
  ERROR = 'ERROR',
}

export interface FileData {
  base64: string;
  mimeType: string;
  name: string;
}
