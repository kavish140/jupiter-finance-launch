import { queryOptions } from "@tanstack/react-query";
import { supabase } from "./supabase";

export interface PostItem {
  id: string;
  slug: string;
  title: string;
  excerpt?: string;
  body?: string;
  category?: string;
  publishedAt?: string;
}

interface VideoItem {
  videoId: string;
  title: string;
  description?: string;
  publishedAt?: string;
  thumbnailUrl?: string;
  url?: string;
}

// Only these public projections can enter the request's hydration state.
const summary = "id,slug,title,excerpt,category,publishedAt";

export const postsQuery = (limit?: number) => queryOptions({
  queryKey: ["posts", limit ?? "all"],
  queryFn: async (): Promise<PostItem[]> => {
    const query = supabase.from("posts").select(summary).order("publishedAt", { ascending: false });
    if (limit) query.limit(limit);
    const { data, error } = await query.abortSignal(AbortSignal.timeout(4000));
    if (error) throw error;
    return data ?? [];
  },
});

export const videosQuery = queryOptions({
  queryKey: ["videos"],
  queryFn: async (): Promise<VideoItem[]> => {
    const { data, error } = await supabase.from("videos")
      .select("videoId,title,description,publishedAt,thumbnailUrl,url")
      .order("publishedAt", { ascending: false }).limit(4).abortSignal(AbortSignal.timeout(4000));
    if (error) throw error;
    return data ?? [];
  },
});

export const articleQuery = (slug: string) => queryOptions({
  queryKey: ["article", slug],
  queryFn: async () => {
    const { data, error } = await supabase.from("posts").select("id,slug,title,excerpt,category,publishedAt,body")
      .eq("slug", slug).abortSignal(AbortSignal.timeout(4000)).maybeSingle();
    if (error) throw error;
    const post: PostItem | null = data;
    if (!post?.category) return { post, related: [] as PostItem[] };
    const { data: related } = await supabase.from("posts").select(summary)
      .eq("category", post.category).neq("slug", slug).limit(3).abortSignal(AbortSignal.timeout(3000));
    return { post, related: (related ?? []) as PostItem[] };
  },
});

// Do not allow embedded content to terminate a JSON or JSON-LD script.
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
