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
      agent_logs: {
        Row: {
          agent: string
          created_at: string
          id: number
          message: string
          status: string
        }
        ComputedFields: never
        Insert: {
          agent: string
          created_at?: string
          id?: never
          message: string
          status?: string
        }
        Update: {
          agent?: string
          created_at?: string
          id?: never
          message?: string
          status?: string
        }
        Relationships: []
      }
      community_blocks: {
        Row: {
          author_name: string
          client_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_name: string
          client_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_name?: string
          client_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      community_messages: {
        Row: {
          author_name: string
          body: string
          client_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_name: string
          body: string
          client_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_name?: string
          body?: string
          client_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      community_reports: {
        Row: {
          client_id: string
          created_at: string
          id: string
          message_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          message_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "community_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_submissions: {
        Row: {
          client_id: string
          contact: string | null
          created_at: string
          id: string
          message: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          contact?: string | null
          created_at?: string
          id?: string
          message: string
          topic: string
        }
        Update: {
          client_id?: string
          contact?: string | null
          created_at?: string
          id?: string
          message?: string
          topic?: string
        }
        Relationships: []
      }
      found_item_secrets: {
        Row: {
          distinctive_marks: string[]
          finder_client_id: string | null
          finder_contact: string
          finder_name: string
          found_item_id: string
          photo_ref: string | null
          private_details: string
          questions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          distinctive_marks?: string[]
          finder_client_id?: string | null
          finder_contact?: string
          finder_name?: string
          found_item_id: string
          photo_ref?: string | null
          private_details?: string
          questions?: NonNullable<Json>
        }
        Update: {
          distinctive_marks?: string[]
          finder_client_id?: string | null
          finder_contact?: string
          finder_name?: string
          found_item_id?: string
          photo_ref?: string | null
          private_details?: string
          questions?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "found_item_secrets_found_item_id_fkey"
            columns: ["found_item_id"]
            isOneToOne: true
            referencedRelation: "found_items"
            referencedColumns: ["id"]
          },
        ]
      }
      found_items: {
        Row: {
          brand: string | null
          category: string
          created_at: string
          found_at: string
          id: string
          location: string
          primary_color: string | null
          public_description: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category?: string
          created_at?: string
          found_at?: string
          id?: string
          location: string
          primary_color?: string | null
          public_description?: string
          status?: string
          title: string
        }
        Update: {
          brand?: string | null
          category?: string
          created_at?: string
          found_at?: string
          id?: string
          location?: string
          primary_color?: string | null
          public_description?: string
          status?: string
          title?: string
        }
        Relationships: []
      }
      lost_reports: {
        Row: {
          attributes: NonNullable<Json>
          client_id: string
          created_at: string
          description: string
          id: string
          location: string
          lost_at: string
          owner_contact: string
          owner_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          client_id: string
          created_at?: string
          description?: string
          id?: string
          location?: string
          lost_at?: string
          owner_contact?: string
          owner_name?: string
          status?: string
        }
        Update: {
          attributes?: NonNullable<Json>
          client_id?: string
          created_at?: string
          description?: string
          id?: string
          location?: string
          lost_at?: string
          owner_contact?: string
          owner_name?: string
          status?: string
        }
        Relationships: []
      }
      matches: {
        Row: {
          attempts: number
          breakdown: NonNullable<Json>
          confidence: number
          created_at: string
          found_item_id: string
          handover: Json | null
          id: string
          lost_report_id: string
          reasoning: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          breakdown?: NonNullable<Json>
          confidence?: number
          created_at?: string
          found_item_id: string
          handover?: Json | null
          id?: string
          lost_report_id: string
          reasoning?: string
          status?: string
        }
        Update: {
          attempts?: number
          breakdown?: NonNullable<Json>
          confidence?: number
          created_at?: string
          found_item_id?: string
          handover?: Json | null
          id?: string
          lost_report_id?: string
          reasoning?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_found_item_id_fkey"
            columns: ["found_item_id"]
            isOneToOne: false
            referencedRelation: "found_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_lost_report_id_fkey"
            columns: ["lost_report_id"]
            isOneToOne: false
            referencedRelation: "lost_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          channel: string
          client_id: string
          created_at: string
          id: string
          match_id: string | null
          recipient: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          channel?: string
          client_id: string
          created_at?: string
          id?: string
          match_id?: string | null
          recipient?: string
          title: string
        }
        Update: {
          body?: string
          channel?: string
          client_id?: string
          created_at?: string
          id?: string
          match_id?: string | null
          recipient?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      read_community_messages: {
        Args: { p_client: string }
        Returns: {
          author_name: string
          body: string
          created_at: string
          id: string
          mine: boolean
        }[]
      }
      read_public_agent_logs: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent: string
          created_at: string
          id: number
          message: string
          status: string
        }[]
      }
      read_public_found_items: {
        Args: Record<PropertyKey, never>
        Returns: {
          brand: string
          category: string
          created_at: string
          found_at: string
          id: string
          location: string
          primary_color: string
          public_description: string
          status: string
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
