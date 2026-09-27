export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string;
  note_count?: number;
};
export type Note = {
  creator_name?: string;
  creator_id?: string | null;
  moderation_status?: string;
  rejection_reason?: string;
  id: string | number;
  title: string;
  slug: string;
  short_description: string;
  description: string | null;
  price: number;
  original_price?: number;
  discounted_price?: number;
  public_preview_page_count?: number;
  locked_preview_page_count?: number;
  cover_source?: "uploaded" | "generated" | null;
  previews?: Preview[];
  page_count: number | null;
  category_id: string | null;
  difficulty: string;
  experience_level: string;
  topics: string[];
  cover_path: string | null;
  featured: boolean;
  popular: boolean;
  published: boolean;
  created_at: string;
  updated_at: string;
  category: Category | null;
};
export type Preview = {
  id: string;
  storage_path: string;
  position: number;
  page_number: number;
  preview_type: "public" | "locked";
};
export type AdminNote = Note & { pdf_path: string | null; previews: Preview[] };
export type ActionState = {
  error?: string;
  success?: string;
  id?: string;
  safeToCleanup?: boolean;
};
export const difficulties = ["Beginner", "Intermediate", "Advanced"] as const;
export const experienceLevels = [
  "Fresher",
  "0-2 Years",
  "2-4 Years",
  "4+ Years",
  "All Levels",
] as const;
