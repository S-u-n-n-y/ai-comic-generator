export interface Storyboard {
  id: string;
  sequence: number;
  scene_description: string;
  character_action: string;
  dialogue: string;
  image_prompt: string;
  image_url: string | null;
}

export interface Video {
  id: string;
  video_url: string | null;
  duration: number | null;
  status: string;
}

export interface Project {
  id: string;
  story_text: string;
  style: string;
  status: string;
  created_at: string;
  updated_at: string;
  storyboards: Storyboard[];
  video: Video | null;
}

export interface ProjectListItem {
  id: string;
  story_text: string;
  style: string;
  status: string;
  created_at: string;
  updated_at: string;
  thumbnail_url: string | null;
  storyboard_count: number;
}
