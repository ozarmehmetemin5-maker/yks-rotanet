import { supabase } from "@/integrations/supabase/client";
import { signPaths } from "./storage";
import type { AssistantMessage } from "./assistant";
import { parseMarks, type TrackKey, type Trial } from "./trials";
import type { ArenaRow, StudySession } from "./study";
import { parseProgress, type ServerProgress } from "./progress";
import { z } from "zod";
import type { PomodoroAction } from "./study";

export type Author = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  avatarSrc: string | null;
};

export type QuestionImage = { id: string; path: string; position: number; url: string | null };

export type QuestionItem = {
  id: string;
  user_id: string;
  exam_type: string;
  subject: string;
  title: string;
  description: string | null;
  status: string;
  difficulty: string | null;
  is_official: boolean;
  like_count: number;
  bookmark_count: number;
  comment_count: number;
  solution_count: number;
  created_at: string;
  topic: { id: string; name: string } | null;
  subtopic: { id: string; name: string } | null;
  accepted_comment_id: string | null;
  youtube_id: string | null;
  instagram_url: string | null;
  short_code: string | null;
  video_url: string | null;
  video_poster: string | null;
  author: Author | null;
  images: QuestionImage[];
};

type RawAuthor = Omit<Author, "avatarSrc">;
type RawQuestion = Omit<QuestionItem, "author" | "images"> & {
  author: RawAuthor | null;
  images: Array<{ id: string; path: string; position: number }> | null;
};

const AUTHOR = "id,username,display_name,avatar_url";
const Q_SELECT = `id,user_id,exam_type,subject,title,description,status,difficulty,is_official,like_count,bookmark_count,comment_count,solution_count,created_at,topic:topics!questions_topic_id_fkey(id,name),subtopic:subtopics!questions_subtopic_id_fkey(id,name),accepted_comment_id,youtube_id,instagram_url,short_code,video_url,video_poster,author:profiles!questions_user_id_fkey(${AUTHOR}),images:question_images!question_images_question_id_fkey(id,path,position)`;

async function hydrate(rows: RawQuestion[]): Promise<QuestionItem[]> {
  const paths: Array<string | null> = [];
  for (const r of rows) {
    paths.push(r.author?.avatar_url ?? null);
    for (const im of r.images ?? []) paths.push(im.path);
  }
  const urls = await signPaths(paths);
  return rows.map((r) => ({
    ...r,
    author: r.author ? withAvatar(r.author, urls) : null,
    images: [...(r.images ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((im) => ({ ...im, url: urls.get(im.path) ?? null })),
  }));
}

function withAvatar(a: RawAuthor, urls: Map<string, string>): Author {
  return { ...a, avatarSrc: a.avatar_url ? (urls.get(a.avatar_url) ?? null) : null };
}

export type SortKey = "yeni" | "begeni" | "kayit";
export type QuestionFilters = {
  exam?: string;
  subject?: string;
  topicId?: string;
  subtopicId?: string;
  /** ISO time; only questions created after it. */
  since?: string;
  difficulty?: string;
  officialOnly?: boolean;
  q?: string;
  username?: string;
  userId?: string;
  solved?: boolean;
  sort?: SortKey;
  status?: "published" | "draft" | "all";
  page?: number;
  pageSize?: number;
};

export const PAGE_SIZE = 12;

export async function fetchQuestions(f: QuestionFilters): Promise<{ items: QuestionItem[]; total: number }> {
  const size = f.pageSize ?? PAGE_SIZE;
  const page = Math.max(1, f.page ?? 1);
  let query = supabase.from("questions").select(Q_SELECT, { count: "exact" });
  const status = f.status ?? "published";
  if (status !== "all") query = query.eq("status", status);
  if (f.exam) query = query.eq("exam_type", f.exam);
  if (f.subject) query = query.eq("subject", f.subject);
  if (f.difficulty) query = query.eq("difficulty", f.difficulty);
  if (f.officialOnly) query = query.eq("is_official", true);
  if (f.topicId) query = query.eq("topic_id", f.topicId);
  if (f.since) query = query.gte("created_at", f.since);
  if (f.subtopicId) query = query.eq("subtopic_id", f.subtopicId);
  if (f.userId) query = query.eq("user_id", f.userId);
  if (f.solved) query = query.gt("solution_count", 0);
  if (f.q?.trim()) query = query.ilike("title", `%${f.q.trim()}%`);
  if (f.username?.trim()) {
    const { data: users, error: uErr } = await supabase
      .from("profiles")
      .select("id")
      .ilike("username", `%${f.username.trim().replace(/^@/, "")}%`)
      .limit(50);
    if (uErr) throw new Error(uErr.message);
    if (!users.length) return { items: [], total: 0 };
    query = query.in(
      "user_id",
      users.map((u) => u.id),
    );
  }
  if (f.sort === "begeni") query = query.order("like_count", { ascending: false });
  if (f.sort === "kayit") query = query.order("bookmark_count", { ascending: false });
  query = query.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { items: await hydrate(data as unknown as RawQuestion[]), total: count ?? 0 };
}

export async function fetchQuestionsByIds(ids: string[]): Promise<QuestionItem[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("questions").select(Q_SELECT).in("id", ids);
  if (error) throw new Error(error.message);
  const items = await hydrate(data as unknown as RawQuestion[]);
  const order = new Map(ids.map((id, i) => [id, i]));
  return items.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export async function fetchQuestion(id: string): Promise<QuestionItem | null> {
  const { data, error } = await supabase.from("questions").select(Q_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const [item] = await hydrate([data as unknown as RawQuestion]);
  return item ?? null;
}

export type SolutionStep = {
  id: string;
  position: number;
  content: string | null;
  image_path: string | null;
  imageUrl: string | null;
};
export type Solution = { id: string; user_id: string; created_at: string; video_path: string | null; youtube_id: string | null; author: Author | null; steps: SolutionStep[] };

export async function fetchSolutions(questionId: string): Promise<Solution[]> {
  const { data, error } = await supabase
    .from("solutions")
    .select(`id,user_id,created_at,video_path,youtube_id,author:profiles!solutions_user_id_fkey(${AUTHOR}),steps:solution_steps(id,position,content,image_path)`)
    .eq("question_id", questionId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = data as unknown as Array<{
    id: string;
    user_id: string;
    created_at: string;
    video_path: string | null;
    youtube_id: string | null;
    author: RawAuthor | null;
    steps: Array<Omit<SolutionStep, "imageUrl">> | null;
  }>;
  const urls = await signPaths(rows.flatMap((r) => [r.author?.avatar_url, ...(r.steps ?? []).map((s) => s.image_path)]));
  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    created_at: r.created_at,
    video_path: r.video_path,
    youtube_id: r.youtube_id,
    author: r.author ? withAvatar(r.author, urls) : null,
    steps: [...(r.steps ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({ ...s, imageUrl: s.image_path ? (urls.get(s.image_path) ?? null) : null })),
  }));
}

export type CommentItem = {
  id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  author: Author | null;
};

export async function fetchComments(questionId: string): Promise<CommentItem[]> {
  const { data, error } = await supabase
    .from("comments")
    .select(`id,user_id,parent_id,content,created_at,author:profiles!comments_user_id_fkey(${AUTHOR})`)
    .eq("question_id", questionId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const rows = data as unknown as Array<Omit<CommentItem, "author"> & { author: RawAuthor | null }>;
  const urls = await signPaths(rows.map((r) => r.author?.avatar_url));
  return rows.map((r) => ({ ...r, author: r.author ? withAvatar(r.author, urls) : null }));
}

export type ProfileItem = Author & {
  bio: string | null;
  is_blocked: boolean;
  follower_count: number;
  following_count: number;
  created_at: string;
  package: string | null;
  daily_goal_minutes: number;
  weekly_goal_minutes: number;
  target_exam: string | null;
  target_program: string | null;
  onboarded_at: string | null;
  invite_code: string | null;
};

const P_SELECT = "id,username,display_name,avatar_url,bio,is_blocked,follower_count,following_count,created_at,package,daily_goal_minutes,weekly_goal_minutes,target_exam,target_program,onboarded_at,invite_code";

async function hydrateProfiles(rows: Array<Omit<ProfileItem, "avatarSrc">>): Promise<ProfileItem[]> {
  const urls = await signPaths(rows.map((r) => r.avatar_url));
  return rows.map((r) => ({ ...r, avatarSrc: r.avatar_url ? (urls.get(r.avatar_url) ?? null) : null }));
}

export async function fetchProfileById(id: string): Promise<ProfileItem | null> {
  const { data, error } = await supabase.from("profiles").select(P_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const [p] = await hydrateProfiles([data]);
  return p ?? null;
}

export async function fetchProfileByUsername(username: string): Promise<ProfileItem | null> {
  const { data, error } = await supabase.from("profiles").select(P_SELECT).eq("username", username).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const [p] = await hydrateProfiles([data]);
  return p ?? null;
}

export async function fetchProfiles(opts: { limit: number; excludeId?: string | null; search?: string }): Promise<ProfileItem[]> {
  let query = supabase.from("profiles").select(P_SELECT).order("follower_count", { ascending: false }).order("created_at", { ascending: false }).limit(opts.limit);
  if (opts.excludeId) query = query.neq("id", opts.excludeId);
  if (opts.search?.trim()) query = query.ilike("username", `%${opts.search.trim()}%`);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return hydrateProfiles(data);
}

export type Topic = { id: string; exam_type: string; subject: string; name: string };

export async function fetchTopics(): Promise<Topic[]> {
  const { data, error } = await supabase.from("topics").select("id,exam_type,subject,name").order("name");
  if (error) throw new Error(error.message);
  return data;
}

export type Reactions = { likes: Set<string>; bookmarks: Set<string>; following: Set<string> };

export async function fetchReactions(userId: string): Promise<Reactions> {
  const [l, b, f] = await Promise.all([
    supabase.from("likes").select("question_id").eq("user_id", userId),
    supabase.from("bookmarks").select("question_id").eq("user_id", userId),
    supabase.from("follows").select("following_id").eq("follower_id", userId),
  ]);
  if (l.error || b.error || f.error) throw new Error("Veriler yüklenemedi");
  return {
    likes: new Set(l.data.map((r) => r.question_id)),
    bookmarks: new Set(b.data.map((r) => r.question_id)),
    following: new Set(f.data.map((r) => r.following_id)),
  };
}

export async function fetchReactionIds(table: "likes" | "bookmarks", userId: string): Promise<string[]> {
  const { data, error } = await supabase.from(table).select("question_id,created_at").eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data.map((r) => r.question_id);
}

export type Collection = { id: string; name: string; created_at: string; questionIds: string[] };

export async function fetchCollections(userId: string): Promise<Collection[]> {
  const { data, error } = await supabase
    .from("collections")
    .select("id,name,created_at,items:collection_questions(question_id)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data as unknown as Array<{ id: string; name: string; created_at: string; items: Array<{ question_id: string }> | null }>;
  return rows.map((r) => ({ id: r.id, name: r.name, created_at: r.created_at, questionIds: (r.items ?? []).map((i) => i.question_id) }));
}

/** The signed-in student's own assistant chat for one question, oldest first. */
export async function fetchAssistantChat(questionId: string, userId: string): Promise<AssistantMessage[]> {
  const { data, error } = await supabase.from("ai_chat_messages").select("id,role,content,created_at").eq("question_id", questionId).eq("user_id", userId).order("created_at", { ascending: true }).limit(200);
  if (error) throw new Error(error.message);
  return data.map((m) => ({ ...m, role: m.role === "assistant" ? "assistant" : "user" }));
}

export async function fetchTrials(userId: string, track: TrackKey): Promise<Trial[]> {
  const { data, error } = await supabase.from("trial_exams").select("position,publisher,exam_date,duration_minutes,errors").eq("user_id", userId).eq("track", track).order("position");
  if (error) throw new Error(error.message);
  return data.map((row) => ({ ...row, errors: parseMarks(row.errors) }));
}

export type CoachLink = { id: string; coach_id: string; student_id: string; coach_name: string; student_name: string };

/** Links the signed-in user is part of, as coach or as student (the database hides all others). */
export async function fetchCoachLinks(): Promise<CoachLink[]> {
  const { data, error } = await supabase.from("coach_links").select("id,coach_id,student_id,coach_name,student_name").order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchCoachCode(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from("coach_codes").select("code").eq("coach_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.code ?? null;
}

export async function fetchRoles(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(error.message);
  return data.map((r) => r.role);
}

const STUDY = "id,study_date,minutes,source,note,focus_session_id,created_at";
const pomodoroSchema = z.object({
  session_id: z.string(), phase: z.enum(["work", "break"]), status: z.enum(["idle", "running", "paused", "done"]),
  duration_seconds: z.number(), elapsed_seconds: z.number(), running_since: z.string().nullable(), server_now: z.string(),
});

export async function runPomodoro(action: PomodoroAction = "sync", minutes = 25, phase: "work" | "break" = "work") {
  const { data, error } = await supabase.rpc("pomodoro_action", { p_action: action, p_minutes: minutes, p_phase: phase });
  if (error) throw new Error(error.message);
  return pomodoroSchema.parse(data);
}

/** A student's study minutes; the database also lets their linked coach read them. */
export async function fetchStudySessions(userId: string): Promise<StudySession[]> {
  const { data, error } = await supabase.from("study_sessions").select(STUDY).eq("user_id", userId).order("study_date", { ascending: false }).order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchLeaderboard(): Promise<ArenaRow[]> {
  const { data, error } = await supabase.rpc("arena_leaderboard");
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchArenaSeat(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("arena_participants").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}

export async function fetchSolvedCount(userId: string): Promise<number> {
  const { count, error } = await supabase.from("solutions").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export type ChatMessage = { id: string; user_id: string; author_name: string; parent_id: string | null; exam_type: string; subject: string; topic: string; content: string; created_at: string };
export type ChatThread = ChatMessage & { replies: ChatMessage[] };
const CHAT = "id,user_id,author_name,parent_id,exam_type,subject,topic,content,created_at";

/** Newest threads first, each with its replies oldest first. */
export async function fetchChat(filters: { exam?: string; subject?: string }): Promise<ChatThread[]> {
  let query = supabase.from("discussion_messages").select(CHAT).is("parent_id", null).order("created_at", { ascending: false }).limit(60);
  if (filters.exam) query = query.eq("exam_type", filters.exam);
  if (filters.subject) query = query.eq("subject", filters.subject);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  if (!data.length) return [];
  const replies = await supabase.from("discussion_messages").select(CHAT).in("parent_id", data.map((m) => m.id)).order("created_at", { ascending: true }).limit(1000);
  if (replies.error) throw new Error(replies.error.message);
  return data.map((m) => ({ ...m, replies: replies.data.filter((r) => r.parent_id === m.id) }));
}

export type CoachNote = { id: string; coach_id: string; student_id: string; content: string; created_at: string };
/** Notes the signed-in user wrote as coach or received as student. */
export async function fetchCoachNotes(studentId: string): Promise<CoachNote[]> {
  const { data, error } = await supabase.from("coach_notes").select("id,coach_id,student_id,content,created_at").eq("student_id", studentId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return data;
}

/** Points, streak, goal and badges, computed by the database for the signed-in student; also awards any badge now earned. */
export async function fetchProgress(): Promise<ServerProgress> {
  const { data, error } = await supabase.rpc("my_progress");
  if (error) throw new Error(error.message);
  return parseProgress(data);
}

/** Adds (or takes back) questions solved today; the database keeps the day in Turkish time and applies no daily ceiling. */
export async function logSolved(delta: number): Promise<ServerProgress> {
  const { data, error } = await supabase.rpc("log_solved", { _delta: delta });
  if (error) throw new Error(error.message);
  return parseProgress(data);
}

export type Subtopic = { id: string; topic_id: string; name: string };
export async function fetchSubtopics(): Promise<Subtopic[]> {
  const { data, error } = await supabase.from("subtopics").select("id,topic_id,name").order("name").limit(2000);
  if (error) throw new Error(error.message);
  return data;
}

export type GroupMember = { user_id: string; display_name: string; today_minutes: number; week_minutes: number; total_minutes: number };
export type ArenaGroup = { id: string; name: string; code: string; isOwner: boolean; members: GroupMember[] };
/** The caller's friend groups with every member's minutes; names come from the function because profiles are private. */
export async function fetchArenaGroups(): Promise<ArenaGroup[]> {
  const { data, error } = await supabase.rpc("arena_groups_board");
  if (error) throw new Error(error.message);
  const groups = new Map<string, ArenaGroup>();
  for (const r of data) {
    const g = groups.get(r.group_id) ?? { id: r.group_id, name: r.name, code: r.code, isOwner: r.is_owner, members: [] };
    g.members.push({ user_id: r.user_id, display_name: r.display_name, today_minutes: r.today_minutes, week_minutes: r.week_minutes, total_minutes: r.total_minutes });
    groups.set(r.group_id, g);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

export type TrialTarget = { program: string; target_net: number };
export async function fetchTrialTarget(userId: string, track: TrackKey): Promise<TrialTarget | null> {
  const { data, error } = await supabase.from("trial_targets").select("program,target_net").eq("user_id", userId).eq("track", track).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { program: data.program, target_net: Number(data.target_net) } : null;
}

/** Today's question (Turkish time), the same for everyone; null while nothing is published. */
export async function fetchDailyQuestion(): Promise<QuestionItem | null> {
  const { data, error } = await supabase.rpc("daily_question");
  if (error) throw new Error(error.message);
  return data ? fetchQuestion(data) : null;
}

/** Marks today's question as solved once; it counts as one solved question plus the daily bonus. */
export async function solveDailyQuestion(): Promise<ServerProgress> {
  const { data, error } = await supabase.rpc("solve_daily_question");
  if (error) throw new Error(error.message);
  return parseProgress(data);
}

export type InviteStats = { joined: number; rewarded: number };
export async function fetchInviteStats(userId: string): Promise<InviteStats> {
  const { data, error } = await supabase.from("referrals").select("rewarded_at").eq("inviter_id", userId).limit(1000);
  if (error) throw new Error(error.message);
  return { joined: data.length, rewarded: data.filter((r) => r.rewarded_at).length };
}
