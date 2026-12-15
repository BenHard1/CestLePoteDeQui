export type Profile = {
  id: string
  display_name: string
  emoji: string
  created_at: string
}

export type Category = {
  id: string
  name: string
  emoji: string
  color: string
  position: number
}

export type Action = {
  id: string
  target_id: string
  author_id: string
  category_id: string
  title: string
  details: string | null
  status: 'open' | 'closed'
  votes_cast: number
  created_at: string
  closes_at: string
  closed_at: string | null
  valid_count: number | null
  invalid_count: number | null
  is_valid: boolean | null
  final_score: number | null
}

export type Vote = {
  action_id: string
  voter_id: string
  is_valid: boolean
  score: number | null
  is_author: boolean
  revised: boolean
}

export type Defense = {
  action_id: string
  author_id: string
  body: string | null
  audio_path: string | null
  audio_seconds: number | null
  waived: boolean
  created_at: string
}
