
export interface Pointer {
  keyword: string;
  suggestion: string;
}

export interface AnalysisResponse {
  matchScore?: number;
  matchingKeywords?: string[];
  missingMustHaves?: string[];
  pointers?: Pointer[];
  draftCVContent?: string;
  coverLetter?: string;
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
