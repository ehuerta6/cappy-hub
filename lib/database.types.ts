export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      academic_periods: {
        Row: {
          created_at: string;
          ends_on: string;
          id: number;
          name: string;
          starts_on: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          ends_on: string;
          id?: number;
          name: string;
          starts_on: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_on?: string;
          id?: number;
          name?: string;
          starts_on?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      application_config: {
        Row: {
          id: number;
          participation_points_per_hour: number;
          updated_at: string;
        };
        Insert: {
          id?: number;
          participation_points_per_hour: number;
          updated_at?: string;
        };
        Update: {
          id?: number;
          participation_points_per_hour?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_officer_id: number | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id: number;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_officer_id?: number | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id?: number;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_officer_id?: number | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string;
          entity_type?: string;
          id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_officer_id_fkey";
            columns: ["actor_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_actor_officer_id_fkey";
            columns: ["actor_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      automatic_warning_point_links: {
        Row: {
          point_transaction_id: number;
          released_at: string | null;
          warning_id: number;
        };
        Insert: {
          point_transaction_id: number;
          released_at?: string | null;
          warning_id: number;
        };
        Update: {
          point_transaction_id?: number;
          released_at?: string | null;
          warning_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "automatic_warning_point_links_point_transaction_id_fkey";
            columns: ["point_transaction_id"];
            isOneToOne: false;
            referencedRelation: "point_history";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "automatic_warning_point_links_point_transaction_id_fkey";
            columns: ["point_transaction_id"];
            isOneToOne: false;
            referencedRelation: "point_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "automatic_warning_point_links_warning_id_fkey";
            columns: ["warning_id"];
            isOneToOne: false;
            referencedRelation: "officer_warnings";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          color: string;
          created_at: string;
          id: number;
          is_active: boolean;
          name: string;
        };
        Insert: {
          color?: string;
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      cappy_phrases: {
        Row: {
          id: number;
          is_active: boolean;
          phrase_group: string;
          text: string;
        };
        Insert: {
          id?: never;
          is_active?: boolean;
          phrase_group: string;
          text: string;
        };
        Update: {
          id?: never;
          is_active?: boolean;
          phrase_group?: string;
          text?: string;
        };
        Relationships: [];
      };
      event_branches: {
        Row: {
          branch_id: number;
          event_id: number;
        };
        Insert: {
          branch_id: number;
          event_id: number;
        };
        Update: {
          branch_id?: number;
          event_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "event_branches_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_branches_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_calendar_sync_failures: {
        Row: {
          event_id: number;
          failed_at: string;
        };
        Insert: {
          event_id: number;
          failed_at?: string;
        };
        Update: {
          event_id?: number;
          failed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_calendar_sync_failures_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: true;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_locations: {
        Row: {
          created_at: string;
          id: number;
          is_active: boolean;
          name: string;
          normalized_name: string | null;
        };
        Insert: {
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name: string;
          normalized_name?: never;
        };
        Update: {
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name?: string;
          normalized_name?: never;
        };
        Relationships: [];
      };
      event_members: {
        Row: {
          checked_in_at: string;
          created_at: string;
          email: string;
          event_id: number;
          full_name: string;
          id: number;
          normalized_email: string | null;
        };
        Insert: {
          checked_in_at?: string;
          created_at?: string;
          email: string;
          event_id: number;
          full_name: string;
          id?: number;
          normalized_email?: never;
        };
        Update: {
          checked_in_at?: string;
          created_at?: string;
          email?: string;
          event_id?: number;
          full_name?: string;
          id?: number;
          normalized_email?: never;
        };
        Relationships: [
          {
            foreignKeyName: "event_members_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_notification_targets: {
        Row: {
          all_active: boolean;
          branch_id: number | null;
          event_id: number;
          id: number;
          position_id: number | null;
        };
        Insert: {
          all_active?: boolean;
          branch_id?: number | null;
          event_id: number;
          id?: never;
          position_id?: number | null;
        };
        Update: {
          all_active?: boolean;
          branch_id?: number | null;
          event_id?: number;
          id?: never;
          position_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_notification_targets_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_notification_targets_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_notification_targets_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "positions";
            referencedColumns: ["id"];
          },
        ];
      };
      event_officers: {
        Row: {
          attendance_absent_at: string | null;
          checked_in_at: string | null;
          event_id: number;
          officer_id: number;
          participation_type: string;
          removed_at: string | null;
        };
        Insert: {
          attendance_absent_at?: string | null;
          checked_in_at?: string | null;
          event_id: number;
          officer_id: number;
          participation_type?: string;
          removed_at?: string | null;
        };
        Update: {
          attendance_absent_at?: string | null;
          checked_in_at?: string | null;
          event_id?: number;
          officer_id?: number;
          participation_type?: string;
          removed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "event_officers_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_officers_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_officers_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      event_reminder_offsets: {
        Row: {
          event_id: number;
          minutes_before: number;
        };
        Insert: {
          event_id: number;
          minutes_before: number;
        };
        Update: {
          event_id?: number;
          minutes_before?: number;
        };
        Relationships: [
          {
            foreignKeyName: "event_reminder_offsets_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_series: {
        Row: {
          created_at: string;
          created_by: number;
          ends_on: string | null;
          id: number;
          parent_series_id: number | null;
          recurrence_rule: string;
          request_key: string;
          retired: boolean;
          revision: number;
          starts_on: string | null;
          time_zone: string;
        };
        Insert: {
          created_at?: string;
          created_by: number;
          ends_on?: string | null;
          id?: number;
          parent_series_id?: number | null;
          recurrence_rule: string;
          request_key: string;
          retired?: boolean;
          revision?: number;
          starts_on?: string | null;
          time_zone?: string;
        };
        Update: {
          created_at?: string;
          created_by?: number;
          ends_on?: string | null;
          id?: number;
          parent_series_id?: number | null;
          recurrence_rule?: string;
          request_key?: string;
          retired?: boolean;
          revision?: number;
          starts_on?: string | null;
          time_zone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_series_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_series_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_series_parent_series_id_fkey";
            columns: ["parent_series_id"];
            isOneToOne: false;
            referencedRelation: "event_series";
            referencedColumns: ["id"];
          },
        ];
      };
      event_time_slot_officers: {
        Row: {
          attendance_absent_at: string | null;
          checked_in_at: string | null;
          created_at: string;
          created_by: string | null;
          event_id: number;
          officer_id: number;
          slot_id: number;
        };
        Insert: {
          attendance_absent_at?: string | null;
          checked_in_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_id: number;
          officer_id: number;
          slot_id: number;
        };
        Update: {
          attendance_absent_at?: string | null;
          checked_in_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_id?: number;
          officer_id?: number;
          slot_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "event_time_slot_officers_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_time_slot_officers_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_time_slot_officers_signup_fkey";
            columns: ["event_id", "officer_id"];
            isOneToOne: false;
            referencedRelation: "event_officers";
            referencedColumns: ["event_id", "officer_id"];
          },
          {
            foreignKeyName: "event_time_slot_officers_slot_fkey";
            columns: ["slot_id", "event_id"];
            isOneToOne: false;
            referencedRelation: "event_time_slots";
            referencedColumns: ["id", "event_id"];
          },
        ];
      };
      event_time_slots: {
        Row: {
          capacity: number | null;
          created_at: string;
          created_by: string | null;
          ends_at: string;
          event_id: number;
          id: number;
          starts_at: string;
        };
        Insert: {
          capacity?: number | null;
          created_at?: string;
          created_by?: string | null;
          ends_at: string;
          event_id: number;
          id?: number;
          starts_at: string;
        };
        Update: {
          capacity?: number | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string;
          event_id?: number;
          id?: number;
          starts_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_time_slots_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_types: {
        Row: {
          available_for_new_events: boolean;
          color: string;
          created_at: string;
          id: number;
          name: string;
        };
        Insert: {
          available_for_new_events?: boolean;
          color?: string;
          created_at?: string;
          id?: number;
          name: string;
        };
        Update: {
          available_for_new_events?: boolean;
          color?: string;
          created_at?: string;
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          checkin_token: string | null;
          created_at: string;
          delete_points_suspended: boolean;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_by_officer_id: number | null;
          description: string;
          ends_at: string;
          event_date: string;
          event_type_id: number;
          id: number;
          location: string | null;
          location_id: number | null;
          max_volunteers: number | null;
          meeting_notes_url: string | null;
          name: string;
          participation_points_per_hour_at_end: number | null;
          participation_rate_version: string;
          recurrence_key: string | null;
          recurrence_series_id: number | null;
          signup_sheet_url: string | null;
          slides_url: string | null;
          starts_at: string;
          status: string;
        };
        Insert: {
          checkin_token?: string | null;
          created_at?: string;
          delete_points_suspended?: boolean;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_by_officer_id?: number | null;
          description?: string;
          ends_at: string;
          event_date: string;
          event_type_id: number;
          id?: number;
          location?: string | null;
          location_id?: number | null;
          max_volunteers?: number | null;
          meeting_notes_url?: string | null;
          name: string;
          participation_points_per_hour_at_end?: number | null;
          participation_rate_version?: string;
          recurrence_key?: string | null;
          recurrence_series_id?: number | null;
          signup_sheet_url?: string | null;
          slides_url?: string | null;
          starts_at: string;
          status?: string;
        };
        Update: {
          checkin_token?: string | null;
          created_at?: string;
          delete_points_suspended?: boolean;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_by_officer_id?: number | null;
          description?: string;
          ends_at?: string;
          event_date?: string;
          event_type_id?: number;
          id?: number;
          location?: string | null;
          location_id?: number | null;
          max_volunteers?: number | null;
          meeting_notes_url?: string | null;
          name?: string;
          participation_points_per_hour_at_end?: number | null;
          participation_rate_version?: string;
          recurrence_key?: string | null;
          recurrence_series_id?: number | null;
          signup_sheet_url?: string | null;
          slides_url?: string | null;
          starts_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_deleted_by_officer_id_fkey";
            columns: ["deleted_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_deleted_by_officer_id_fkey";
            columns: ["deleted_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_event_type_id_fkey";
            columns: ["event_type_id"];
            isOneToOne: false;
            referencedRelation: "event_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_location_id_fkey";
            columns: ["location_id"];
            isOneToOne: false;
            referencedRelation: "event_locations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "events_recurrence_series_id_fkey";
            columns: ["recurrence_series_id"];
            isOneToOne: false;
            referencedRelation: "event_series";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          dedupe_key: string;
          entity_id: number | null;
          entity_type: string;
          href: string;
          id: number;
          kind: string;
          message: string;
          priority: string;
          read_at: string | null;
          recipient_officer_id: number;
          reviewed_at: string | null;
          title: string;
        };
        Insert: {
          created_at?: string;
          dedupe_key: string;
          entity_id?: number | null;
          entity_type: string;
          href: string;
          id?: never;
          kind: string;
          message?: string;
          priority?: string;
          read_at?: string | null;
          recipient_officer_id: number;
          reviewed_at?: string | null;
          title: string;
        };
        Update: {
          created_at?: string;
          dedupe_key?: string;
          entity_id?: number | null;
          entity_type?: string;
          href?: string;
          id?: never;
          kind?: string;
          message?: string;
          priority?: string;
          read_at?: string | null;
          recipient_officer_id?: number;
          reviewed_at?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_officer_id_fkey";
            columns: ["recipient_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_recipient_officer_id_fkey";
            columns: ["recipient_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      officer_branches: {
        Row: {
          branch_id: number;
          officer_id: number;
        };
        Insert: {
          branch_id: number;
          officer_id: number;
        };
        Update: {
          branch_id?: number;
          officer_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "officer_branches_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_branches_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_branches_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      officer_warnings: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          deleted_by: number | null;
          id: number;
          officer_id: number;
          origin: string;
          reason: string;
          status: string;
          voided_at: string | null;
          voided_by: number | null;
        };
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: number | null;
          id?: number;
          officer_id: number;
          origin?: string;
          reason: string;
          status?: string;
          voided_at?: string | null;
          voided_by?: number | null;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: number | null;
          id?: number;
          officer_id?: number;
          origin?: string;
          reason?: string;
          status?: string;
          voided_at?: string | null;
          voided_by?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "officer_warnings_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_warnings_deleted_by_fkey";
            columns: ["deleted_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_warnings_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_warnings_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_warnings_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "officer_warnings_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      officers: {
        Row: {
          application_role: string;
          auth_user_id: string | null;
          avatar_bg: string | null;
          avatar_key: string | null;
          classification: string | null;
          created_at: string;
          id: number;
          name: string;
          personal_email: string | null;
          position_id: number;
          status: string;
          utep_email: string | null;
        };
        Insert: {
          application_role?: string;
          auth_user_id?: string | null;
          avatar_bg?: string | null;
          avatar_key?: string | null;
          classification?: string | null;
          created_at?: string;
          id?: number;
          name: string;
          personal_email?: string | null;
          position_id: number;
          status?: string;
          utep_email?: string | null;
        };
        Update: {
          application_role?: string;
          auth_user_id?: string | null;
          avatar_bg?: string | null;
          avatar_key?: string | null;
          classification?: string | null;
          created_at?: string;
          id?: number;
          name?: string;
          personal_email?: string | null;
          position_id?: number;
          status?: string;
          utep_email?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "officers_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "positions";
            referencedColumns: ["id"];
          },
        ];
      };
      point_transactions: {
        Row: {
          award_type: string;
          created_at: string;
          created_by: string | null;
          created_by_officer_id: number | null;
          event_delete_suspended: boolean;
          event_id: number | null;
          event_time_slot_id: number | null;
          id: number;
          officer_id: number;
          participation_attendance_withdrawn: boolean;
          participation_schedule_suspended: boolean;
          participation_superseded_at: string | null;
          points: number;
          reason: string;
          removed_at: string | null;
          removed_by: string | null;
          removed_by_officer_id: number | null;
          slot_selection_removed: boolean;
          task_id: number | null;
          task_reconciliation_suspended: boolean;
          updated_at: string | null;
          updated_by: string | null;
          updated_by_officer_id: number | null;
        };
        Insert: {
          award_type: string;
          created_at?: string;
          created_by?: string | null;
          created_by_officer_id?: number | null;
          event_delete_suspended?: boolean;
          event_id?: number | null;
          event_time_slot_id?: number | null;
          id?: number;
          officer_id: number;
          participation_attendance_withdrawn?: boolean;
          participation_schedule_suspended?: boolean;
          participation_superseded_at?: string | null;
          points: number;
          reason: string;
          removed_at?: string | null;
          removed_by?: string | null;
          removed_by_officer_id?: number | null;
          slot_selection_removed?: boolean;
          task_id?: number | null;
          task_reconciliation_suspended?: boolean;
          updated_at?: string | null;
          updated_by?: string | null;
          updated_by_officer_id?: number | null;
        };
        Update: {
          award_type?: string;
          created_at?: string;
          created_by?: string | null;
          created_by_officer_id?: number | null;
          event_delete_suspended?: boolean;
          event_id?: number | null;
          event_time_slot_id?: number | null;
          id?: number;
          officer_id?: number;
          participation_attendance_withdrawn?: boolean;
          participation_schedule_suspended?: boolean;
          participation_superseded_at?: string | null;
          points?: number;
          reason?: string;
          removed_at?: string | null;
          removed_by?: string | null;
          removed_by_officer_id?: number | null;
          slot_selection_removed?: boolean;
          task_id?: number | null;
          task_reconciliation_suspended?: boolean;
          updated_at?: string | null;
          updated_by?: string | null;
          updated_by_officer_id?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "point_transactions_created_by_officer_id_fkey";
            columns: ["created_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_created_by_officer_id_fkey";
            columns: ["created_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_event_slot_fkey";
            columns: ["event_time_slot_id", "event_id"];
            isOneToOne: false;
            referencedRelation: "event_time_slots";
            referencedColumns: ["id", "event_id"];
          },
          {
            foreignKeyName: "point_transactions_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_removed_by_officer_id_fkey";
            columns: ["removed_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_removed_by_officer_id_fkey";
            columns: ["removed_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_updated_by_officer_id_fkey";
            columns: ["updated_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_updated_by_officer_id_fkey";
            columns: ["updated_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
      positions: {
        Row: {
          code: string | null;
          created_at: string;
          id: number;
          is_active: boolean;
          name: string;
        };
        Insert: {
          code?: string | null;
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name: string;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          id?: number;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [];
      };
      presentation_slots: {
        Row: {
          created_at: string;
          difficulty: string | null;
          event_id: number;
          id: number;
          officer_id: number | null;
          position: number;
          prep_notes: string | null;
          presentation_title: string | null;
          resource_url: string | null;
        };
        Insert: {
          created_at?: string;
          difficulty?: string | null;
          event_id: number;
          id?: number;
          officer_id?: number | null;
          position: number;
          prep_notes?: string | null;
          presentation_title?: string | null;
          resource_url?: string | null;
        };
        Update: {
          created_at?: string;
          difficulty?: string | null;
          event_id?: number;
          id?: number;
          officer_id?: number | null;
          position?: number;
          prep_notes?: string | null;
          presentation_title?: string | null;
          resource_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "presentation_slots_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "presentation_slots_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "presentation_slots_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "presentation_slots_presenter_signup_fkey";
            columns: ["event_id", "officer_id"];
            isOneToOne: false;
            referencedRelation: "event_officers";
            referencedColumns: ["event_id", "officer_id"];
          },
        ];
      };
      resource_links: {
        Row: {
          event_id: number | null;
          id: number;
          kind: string;
          label: string;
          legacy_key: string | null;
          sort_order: number;
          task_id: number | null;
          url: string;
        };
        Insert: {
          event_id?: number | null;
          id?: number;
          kind: string;
          label: string;
          legacy_key?: string | null;
          sort_order?: number;
          task_id?: number | null;
          url: string;
        };
        Update: {
          event_id?: number | null;
          id?: number;
          kind?: string;
          label?: string;
          legacy_key?: string | null;
          sort_order?: number;
          task_id?: number | null;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resource_links_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "resource_links_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_events: {
        Row: {
          created_at: string;
          event_id: number;
          task_id: number;
        };
        Insert: {
          created_at?: string;
          event_id: number;
          task_id: number;
        };
        Update: {
          created_at?: string;
          event_id?: number;
          task_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "task_events_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_events_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_notification_targets: {
        Row: {
          all_active: boolean;
          branch_id: number | null;
          id: number;
          position_id: number | null;
          task_id: number;
        };
        Insert: {
          all_active?: boolean;
          branch_id?: number | null;
          id?: never;
          position_id?: number | null;
          task_id: number;
        };
        Update: {
          all_active?: boolean;
          branch_id?: number | null;
          id?: never;
          position_id?: number | null;
          task_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "task_notification_targets_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_notification_targets_position_id_fkey";
            columns: ["position_id"];
            isOneToOne: false;
            referencedRelation: "positions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_notification_targets_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_officer_assignments: {
        Row: {
          approved_at: string | null;
          approved_by: number | null;
          assigned_at: string;
          assigned_by: number;
          completed_at: string | null;
          completion_approval_pending: boolean;
          officer_id: number;
          removed_at: string | null;
          removed_by: number | null;
          started_at: string | null;
          task_id: number;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: number | null;
          assigned_at?: string;
          assigned_by: number;
          completed_at?: string | null;
          completion_approval_pending?: boolean;
          officer_id: number;
          removed_at?: string | null;
          removed_by?: number | null;
          started_at?: string | null;
          task_id: number;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: number | null;
          assigned_at?: string;
          assigned_by?: number;
          completed_at?: string | null;
          completion_approval_pending?: boolean;
          officer_id?: number;
          removed_at?: string | null;
          removed_by?: number | null;
          started_at?: string | null;
          task_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "task_officer_assignments_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_removed_by_fkey";
            columns: ["removed_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_removed_by_fkey";
            columns: ["removed_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_officer_assignments_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_reminder_offsets: {
        Row: {
          minutes_before: number;
          task_id: number;
        };
        Insert: {
          minutes_before: number;
          task_id: number;
        };
        Update: {
          minutes_before?: number;
          task_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "task_reminder_offsets_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_series: {
        Row: {
          created_at: string;
          created_by: number;
          ends_on: string | null;
          id: number;
          parent_series_id: number | null;
          recurrence_rule: string;
          request_key: string;
          retired: boolean;
          revision: number;
          starts_on: string | null;
        };
        Insert: {
          created_at?: string;
          created_by: number;
          ends_on?: string | null;
          id?: number;
          parent_series_id?: number | null;
          recurrence_rule: string;
          request_key: string;
          retired?: boolean;
          revision?: number;
          starts_on?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: number;
          ends_on?: string | null;
          id?: number;
          parent_series_id?: number | null;
          recurrence_rule?: string;
          request_key?: string;
          retired?: boolean;
          revision?: number;
          starts_on?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "task_series_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_series_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_series_parent_series_id_fkey";
            columns: ["parent_series_id"];
            isOneToOne: false;
            referencedRelation: "task_series";
            referencedColumns: ["id"];
          },
        ];
      };
      task_types: {
        Row: {
          available_for_new_tasks: boolean;
          color: string;
          id: number;
          name: string;
        };
        Insert: {
          available_for_new_tasks?: boolean;
          color?: string;
          id?: number;
          name: string;
        };
        Update: {
          available_for_new_tasks?: boolean;
          color?: string;
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          approval_required: boolean;
          branch_id: number;
          created_at: string;
          created_by: number;
          description: string;
          due_date: string;
          due_time: string | null;
          id: number;
          no_longer_needed_at: string | null;
          no_longer_needed_by: number | null;
          points: number;
          recurrence_key: string | null;
          recurrence_series_id: number | null;
          removed_at: string | null;
          removed_by: number | null;
          task_type: string;
          title: string;
        };
        Insert: {
          approval_required?: boolean;
          branch_id: number;
          created_at?: string;
          created_by: number;
          description: string;
          due_date: string;
          due_time?: string | null;
          id?: number;
          no_longer_needed_at?: string | null;
          no_longer_needed_by?: number | null;
          points: number;
          recurrence_key?: string | null;
          recurrence_series_id?: number | null;
          removed_at?: string | null;
          removed_by?: number | null;
          task_type: string;
          title: string;
        };
        Update: {
          approval_required?: boolean;
          branch_id?: number;
          created_at?: string;
          created_by?: number;
          description?: string;
          due_date?: string;
          due_time?: string | null;
          id?: number;
          no_longer_needed_at?: string | null;
          no_longer_needed_by?: number | null;
          points?: number;
          recurrence_key?: string | null;
          recurrence_series_id?: number | null;
          removed_at?: string | null;
          removed_by?: number | null;
          task_type?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_no_longer_needed_by_fkey";
            columns: ["no_longer_needed_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_no_longer_needed_by_fkey";
            columns: ["no_longer_needed_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_recurrence_series_id_fkey";
            columns: ["recurrence_series_id"];
            isOneToOne: false;
            referencedRelation: "task_series";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_removed_by_fkey";
            columns: ["removed_by"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_removed_by_fkey";
            columns: ["removed_by"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_task_type_fkey";
            columns: ["task_type"];
            isOneToOne: false;
            referencedRelation: "task_types";
            referencedColumns: ["name"];
          },
        ];
      };
      warning_approvals: {
        Row: {
          approver_id: string;
          approver_officer_id: number | null;
          approver_role: string;
          decided_at: string | null;
          decision: string;
          warning_id: number;
        };
        Insert: {
          approver_id: string;
          approver_officer_id?: number | null;
          approver_role: string;
          decided_at?: string | null;
          decision?: string;
          warning_id: number;
        };
        Update: {
          approver_id?: string;
          approver_officer_id?: number | null;
          approver_role?: string;
          decided_at?: string | null;
          decision?: string;
          warning_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "warning_approvals_approver_officer_id_fkey";
            columns: ["approver_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "warning_approvals_approver_officer_id_fkey";
            columns: ["approver_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "warning_approvals_warning_id_fkey";
            columns: ["warning_id"];
            isOneToOne: false;
            referencedRelation: "officer_warnings";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      dashboard_summary: {
        Row: {
          active_officer_count: number | null;
          half_year_points: number | null;
          upcoming_event_count: number | null;
        };
        Relationships: [];
      };
      officer_point_totals: {
        Row: {
          id: number | null;
          name: string | null;
          total_points: number | null;
        };
        Relationships: [];
      };
      point_history: {
        Row: {
          activity_date: string | null;
          award_type: string | null;
          created_at: string | null;
          created_by: string | null;
          created_by_name: string | null;
          created_by_officer_id: number | null;
          event_date: string | null;
          event_id: number | null;
          event_name: string | null;
          id: number | null;
          officer_id: number | null;
          officer_name: string | null;
          participation_attendance_withdrawn: boolean | null;
          participation_schedule_suspended: boolean | null;
          participation_superseded_at: string | null;
          points: number | null;
          premature_confirmation_available: boolean | null;
          reason: string | null;
          removed_at: string | null;
          removed_by: string | null;
          removed_by_name: string | null;
          removed_by_officer_id: number | null;
          search_text: string | null;
          task_id: number | null;
          task_title: string | null;
          updated_at: string | null;
          updated_by: string | null;
          updated_by_name: string | null;
          updated_by_officer_id: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "point_transactions_created_by_officer_id_fkey";
            columns: ["created_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_created_by_officer_id_fkey";
            columns: ["created_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_officer_id_fkey";
            columns: ["officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_removed_by_officer_id_fkey";
            columns: ["removed_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_removed_by_officer_id_fkey";
            columns: ["removed_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_updated_by_officer_id_fkey";
            columns: ["updated_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officer_point_totals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_updated_by_officer_id_fkey";
            columns: ["updated_by_officer_id"];
            isOneToOne: false;
            referencedRelation: "officers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      academic_period_context: {
        Args: Record<PropertyKey, never>;
        Returns: {
          current_date_denver: string;
          current_period_id: number;
        }[];
      };
      academic_period_point_summary: {
        Args: { p_period_id: number };
        Returns: {
          net_points: number;
          ranking: Json;
        }[];
      };
      add_manual_transaction: {
        Args: {
          p_award_type: string;
          p_event_id?: number;
          p_officer_id: number;
          p_points: number;
          p_reason: string;
        };
        Returns: undefined;
      };
      add_negative_point: {
        Args: {
          p_event_id?: number;
          p_officer_id: number;
          p_reason?: string;
          p_task_id?: number;
        };
        Returns: number;
      };
      add_presenter_slot: { Args: { p_event_id: number }; Returns: number };
      apply_google_calendar_sync_results: {
        Args: {
          p_event_ids: number[];
          p_expected_states: Json;
          p_failed_event_ids: number[];
        };
        Returns: number[];
      };
      approve_task_assignment_completion: {
        Args: {
          p_officer_id: number;
          p_period_context: string;
          p_task_id: number;
        };
        Returns: undefined;
      };
      assert_academic_period_context_writable: {
        Args: { p_period_context: string };
        Returns: undefined;
      };
      assert_academic_period_writable: {
        Args: { p_period_id: number };
        Returns: undefined;
      };
      bulk_add_event_officers:
        | {
            Args: { p_event_id: number; p_officer_ids: number[] };
            Returns: Json;
          }
        | {
            Args: {
              p_event_id: number;
              p_officer_ids: number[];
              p_participation_type: string;
            };
            Returns: Json;
          };
      bulk_add_event_officers_to_slots: {
        Args: {
          p_event_id: number;
          p_officer_ids: number[];
          p_slot_ids: number[];
        };
        Returns: Json;
      };
      bulk_assign_task_officers: {
        Args: { p_officer_ids: number[]; p_task_id: number };
        Returns: Json;
      };
      cancel_event: { Args: { p_event_id: number }; Returns: undefined };
      change_cappy_phrase: {
        Args: {
          p_expected_revision: number;
          p_group: string;
          p_id: number;
          p_operation: string;
          p_text: string;
        };
        Returns: undefined;
      };
      change_event_signup:
        | {
            Args: {
              p_event_id: number;
              p_officer_id: number;
              p_remove?: boolean;
            };
            Returns: undefined;
          }
        | {
            Args: {
              p_event_id: number;
              p_officer_id: number;
              p_participation_type: string;
              p_remove: boolean;
            };
            Returns: boolean;
          };
      change_event_time_slot_signup: {
        Args: {
          p_event_id: number;
          p_mode: string;
          p_officer_id: number;
          p_slot_ids: number[];
        };
        Returns: Json;
      };
      change_presenter_slot: {
        Args: { p_officer_id: number; p_release?: boolean; p_slot_id: number };
        Returns: undefined;
      };
      claim_current_officer_identity: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      confirm_event_attendance: {
        Args: { p_event_id: number; p_slot_ids?: number[] };
        Returns: undefined;
      };
      confirm_premature_participation: {
        Args: { p_reason: string; p_transaction_id: number };
        Returns: boolean;
      };
      correct_historical_event_time_slots: {
        Args: {
          p_event_id: number;
          p_officer_id: number;
          p_slot_ids: number[];
        };
        Returns: Json;
      };
      create_branch: { Args: { p_name: string }; Returns: number };
      create_colored_catalog_value: {
        Args: { p_catalog: string; p_color: string; p_name: string };
        Returns: number;
      };
      create_event_location: { Args: { p_name: string }; Returns: number };
      create_event_type: { Args: { p_name: string }; Returns: number };
      create_position: { Args: { p_name: string }; Returns: number };
      create_recurring_event:
        | {
            Args: {
              p_branch_ids: number[];
              p_description: string;
              p_ends_at: string[];
              p_event_dates: string[];
              p_event_type_id: number;
              p_location: string;
              p_meeting_notes_url: string;
              p_name: string;
              p_recurrence_rule: string;
              p_request_key: string;
              p_slides_url: string;
              p_starts_at: string[];
            };
            Returns: number;
          }
        | {
            Args: {
              p_branch_ids: number[];
              p_description: string;
              p_ends_at: string[];
              p_event_dates: string[];
              p_event_type_id: number;
              p_location: string;
              p_meeting_notes_url: string;
              p_name: string;
              p_recurrence_rule: string;
              p_request_key: string;
              p_signup_sheet_url: string;
              p_slides_url: string;
              p_starts_at: string[];
            };
            Returns: number;
          };
      create_recurring_event_with_capacity: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string[];
          p_event_dates: string[];
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_recurrence_rule: string;
          p_request_key: string;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string[];
        };
        Returns: number;
      };
      create_recurring_event_with_capacity_and_time_slots: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string[];
          p_event_dates: string[];
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_recurrence_rule: string;
          p_request_key: string;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string[];
          p_time_slots: Json;
        };
        Returns: number;
      };
      create_recurring_event_with_resources: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string[];
          p_event_dates: string[];
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string[];
          p_time_slots: Json;
        };
        Returns: number;
      };
      create_recurring_event_with_resources_and_officers: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string[];
          p_event_dates: string[];
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_officer_signups: Json;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_roster_scope: string;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string[];
          p_time_slots: Json;
        };
        Returns: number;
      };
      create_recurring_event_with_resources_atomic: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string[];
          p_event_dates: string[];
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_officer_signups?: Json;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_roster_scope?: string;
          p_save_settings: Json;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string[];
          p_time_slots: Json;
        };
        Returns: {
          calendar_event_ids: number[];
          event_id: number;
        }[];
      };
      create_recurring_task: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_dates: string[];
          p_points: number;
          p_recurrence_rule: string;
          p_request_key: string;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      create_recurring_task_with_events: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_dates: string[];
          p_event_ids: number[];
          p_points: number;
          p_recurrence_rule: string;
          p_request_key: string;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      create_recurring_task_with_resources: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_dates: string[];
          p_event_ids: number[];
          p_points: number;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      create_recurring_task_with_resources_and_officers: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_dates: string[];
          p_event_ids: number[];
          p_officer_ids: number[];
          p_points: number;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_roster_scope: string;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      create_recurring_task_with_resources_atomic: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_dates: string[];
          p_event_ids: number[];
          p_officer_ids?: number[];
          p_points: number;
          p_recurrence_rule: string;
          p_request_key: string;
          p_resource_links: Json;
          p_roster_scope?: string;
          p_save_settings: Json;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      create_task_type: { Args: { p_name: string }; Returns: number };
      create_warning: {
        Args: { p_officer_id: number; p_reason: string };
        Returns: number;
      };
      current_linked_active_officer_id: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      decide_warning: {
        Args: { p_decision: string; p_warning_id: number };
        Returns: undefined;
      };
      delete_branch: { Args: { p_id: number }; Returns: undefined };
      delete_event: { Args: { p_event_id: number }; Returns: boolean };
      delete_event_location: { Args: { p_id: number }; Returns: undefined };
      delete_event_member: {
        Args: { p_event_id: number; p_member_id: number };
        Returns: undefined;
      };
      delete_event_type: { Args: { p_id: number }; Returns: undefined };
      delete_position: { Args: { p_id: number }; Returns: undefined };
      delete_task_type: { Args: { p_id: number }; Returns: undefined };
      delete_warning: { Args: { p_warning_id: number }; Returns: undefined };
      event_signup_counts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          confirmed_count: number;
          event_id: number;
        }[];
      };
      get_active_cappy_phrases: {
        Args: Record<PropertyKey, never>;
        Returns: {
          phrase_group: string;
          phrases: string[];
        }[];
      };
      get_cappy_phrase_catalog: {
        Args: { p_active: boolean };
        Returns: {
          phrase_group: string;
          phrases: Json;
          revision: number;
        }[];
      };
      get_event_checkin: {
        Args: { p_token: string };
        Returns: {
          attendance_enabled: boolean;
          cancelled: boolean;
          deleted: boolean;
          ends_at: string;
          event_date: string;
          event_id: number;
          has_time_slots: boolean;
          name: string;
          period_writable: boolean;
          starts_at: string;
        }[];
      };
      get_event_member_count: { Args: { p_event_id: number }; Returns: number };
      get_event_members: {
        Args: { p_event_id: number };
        Returns: {
          checked_in_at: string;
          email: string;
          full_name: string;
          id: number;
        }[];
      };
      get_google_calendar_sync_event: {
        Args: { p_event_id: number };
        Returns: {
          deleted_at: string;
          description: string;
          ends_at: string;
          id: number;
          location: string;
          name: string;
          starts_at: string;
          status: string;
        }[];
      };
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      mark_notification_opened: {
        Args: { p_notification_id: number };
        Returns: undefined;
      };
      mark_notification_read: {
        Args: { p_notification_id: number };
        Returns: undefined;
      };
      mark_notifications_reviewed: {
        Args: { p_entity_id: number; p_entity_type: string };
        Returns: undefined;
      };
      mutate_recurring_event: {
        Args: {
          p_dates?: string[];
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_event_lifecycle: {
        Args: {
          p_operation: string;
          p_request_key: string;
          p_revision: number;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number[];
      };
      mutate_recurring_event_with_capacity: {
        Args: {
          p_capacity_changed?: boolean;
          p_dates?: string[];
          p_max_volunteers?: number;
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_event_with_capacity_and_time_slots: {
        Args: {
          p_capacity_changed?: boolean;
          p_dates?: string[];
          p_max_volunteers?: number;
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_event_with_resources: {
        Args: {
          p_capacity_changed?: boolean;
          p_dates?: string[];
          p_max_volunteers?: number;
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_resource_links?: Json;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_event_with_resources_atomic: {
        Args: {
          p_capacity_changed?: boolean;
          p_dates?: string[];
          p_max_volunteers?: number;
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_resource_links?: Json;
          p_revision: number;
          p_rule?: string;
          p_save_settings: Json;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: {
          calendar_event_ids: number[];
          event_id: number;
        }[];
      };
      mutate_recurring_task: {
        Args: {
          p_dates?: string[];
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_task_lifecycle: {
        Args: {
          p_operation: string;
          p_request_key: string;
          p_revision: number;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number[];
      };
      mutate_recurring_task_with_events: {
        Args: {
          p_dates?: string[];
          p_event_ids?: number[];
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_task_with_resources: {
        Args: {
          p_dates?: string[];
          p_event_ids?: number[];
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_resource_links?: Json;
          p_revision: number;
          p_rule?: string;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      mutate_recurring_task_with_resources_atomic: {
        Args: {
          p_dates?: string[];
          p_event_ids?: number[];
          p_operation: string;
          p_patch?: Json;
          p_request_key: string;
          p_resource_links?: Json;
          p_revision: number;
          p_rule?: string;
          p_save_settings: Json;
          p_scope: string;
          p_selected_id: number;
          p_series_id: number;
        };
        Returns: number;
      };
      qr_change_event_signup: {
        Args: {
          p_participation_type: string;
          p_remove: boolean;
          p_token: string;
        };
        Returns: boolean;
      };
      qr_set_event_time_slots: {
        Args: { p_slot_ids: number[]; p_token: string };
        Returns: undefined;
      };
      record_google_calendar_sync_results: {
        Args: {
          p_event_ids: number[];
          p_expected_states: Json;
          p_failed_event_ids: number[];
        };
        Returns: undefined;
      };
      reject_task_assignment_completion: {
        Args: {
          p_officer_id: number;
          p_period_context: string;
          p_task_id: number;
        };
        Returns: undefined;
      };
      remove_event: { Args: { p_event_id: number }; Returns: boolean };
      remove_participation_award: {
        Args: { p_transaction_id: number };
        Returns: boolean;
      };
      remove_point_transaction: {
        Args: { p_transaction_id: number };
        Returns: boolean;
      };
      remove_presenter_slot: {
        Args: { p_slot_id: number };
        Returns: undefined;
      };
      remove_task: { Args: { p_task_id: number }; Returns: undefined };
      remove_task_assignment: {
        Args: { p_officer_id: number; p_task_id: number };
        Returns: undefined;
      };
      rename_branch: {
        Args: { p_id: number; p_name: string };
        Returns: undefined;
      };
      rename_event_location: {
        Args: { p_id: number; p_name: string };
        Returns: undefined;
      };
      rename_event_type: {
        Args: { p_id: number; p_name: string };
        Returns: undefined;
      };
      rename_position: {
        Args: { p_id: number; p_name: string };
        Returns: undefined;
      };
      rename_task_type: {
        Args: { p_id: number; p_name: string };
        Returns: undefined;
      };
      reorder_presenter_slots: {
        Args: { p_event_id: number; p_slot_ids: number[] };
        Returns: undefined;
      };
      restore_branch: { Args: { p_id: number }; Returns: undefined };
      restore_deleted_event: {
        Args: { p_event_id: number };
        Returns: undefined;
      };
      restore_event: { Args: { p_event_id: number }; Returns: undefined };
      restore_event_archive: {
        Args: { p_event_id: number };
        Returns: undefined;
      };
      restore_event_location: { Args: { p_id: number }; Returns: undefined };
      restore_event_type: { Args: { p_id: number }; Returns: undefined };
      restore_position: { Args: { p_id: number }; Returns: undefined };
      restore_task: { Args: { p_task_id: number }; Returns: undefined };
      restore_task_type: { Args: { p_id: number }; Returns: undefined };
      restore_warning: { Args: { p_warning_id: number }; Returns: undefined };
      save_academic_period: {
        Args: {
          p_ends_on: string;
          p_name: string;
          p_period_id?: number;
          p_starts_on: string;
        };
        Returns: number;
      };
      save_cappy_phrase_batch: {
        Args: {
          p_expected_revision: number;
          p_group: string;
          p_mode: string;
          p_phrases: string[];
        };
        Returns: {
          added: number;
          removed: number;
        }[];
      };
      save_event_member: {
        Args: {
          p_email: string;
          p_event_id: number;
          p_full_name: string;
          p_member_id?: number;
        };
        Returns: number;
      };
      save_event_with_capacity: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers?: number;
          p_meeting_notes_url?: string;
          p_name: string;
          p_signup_sheet_url: string;
          p_slides_url?: string;
          p_starts_at: string;
        };
        Returns: number;
      };
      save_event_with_capacity_and_time_slots: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers?: number;
          p_meeting_notes_url?: string;
          p_name: string;
          p_signup_sheet_url: string;
          p_slides_url?: string;
          p_starts_at: string;
          p_time_slots?: Json;
        };
        Returns: number;
      };
      save_event_with_links: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_meeting_notes_url?: string;
          p_name: string;
          p_slides_url?: string;
          p_starts_at: string;
        };
        Returns: number;
      };
      save_event_with_resources: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers?: number;
          p_meeting_notes_url?: string;
          p_name: string;
          p_resource_links?: Json;
          p_signup_sheet_url?: string;
          p_slides_url?: string;
          p_starts_at: string;
          p_time_slots?: Json;
        };
        Returns: number;
      };
      save_event_with_resources_and_officers: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers: number;
          p_meeting_notes_url: string;
          p_name: string;
          p_officer_signups: Json;
          p_resource_links: Json;
          p_roster_scope: string;
          p_signup_sheet_url: string;
          p_slides_url: string;
          p_starts_at: string;
          p_time_slots: Json;
        };
        Returns: number;
      };
      save_event_with_resources_atomic: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_max_volunteers?: number;
          p_meeting_notes_url?: string;
          p_name: string;
          p_officer_signups?: Json;
          p_request_key: string;
          p_resource_links?: Json;
          p_roster_scope?: string;
          p_save_settings: Json;
          p_signup_sheet_url?: string;
          p_slides_url?: string;
          p_starts_at: string;
          p_time_slots?: Json;
        };
        Returns: number;
      };
      save_event_with_signup_sheet: {
        Args: {
          p_branch_ids: number[];
          p_description: string;
          p_ends_at: string;
          p_event_date: string;
          p_event_id?: number;
          p_event_type_id: number;
          p_location: string;
          p_meeting_notes_url?: string;
          p_name: string;
          p_signup_sheet_url: string;
          p_slides_url?: string;
          p_starts_at: string;
        };
        Returns: number;
      };
      save_officer: {
        Args: {
          p_branch_ids: number[];
          p_classification?: string;
          p_name: string;
          p_officer_id?: number;
          p_personal_email?: string;
          p_position_id: number;
          p_status: string;
          p_utep_email?: string;
        };
        Returns: number;
      };
      save_officer_avatar: {
        Args: {
          p_avatar_bg?: string;
          p_avatar_key?: string;
          p_officer_id: number;
        };
        Returns: undefined;
      };
      save_task: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_points: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      save_task_with_events: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_points: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      save_task_with_resources: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_points: number;
          p_resource_links: Json;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      save_task_with_resources_and_officers: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_officer_ids: number[];
          p_points: number;
          p_resource_links: Json;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      save_task_with_resources_atomic: {
        Args: {
          p_approval_required: boolean;
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_officer_ids?: number[];
          p_points: number;
          p_request_key: string;
          p_resource_links: Json;
          p_save_settings: Json;
          p_task_type: string;
          p_title: string;
        };
        Returns: number;
      };
      self_assign_task: { Args: { p_task_id: number }; Returns: undefined };
      self_complete_task_assignment: {
        Args: { p_period_context: string; p_task_id: number };
        Returns: undefined;
      };
      set_branch_active: {
        Args: { p_id: number; p_is_active: boolean };
        Returns: undefined;
      };
      set_catalog_color: {
        Args: { p_catalog: string; p_color: string; p_id: number };
        Returns: undefined;
      };
      set_event_attendance: {
        Args: {
          p_checked_in?: boolean;
          p_event_id: number;
          p_officer_id: number;
          p_slot_id?: number;
        };
        Returns: undefined;
      };
      set_event_notification_settings: {
        Args: {
          p_all_active: boolean;
          p_branch_ids: number[];
          p_event_id: number;
          p_position_ids: number[];
          p_reminder_offsets: number[];
          p_scope?: string;
          p_series_id?: number;
          p_series_revision?: number;
        };
        Returns: undefined;
      };
      set_notification_read_status: {
        Args: { p_is_read: boolean; p_notification_id: number };
        Returns: undefined;
      };
      set_officer_application_role: {
        Args: { p_officer_id: number; p_role: string };
        Returns: undefined;
      };
      set_own_task_assignment_progress: {
        Args: {
          p_period_context: string;
          p_started: boolean;
          p_task_id: number;
        };
        Returns: undefined;
      };
      set_participation_rate: { Args: { p_rate: number }; Returns: undefined };
      set_position_active: {
        Args: { p_id: number; p_is_active: boolean };
        Returns: undefined;
      };
      set_task_assignment_completion:
        | {
            Args: {
              p_completed: boolean;
              p_officer_id: number;
              p_task_id: number;
            };
            Returns: undefined;
          }
        | {
            Args: {
              p_completed: boolean;
              p_officer_id: number;
              p_period_context: string;
              p_task_id: number;
            };
            Returns: undefined;
          };
      set_task_due_time: {
        Args: {
          p_due_time: string;
          p_scope?: string;
          p_series_id?: number;
          p_series_revision?: number;
          p_task_id: number;
        };
        Returns: undefined;
      };
      set_task_event_links: {
        Args: { p_event_ids: number[]; p_task_ids: number[] };
        Returns: undefined;
      };
      set_task_need_status: {
        Args: {
          p_no_longer_needed: boolean;
          p_period_context: string;
          p_task_id: number;
        };
        Returns: undefined;
      };
      set_task_notification_settings: {
        Args: {
          p_all_active: boolean;
          p_branch_ids: number[];
          p_position_ids: number[];
          p_reminder_offsets: number[];
          p_scope?: string;
          p_series_id?: number;
          p_series_revision?: number;
          p_task_id: number;
        };
        Returns: undefined;
      };
      submit_event_member_checkin: {
        Args: { p_email: string; p_full_name: string; p_token: string };
        Returns: undefined;
      };
      update_point_transaction: {
        Args: { p_points: number; p_transaction_id: number };
        Returns: undefined;
      };
      update_presenter_slot_details: {
        Args: {
          p_difficulty: string;
          p_notes: string;
          p_slot_id: number;
          p_title: string;
          p_url: string;
        };
        Returns: undefined;
      };
      update_task_details: {
        Args: {
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_points: number;
          p_task_id: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: undefined;
      };
      update_task_details_with_events: {
        Args: {
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_points: number;
          p_task_id: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: undefined;
      };
      update_task_details_with_resources: {
        Args: {
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_points: number;
          p_resource_links: Json;
          p_task_id: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: undefined;
      };
      update_task_details_with_resources_atomic: {
        Args: {
          p_branch_id: number;
          p_description: string;
          p_due_date: string;
          p_event_ids: number[];
          p_points: number;
          p_resource_links: Json;
          p_save_settings: Json;
          p_task_id: number;
          p_task_type: string;
          p_title: string;
        };
        Returns: undefined;
      };
      update_warning: {
        Args: { p_reason: string; p_warning_id: number };
        Returns: number;
      };
      void_warning: { Args: { p_warning_id: number }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
