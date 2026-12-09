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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      artist_origin_overrides: {
        Row: {
          artist_key: string
          country_code: string
          updated_at: string
          user_id: string
        }
        Insert: {
          artist_key: string
          country_code: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          artist_key?: string
          country_code?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      artist_wishlist: {
        Row: {
          artist: string
          artist_image_url: string | null
          artist_key: string
          created_at: string
          genre: string | null
          id: string
          note: string | null
          user_id: string
        }
        Insert: {
          artist: string
          artist_image_url?: string | null
          artist_key: string
          created_at?: string
          genre?: string | null
          id?: string
          note?: string | null
          user_id?: string
        }
        Update: {
          artist?: string
          artist_image_url?: string | null
          artist_key?: string
          created_at?: string
          genre?: string | null
          id?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      artist_origins: {
        Row: {
          artist_key: string
          artist_name: string
          country_code: string | null
          looked_up_at: string
          lookup_version: number
          mbid: string | null
        }
        Insert: {
          artist_key: string
          artist_name: string
          country_code?: string | null
          looked_up_at?: string
          lookup_version?: number
          mbid?: string | null
        }
        Update: {
          artist_key?: string
          artist_name?: string
          country_code?: string | null
          looked_up_at?: string
          lookup_version?: number
          mbid?: string | null
        }
        Relationships: []
      }
      concerts: {
        Row: {
          artist: string
          artist_image_url: string | null
          city: string
          country: string | null
          created_at: string
          date: string
          festival: string | null
          genre: string | null
          headliner: boolean
          id: string
          latitude: number | null
          longitude: number | null
          media_paths: string[]
          notes: string | null
          opener_setlists: Json | null
          openers: string[] | null
          rating: number
          setlist: string[] | null
          songs_seen: number | null
          status: Database["public"]["Enums"]["concert_status"]
          ticket_price: number | null
          ticket_currency: string | null
          tour: string | null
          user_id: string
          venue: string
        }
        Insert: {
          artist: string
          artist_image_url?: string | null
          city: string
          country?: string | null
          created_at?: string
          date: string
          festival?: string | null
          genre?: string | null
          headliner?: boolean
          id?: string
          latitude?: number | null
          longitude?: number | null
          media_paths?: string[]
          notes?: string | null
          opener_setlists?: Json | null
          openers?: string[] | null
          rating?: number
          setlist?: string[] | null
          songs_seen?: number | null
          status?: Database["public"]["Enums"]["concert_status"]
          ticket_price?: number | null
          ticket_currency?: string | null
          tour?: string | null
          user_id: string
          venue: string
        }
        Update: {
          artist?: string
          artist_image_url?: string | null
          city?: string
          country?: string | null
          created_at?: string
          date?: string
          festival?: string | null
          genre?: string | null
          headliner?: boolean
          id?: string
          latitude?: number | null
          longitude?: number | null
          media_paths?: string[]
          notes?: string | null
          opener_setlists?: Json | null
          openers?: string[] | null
          rating?: number
          setlist?: string[] | null
          songs_seen?: number | null
          status?: Database["public"]["Enums"]["concert_status"]
          ticket_price?: number | null
          ticket_currency?: string | null
          tour?: string | null
          user_id?: string
          venue?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: Database["public"]["Enums"]["friendship_status"]
          updated_at: string
        }
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: Database["public"]["Enums"]["friendship_status"]
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["friendship_status"]
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          username?: string | null
        }
        Relationships: []
      }
      spotify_artist_searches: {
        Row: {
          artist_ids: string[]
          fetched_at: string
          query_key: string
        }
        Insert: {
          artist_ids?: string[]
          fetched_at?: string
          query_key: string
        }
        Update: {
          artist_ids?: string[]
          fetched_at?: string
          query_key?: string
        }
        Relationships: []
      }
      spotify_artists: {
        Row: {
          complete: boolean
          fetched_at: string
          followers: number | null
          genre: string | null
          image_url: string | null
          name: string
          name_key: string
          spotify_id: string
        }
        Insert: {
          complete?: boolean
          fetched_at?: string
          followers?: number | null
          genre?: string | null
          image_url?: string | null
          name: string
          name_key: string
          spotify_id: string
        }
        Update: {
          complete?: boolean
          fetched_at?: string
          followers?: number | null
          genre?: string | null
          image_url?: string | null
          name?: string
          name_key?: string
          spotify_id?: string
        }
        Relationships: []
      }
      spotify_tokens: {
        Row: {
          access_token: string
          created_at: string
          display_name: string | null
          expires_at: string
          refresh_token: string
          scope: string | null
          spotify_user_id: string | null
          token_type: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          access_token: string
          created_at?: string
          display_name?: string | null
          expires_at: string
          refresh_token: string
          scope?: string | null
          spotify_user_id?: string | null
          token_type?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          display_name?: string | null
          expires_at?: string
          refresh_token?: string
          scope?: string | null
          spotify_user_id?: string | null
          token_type?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      spotify_track_matches: {
        Row: {
          artist_key: string
          candidates: Json
          fetched_at: string
          song_key: string
        }
        Insert: {
          artist_key: string
          candidates?: Json
          fetched_at?: string
          song_key: string
        }
        Update: {
          artist_key?: string
          candidates?: Json
          fetched_at?: string
          song_key?: string
        }
        Relationships: []
      }
      wrapped_shares: {
        Row: {
          created_at: string
          gradient: string
          id: string
          payload: Json
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          gradient?: string
          id: string
          payload: Json
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          gradient?: string
          id?: string
          payload?: Json
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      are_friends: { Args: { a: string; b: string }; Returns: boolean }
    }
    Enums: {
      concert_status: "attended" | "upcoming" | "wishlist"
      friendship_status: "pending" | "accepted"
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
      concert_status: ["attended", "upcoming", "wishlist"],
      friendship_status: ["pending", "accepted"],
    },
  },
} as const
