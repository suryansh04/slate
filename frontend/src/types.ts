// Keep in sync with backend/app/schemas.py.

export type ContentKind = 'song' | 'film'
export type Tone = 'cinematic' | 'viral' | 'lofi'
export type Section = 'titles' | 'description' | 'hashtags'

export const ALL_SECTIONS: Section[] = ['titles', 'description', 'hashtags']

export interface GenerationRequest {
  topic: string
  kind: ContentKind
  tone: Tone
  sections?: Section[]
}

/** A section is null when the request did not ask for it. */
export interface GeneratedContent {
  titles: string[] | null
  description: string | null
  hashtags: string[] | null
}

export interface GenerationMeta {
  model: string
  sections: Section[]
}

export interface GenerationResponse {
  data: GeneratedContent
  meta: GenerationMeta
}

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    details: unknown
  }
}
