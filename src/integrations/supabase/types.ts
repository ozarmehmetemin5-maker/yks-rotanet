export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          question_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          question_id: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          question_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_chat_messages_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "arena_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arena_group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_groups: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_groups_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_participants: {
        Row: {
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          user_id?: string
        }
        Update: {
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_samples: {
        Row: {
          display_name: string
          id: number
          today_minutes: number
          total_minutes: number
          week_minutes: number
        }
        ComputedFields: never
        Insert: {
          display_name: string
          id: number
          today_minutes: number
          total_minutes: number
          week_minutes: number
        }
        Update: {
          display_name?: string
          id?: number
          today_minutes?: number
          total_minutes?: number
          week_minutes?: number
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          question_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_codes: {
        Row: {
          coach_id: string
          code: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          code?: string
          created_at?: string
        }
        Update: {
          coach_id?: string
          code?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_codes_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_links: {
        Row: {
          coach_id: string
          coach_name: string
          created_at: string
          id: string
          student_id: string
          student_name: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          coach_name: string
          created_at?: string
          id?: string
          student_id: string
          student_name: string
        }
        Update: {
          coach_id?: string
          coach_name?: string
          created_at?: string
          id?: string
          student_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_links_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_links_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_notes: {
        Row: {
          coach_id: string
          content: string
          created_at: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          coach_id?: string
          content: string
          created_at?: string
          id?: string
          student_id: string
        }
        Update: {
          coach_id?: string
          content?: string
          created_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_notes_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_questions: {
        Row: {
          added_at: string
          collection_id: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          collection_id: string
          question_id: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_questions_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          content: string
          created_at: string
          id: string
          parent_id: string | null
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          question_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_question_solves: {
        Row: {
          created_at: string
          day: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          question_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_question_solves_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_question_solves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_questions: {
        Row: {
          day: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          question_id: string
        }
        Update: {
          day?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_questions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_solved: {
        Row: {
          count: number
          day: string
          goal: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count: number
          day: string
          goal: number
          updated_at?: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          goal?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_solved_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      discussion_messages: {
        Row: {
          author_name: string
          content: string
          created_at: string
          exam_type: string
          id: string
          parent_id: string | null
          subject: string
          topic: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          content: string
          created_at?: string
          exam_type: string
          id?: string
          parent_id?: string | null
          subject: string
          topic?: string
          user_id?: string
        }
        Update: {
          author_name?: string
          content?: string
          created_at?: string
          exam_type?: string
          id?: string
          parent_id?: string | null
          subject?: string
          topic?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "discussion_messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "discussion_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discussion_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_sessions: {
        Row: {
          created_at: string
          distraction_count: number
          elapsed_seconds: number
          ended_at: string
          events: NonNullable<Json>
          focused_seconds: number
          id: string
          mode: string
          started_at: string
          subject_color: string
          subject_name: string
          target_minutes: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distraction_count?: number
          elapsed_seconds: number
          ended_at: string
          events?: NonNullable<Json>
          focused_seconds: number
          id?: string
          mode: string
          started_at: string
          subject_color?: string
          subject_name?: string
          target_minutes?: number | null
          user_id?: string
        }
        Update: {
          created_at?: string
          distraction_count?: number
          elapsed_seconds?: number
          ended_at?: string
          events?: NonNullable<Json>
          focused_seconds?: number
          id?: string
          mode?: string
          started_at?: string
          subject_color?: string
          subject_name?: string
          target_minutes?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_settings: {
        Row: {
          links: NonNullable<Json>
          note: string
          subjects: NonNullable<Json>
          tools: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          links?: NonNullable<Json>
          note?: string
          subjects?: NonNullable<Json>
          tools?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          links?: NonNullable<Json>
          note?: string
          subjects?: NonNullable<Json>
          tools?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      focus_status: {
        Row: {
          live_seconds: number
          status: string
          subject_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          live_seconds?: number
          status: string
          subject_name?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          live_seconds?: number
          status?: string
          subject_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      likes: {
        Row: {
          created_at: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          question_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "likes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string
          created_at: string
          detail: string | null
          id: string
          question_id: string | null
          read: boolean
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          detail?: string | null
          id?: string
          question_id?: string | null
          read?: boolean
          type: string
          user_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          question_id?: string | null
          read?: boolean
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pomodoro_timers: {
        Row: {
          duration_seconds: number
          elapsed_seconds: number
          phase: string
          running_since: string | null
          session_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          duration_seconds?: number
          elapsed_seconds?: number
          phase?: string
          running_since?: string | null
          session_id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          duration_seconds?: number
          elapsed_seconds?: number
          phase?: string
          running_since?: string | null
          session_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pomodoro_timers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          daily_goal_minutes: number
          daily_goal_questions: number
          display_name: string | null
          follower_count: number
          following_count: number
          id: string
          invite_code: string | null
          is_blocked: boolean
          onboarded_at: string | null
          package: string | null
          target_exam: string | null
          target_program: string | null
          username: string
          weekly_goal_minutes: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          daily_goal_minutes?: number
          daily_goal_questions?: number
          display_name?: string | null
          follower_count?: number
          following_count?: number
          id: string
          invite_code?: string | null
          is_blocked?: boolean
          onboarded_at?: string | null
          package?: string | null
          target_exam?: string | null
          target_program?: string | null
          username: string
          weekly_goal_minutes?: number
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          daily_goal_minutes?: number
          daily_goal_questions?: number
          display_name?: string | null
          follower_count?: number
          following_count?: number
          id?: string
          invite_code?: string | null
          is_blocked?: boolean
          onboarded_at?: string | null
          package?: string | null
          target_exam?: string | null
          target_program?: string | null
          username?: string
          weekly_goal_minutes?: number
        }
        Relationships: []
      }
      question_images: {
        Row: {
          created_at: string
          id: string
          path: string
          position: number
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          path: string
          position?: number
          question_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          position?: number
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_images_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_images_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          accepted_comment_id: string | null
          bookmark_count: number
          comment_count: number
          created_at: string
          description: string | null
          difficulty: string | null
          exam_type: string
          id: string
          instagram_url: string | null
          is_official: boolean
          like_count: number
          short_code: string | null
          solution_count: number
          status: string
          subject: string
          subtopic_id: string | null
          title: string
          topic_id: string | null
          updated_at: string
          user_id: string
          video_poster: string | null
          video_url: string | null
          youtube_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_comment_id?: string | null
          bookmark_count?: number
          comment_count?: number
          created_at?: string
          description?: string | null
          difficulty?: string | null
          exam_type: string
          id?: string
          instagram_url?: string | null
          is_official?: boolean
          like_count?: number
          short_code?: string | null
          solution_count?: number
          status?: string
          subject: string
          subtopic_id?: string | null
          title: string
          topic_id?: string | null
          updated_at?: string
          user_id: string
          video_poster?: string | null
          video_url?: string | null
          youtube_id?: string | null
        }
        Update: {
          accepted_comment_id?: string | null
          bookmark_count?: number
          comment_count?: number
          created_at?: string
          description?: string | null
          difficulty?: string | null
          exam_type?: string
          id?: string
          instagram_url?: string | null
          is_official?: boolean
          like_count?: number
          short_code?: string | null
          solution_count?: number
          status?: string
          subject?: string
          subtopic_id?: string | null
          title?: string
          topic_id?: string | null
          updated_at?: string
          user_id?: string
          video_poster?: string | null
          video_url?: string | null
          youtube_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_accepted_comment_id_fkey"
            columns: ["accepted_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_subtopic_id_fkey"
            columns: ["subtopic_id"]
            isOneToOne: false
            referencedRelation: "subtopics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          invitee_id: string
          inviter_id: string
          rewarded_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          invitee_id: string
          inviter_id: string
          rewarded_at?: string | null
        }
        Update: {
          created_at?: string
          invitee_id?: string
          inviter_id?: string
          rewarded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          comment_id: string | null
          created_at: string
          id: string
          message_id: string | null
          question_id: string | null
          reason: string
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          question_id?: string | null
          reason: string
          reporter_id: string
          status?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          id?: string
          message_id?: string | null
          question_id?: string | null
          reason?: string
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "discussion_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_sources: {
        Row: {
          campaign: string
          created_at: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string
          created_at?: string
          source: string
          user_id: string
        }
        Update: {
          campaign?: string
          created_at?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signup_sources_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      solution_steps: {
        Row: {
          content: string | null
          created_at: string
          id: string
          image_path: string | null
          position: number
          solution_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          image_path?: string | null
          position?: number
          solution_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          image_path?: string | null
          position?: number
          solution_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "solution_steps_solution_id_fkey"
            columns: ["solution_id"]
            isOneToOne: false
            referencedRelation: "solutions"
            referencedColumns: ["id"]
          },
        ]
      }
      solutions: {
        Row: {
          created_at: string
          id: string
          question_id: string
          user_id: string
          video_path: string | null
          youtube_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          user_id: string
          video_path?: string | null
          youtube_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          user_id?: string
          video_path?: string | null
          youtube_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "solutions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solutions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sessions: {
        Row: {
          created_at: string
          focus_session_id: string | null
          id: string
          minutes: number
          note: string
          source: string
          study_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          focus_session_id?: string | null
          id?: string
          minutes: number
          note?: string
          source?: string
          study_date?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          focus_session_id?: string | null
          id?: string
          minutes?: number
          note?: string
          source?: string
          study_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_focus_session_id_fkey"
            columns: ["focus_session_id"]
            isOneToOne: true
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subtopics: {
        Row: {
          created_at: string
          id: string
          name: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          topic_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subtopics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      topics: {
        Row: {
          created_at: string
          exam_type: string
          id: string
          name: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_type: string
          id?: string
          name: string
          subject: string
        }
        Update: {
          created_at?: string
          exam_type?: string
          id?: string
          name?: string
          subject?: string
        }
        Relationships: []
      }
      trial_exams: {
        Row: {
          created_at: string
          duration_minutes: number | null
          errors: NonNullable<Json>
          exam_date: string | null
          id: string
          position: number
          publisher: string
          track: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          errors?: NonNullable<Json>
          exam_date?: string | null
          id?: string
          position: number
          publisher?: string
          track: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          errors?: NonNullable<Json>
          exam_date?: string | null
          id?: string
          position?: number
          publisher?: string
          track?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_exams_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_targets: {
        Row: {
          program: string
          target_net: number
          track: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          program?: string
          target_net: number
          track: string
          updated_at?: string
          user_id: string
        }
        Update: {
          program?: string
          target_net?: number
          track?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_targets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge: string
          earned_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge: string
          earned_at?: string
          user_id: string
        }
        Update: {
          badge?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_assign_student: {
        Args: { _coach_id: string; _student_id: string }
        Returns: string
      }
      admin_list_coaches: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          student_names: string[]
          user_id: string
          username: string
        }[]
      }
      admin_set_blocked: {
        Args: { _blocked: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_coach: {
        Args: { _coach: boolean; _user_id: string }
        Returns: undefined
      }
      admin_set_official: {
        Args: { _official: boolean; _question_id: string }
        Returns: undefined
      }
      admin_set_question_video: {
        Args: {
          _question_id: string
          _video_poster: string
          _video_url: string
        }
        Returns: undefined
      }
      admin_signup_sources: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign: string
          last_signup: string
          signups: number
          source: string
        }[]
      }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_groups_board: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          display_name: string
          group_id: string
          is_owner: boolean
          name: string
          today_minutes: number
          total_minutes: number
          user_id: string
          week_minutes: number
        }[]
      }
      arena_leaderboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          is_sample: boolean
          today_minutes: number
          total_minutes: number
          user_id: string
          week_minutes: number
        }[]
      }
      award_badges: { Args: { _uid: string }; Returns: undefined }
      can_post: { Args: Record<PropertyKey, never>; Returns: boolean }
      claim_invite: { Args: { _code: string }; Returns: boolean }
      create_arena_group: { Args: { _name: string }; Returns: string }
      daily_question: { Args: Record<PropertyKey, never>; Returns: string }
      focus_group: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          status: string
          subject_name: string
          today_seconds: number
          user_id: string
        }[]
      }
      has_profanity: { Args: { _t: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      join_arena_group: { Args: { _code: string }; Returns: string }
      join_coach: { Args: { _code: string }; Returns: string }
      leave_arena_group: { Args: { _group_id: string }; Returns: undefined }
      log_solved: { Args: { _delta: number }; Returns: Json }
      my_progress: { Args: Record<PropertyKey, never>; Returns: Json }
      norm_email: { Args: { _e: string }; Returns: string }
      pomodoro_action: {
        Args: { p_action?: string; p_minutes?: number; p_phase?: string }
        Returns: Json
      }
      progress_of: { Args: { _uid: string }; Returns: Json }
      record_signup_source: {
        Args: { _campaign: string; _source: string }
        Returns: boolean
      }
      reward_referral: { Args: { _uid: string }; Returns: undefined }
      solve_daily_question: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "coach"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user", "coach"],
    },
  },
} as const
