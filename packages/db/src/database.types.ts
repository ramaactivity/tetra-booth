// Dihasilkan oleh `pnpm --filter @tetra/db types`. Jangan edit manual.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      alert_acks: {
        Row: {
          acked_at: string
          id: string
          organization_id: string
        }
        Insert: {
          acked_at?: string
          id: string
          organization_id: string
        }
        Update: {
          acked_at?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_acks_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      analytics_events: {
        Row: {
          created_at: string
          event_id: string
          id: number
          meta: Json | null
          organization_id: string
          session_id: string | null
          type: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: never
          meta?: Json | null
          organization_id: string
          session_id?: string | null
          type: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: never
          meta?: Json | null
          organization_id?: string
          session_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "analytics_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analytics_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          bytes: number | null
          created_at: string
          height: number | null
          hidden_at: string | null
          id: string
          idx: number
          kept_at: string | null
          kind: string
          organization_id: string
          r2_key: string
          review_status: string | null
          session_id: string
          width: number | null
        }
        Insert: {
          bytes?: number | null
          created_at?: string
          height?: number | null
          hidden_at?: string | null
          id?: string
          idx?: number
          kept_at?: string | null
          kind: string
          organization_id: string
          r2_key: string
          review_status?: string | null
          session_id: string
          width?: number | null
        }
        Update: {
          bytes?: number | null
          created_at?: string
          height?: number | null
          hidden_at?: string | null
          id?: string
          idx?: number
          kept_at?: string | null
          kind?: string
          organization_id?: string
          r2_key?: string
          review_status?: string | null
          session_id?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          id: number
          meta: Json | null
          organization_id: string
          target: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          id?: never
          meta?: Json | null
          organization_id: string
          target: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          id?: never
          meta?: Json | null
          organization_id?: string
          target?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      device_logs: {
        Row: {
          app_version: string | null
          created_at: string
          device_id: string
          id: number
          kind: string
          lines: string[]
          organization_id: string
        }
        Insert: {
          app_version?: string | null
          created_at?: string
          device_id: string
          id?: never
          kind: string
          lines: string[]
          organization_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          device_id?: string
          id?: never
          kind?: string
          lines?: string[]
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_logs_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          app_version: string | null
          created_at: string
          id: string
          kind: string | null
          last_seen_at: string | null
          name: string
          organization_id: string
          pairing_code: string | null
          pairing_expires_at: string | null
          pilot: boolean
          report_requested_at: string | null
          revoked_at: string | null
          screen_height: number | null
          screen_width: number | null
          short_code: string
          status: NonNullable<Json>
          token_hash: string | null
        }
        Insert: {
          app_version?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          last_seen_at?: string | null
          name: string
          organization_id: string
          pairing_code?: string | null
          pairing_expires_at?: string | null
          pilot?: boolean
          report_requested_at?: string | null
          revoked_at?: string | null
          screen_height?: number | null
          screen_width?: number | null
          short_code: string
          status?: NonNullable<Json>
          token_hash?: string | null
        }
        Update: {
          app_version?: string | null
          created_at?: string
          id?: string
          kind?: string | null
          last_seen_at?: string | null
          name?: string
          organization_id?: string
          pairing_code?: string | null
          pairing_expires_at?: string | null
          pilot?: boolean
          report_requested_at?: string | null
          revoked_at?: string | null
          screen_height?: number | null
          screen_width?: number | null
          short_code?: string
          status?: NonNullable<Json>
          token_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "devices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      drive_backups: {
        Row: {
          access_token: string | null
          created_at: string
          done: number
          error: string | null
          event_id: string
          files: NonNullable<Json>
          folder_id: string
          folder_url: string
          folders: NonNullable<Json>
          id: string
          locked_until: string | null
          organization_id: string
          refresh_token: string | null
          shared_at: string | null
          status: string
          token_expires_at: string | null
          total: number
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          created_at?: string
          done?: number
          error?: string | null
          event_id: string
          files?: NonNullable<Json>
          folder_id: string
          folder_url: string
          folders?: NonNullable<Json>
          id?: string
          locked_until?: string | null
          organization_id: string
          refresh_token?: string | null
          shared_at?: string | null
          status?: string
          token_expires_at?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          created_at?: string
          done?: number
          error?: string | null
          event_id?: string
          files?: NonNullable<Json>
          folder_id?: string
          folder_url?: string
          folders?: NonNullable<Json>
          id?: string
          locked_until?: string | null
          organization_id?: string
          refresh_token?: string | null
          shared_at?: string | null
          status?: string
          token_expires_at?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drive_backups_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drive_backups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_devices: {
        Row: {
          device_id: string
          event_id: string
          organization_id: string
        }
        Insert: {
          device_id: string
          event_id: string
          organization_id: string
        }
        Update: {
          device_id?: string
          event_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_devices_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_devices_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_devices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_layouts: {
        Row: {
          event_id: string
          extra_print_price_idr: number | null
          id: string
          layout_version_id: string
          organization_id: string
          price_idr: number | null
          sort: number
        }
        Insert: {
          event_id: string
          extra_print_price_idr?: number | null
          id?: string
          layout_version_id: string
          organization_id: string
          price_idr?: number | null
          sort?: number
        }
        Update: {
          event_id?: string
          extra_print_price_idr?: number | null
          id?: string
          layout_version_id?: string
          organization_id?: string
          price_idr?: number | null
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_layouts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_layouts_layout_version_id_fkey"
            columns: ["layout_version_id"]
            isOneToOne: false
            referencedRelation: "layout_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_layouts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          all_devices: boolean
          branding: NonNullable<Json>
          bundle: Json | null
          bundle_version: number
          client_expires_at: string | null
          client_instagram: string[]
          client_token: string | null
          created_at: string
          created_by: string | null
          event_date: string
          guest_expires_at: string | null
          guest_link: string | null
          guest_revealed_at: string | null
          guest_token: string | null
          id: string
          lead_capture: NonNullable<Json>
          live_token: string | null
          local_bytes: number | null
          local_files: number | null
          local_reported_at: string | null
          location: string | null
          mode: string
          name: string
          ops_frame_size: string | null
          ops_project_id: string | null
          ops_sync: NonNullable<Json>
          organization_id: string
          orientation: string
          package_hours: number | null
          package_name: string | null
          promo_off: boolean
          public_gallery: boolean
          purge_at: string | null
          purged_at: string | null
          run: NonNullable<Json>
          scheduled_end: string | null
          scheduled_start: string | null
          settings: NonNullable<Json>
          slug: string
          status: string
          updated_at: string
        }
        Insert: {
          all_devices?: boolean
          branding?: NonNullable<Json>
          bundle?: Json | null
          bundle_version?: number
          client_expires_at?: string | null
          client_instagram?: string[]
          client_token?: string | null
          created_at?: string
          created_by?: string | null
          event_date: string
          guest_expires_at?: string | null
          guest_link?: string | null
          guest_revealed_at?: string | null
          guest_token?: string | null
          id?: string
          lead_capture?: NonNullable<Json>
          live_token?: string | null
          local_bytes?: number | null
          local_files?: number | null
          local_reported_at?: string | null
          location?: string | null
          mode: string
          name: string
          ops_frame_size?: string | null
          ops_project_id?: string | null
          ops_sync?: NonNullable<Json>
          organization_id: string
          orientation?: string
          package_hours?: number | null
          package_name?: string | null
          promo_off?: boolean
          public_gallery?: boolean
          purge_at?: string | null
          purged_at?: string | null
          run?: NonNullable<Json>
          scheduled_end?: string | null
          scheduled_start?: string | null
          settings?: NonNullable<Json>
          slug?: string
          status?: string
          updated_at?: string
        }
        Update: {
          all_devices?: boolean
          branding?: NonNullable<Json>
          bundle?: Json | null
          bundle_version?: number
          client_expires_at?: string | null
          client_instagram?: string[]
          client_token?: string | null
          created_at?: string
          created_by?: string | null
          event_date?: string
          guest_expires_at?: string | null
          guest_link?: string | null
          guest_revealed_at?: string | null
          guest_token?: string | null
          id?: string
          lead_capture?: NonNullable<Json>
          live_token?: string | null
          local_bytes?: number | null
          local_files?: number | null
          local_reported_at?: string | null
          location?: string | null
          mode?: string
          name?: string
          ops_frame_size?: string | null
          ops_project_id?: string | null
          ops_sync?: NonNullable<Json>
          organization_id?: string
          orientation?: string
          package_hours?: number | null
          package_name?: string | null
          promo_off?: boolean
          public_gallery?: boolean
          purge_at?: string | null
          purged_at?: string | null
          run?: NonNullable<Json>
          scheduled_end?: string | null
          scheduled_start?: string | null
          settings?: NonNullable<Json>
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          asset_id: string
          created_at: string
          event_id: string
          organization_id: string
        }
        Insert: {
          asset_id: string
          created_at?: string
          event_id: string
          organization_id: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          event_id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_prints: {
        Row: {
          claimed_at: string | null
          created_at: string
          device_id: string | null
          error: string | null
          event_id: string
          guest_name: string | null
          id: string
          layout: NonNullable<Json>
          number: number
          organization_id: string
          paper: string
          printed_at: string | null
          r2_key: string
          session_id: string
          status: string
        }
        Insert: {
          claimed_at?: string | null
          created_at?: string
          device_id?: string | null
          error?: string | null
          event_id: string
          guest_name?: string | null
          id?: string
          layout: NonNullable<Json>
          number: number
          organization_id: string
          paper: string
          printed_at?: string | null
          r2_key: string
          session_id: string
          status?: string
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          device_id?: string | null
          error?: string | null
          event_id?: string
          guest_name?: string | null
          id?: string
          layout?: NonNullable<Json>
          number?: number
          organization_id?: string
          paper?: string
          printed_at?: string | null
          r2_key?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_prints_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_prints_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_prints_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_prints_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      layout_presets: {
        Row: {
          created_at: string
          created_by: string | null
          height: number
          id: string
          name: string
          organization_id: string
          paper: string
          slots: NonNullable<Json>
          width: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          height: number
          id?: string
          name: string
          organization_id: string
          paper: string
          slots: NonNullable<Json>
          width: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          height?: number
          id?: string
          name?: string
          organization_id?: string
          paper?: string
          slots?: NonNullable<Json>
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "layout_presets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      layout_versions: {
        Row: {
          created_at: string
          id: string
          layout_id: string
          organization_id: string
          preview_key: string | null
          spec: NonNullable<Json>
          version: number
        }
        Insert: {
          created_at?: string
          id?: string
          layout_id: string
          organization_id: string
          preview_key?: string | null
          spec: NonNullable<Json>
          version: number
        }
        Update: {
          created_at?: string
          id?: string
          layout_id?: string
          organization_id?: string
          preview_key?: string | null
          spec?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "layout_versions_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "layouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "layout_versions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      layouts: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          mode: string
          name: string
          organization_id: string
          paper: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          mode?: string
          name: string
          organization_id: string
          paper: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          mode?: string
          name?: string
          organization_id?: string
          paper?: string
        }
        Relationships: [
          {
            foreignKeyName: "layouts_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          consent_at: string
          consent_version: string
          contact_status: string
          contacted_at: string | null
          created_at: string
          data: NonNullable<Json>
          event_id: string
          id: string
          kind: string
          organization_id: string
          promo: Json | null
          promo_code: string | null
          promo_expires_at: string | null
          promo_rejected_at: string | null
          proof_check: Json | null
          proof_key: string | null
          proof_kind: string | null
          redeemed_at: string | null
          redeemed_project_id: string | null
          session_id: string | null
        }
        Insert: {
          consent_at: string
          consent_version: string
          contact_status?: string
          contacted_at?: string | null
          created_at?: string
          data: NonNullable<Json>
          event_id: string
          id?: string
          kind?: string
          organization_id: string
          promo?: Json | null
          promo_code?: string | null
          promo_expires_at?: string | null
          promo_rejected_at?: string | null
          proof_check?: Json | null
          proof_key?: string | null
          proof_kind?: string | null
          redeemed_at?: string | null
          redeemed_project_id?: string | null
          session_id?: string | null
        }
        Update: {
          consent_at?: string
          consent_version?: string
          contact_status?: string
          contacted_at?: string | null
          created_at?: string
          data?: NonNullable<Json>
          event_id?: string
          id?: string
          kind?: string
          organization_id?: string
          promo?: Json | null
          promo_code?: string | null
          promo_expires_at?: string | null
          promo_rejected_at?: string | null
          proof_check?: Json | null
          proof_key?: string | null
          proof_kind?: string | null
          redeemed_at?: string | null
          redeemed_project_id?: string | null
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          active: boolean
          created_at: string
          crew_pin_hash: string | null
          id: string
          organization_id: string
          role: string
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          crew_pin_hash?: string | null
          id?: string
          organization_id: string
          role: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          crew_pin_hash?: string | null
          id?: string
          organization_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_webhook_deliveries: {
        Row: {
          delivery_id: string
          event: string
          occurred_at: string
          organization_id: string
          payload: NonNullable<Json>
          project_id: string
          received_at: string
        }
        Insert: {
          delivery_id: string
          event: string
          occurred_at: string
          organization_id: string
          payload: NonNullable<Json>
          project_id: string
          received_at?: string
        }
        Update: {
          delivery_id?: string
          event?: string
          occurred_at?: string
          organization_id?: string
          payload?: NonNullable<Json>
          project_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ops_webhook_deliveries_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          promo: NonNullable<Json>
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          promo?: NonNullable<Json>
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          promo?: NonNullable<Json>
          slug?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_idr: number
          created_at: string
          device_id: string
          event_id: string
          event_layout_id: string | null
          expires_at: string
          id: string
          kind: string
          layout_key: string | null
          organization_id: string
          paid_at: string | null
          prints: number
          provider: string
          provider_ref: string | null
          qr_string: string | null
          raw: Json | null
          session_id: string | null
          status: string
        }
        Insert: {
          amount_idr: number
          created_at?: string
          device_id: string
          event_id: string
          event_layout_id?: string | null
          expires_at: string
          id?: string
          kind?: string
          layout_key?: string | null
          organization_id: string
          paid_at?: string | null
          prints: number
          provider?: string
          provider_ref?: string | null
          qr_string?: string | null
          raw?: Json | null
          session_id?: string | null
          status: string
        }
        Update: {
          amount_idr?: number
          created_at?: string
          device_id?: string
          event_id?: string
          event_layout_id?: string | null
          expires_at?: string
          id?: string
          kind?: string
          layout_key?: string | null
          organization_id?: string
          paid_at?: string | null
          prints?: number
          provider?: string
          provider_ref?: string | null
          qr_string?: string | null
          raw?: Json | null
          session_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_event_layout_id_fkey"
            columns: ["event_layout_id"]
            isOneToOne: false
            referencedRelation: "event_layouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        Insert: {
          hits: number
          key: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      sessions: {
        Row: {
          asset_count: number | null
          completed_at: string | null
          created_at: string
          deleted_at: string | null
          device_id: string | null
          event_id: string
          group_name: string | null
          guest_key_hash: string | null
          hidden_at: string | null
          id: string
          is_test: boolean
          layout_version_id: string | null
          organization_id: string
          payment_id: string | null
          photo_count: number
          pickup_code: string | null
          print_count: number
          private_at: string | null
          retake_count: number
          source: string
          started_at: string
          upload_status: string
        }
        Insert: {
          asset_count?: number | null
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          device_id?: string | null
          event_id: string
          group_name?: string | null
          guest_key_hash?: string | null
          hidden_at?: string | null
          id: string
          is_test?: boolean
          layout_version_id?: string | null
          organization_id: string
          payment_id?: string | null
          photo_count?: number
          pickup_code?: string | null
          print_count?: number
          private_at?: string | null
          retake_count?: number
          source?: string
          started_at: string
          upload_status?: string
        }
        Update: {
          asset_count?: number | null
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          device_id?: string | null
          event_id?: string
          group_name?: string | null
          guest_key_hash?: string | null
          hidden_at?: string | null
          id?: string
          is_test?: boolean
          layout_version_id?: string | null
          organization_id?: string
          payment_id?: string | null
          photo_count?: number
          pickup_code?: string | null
          print_count?: number
          private_at?: string | null
          retake_count?: number
          source?: string
          started_at?: string
          upload_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_layout_version_id_fkey"
            columns: ["layout_version_id"]
            isOneToOne: false
            referencedRelation: "layout_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      layout_usage: {
        Row: {
          last_used_at: string | null
          layout_id: string | null
          organization_id: string | null
          prints: number | null
          sessions: number | null
          sessions_month: number | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      claim_guest_prints: {
        Args: { p_device: string; p_event: string; p_paper: string }
        Returns: {
          claimed_at: string | null
          created_at: string
          device_id: string | null
          error: string | null
          event_id: string
          guest_name: string | null
          id: string
          layout: NonNullable<Json>
          number: number
          organization_id: string
          paper: string
          printed_at: string | null
          r2_key: string
          session_id: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "guest_prints"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      drive_ada_kerjaan: { Args: Record<PropertyKey, never>; Returns: boolean }
      event_cloud_storage: {
        Args: { ev: string; org: string }
        Returns: {
          bytes: number
          files: number
        }[]
      }
      event_payment_stats: {
        Args: { org: string }
        Returns: {
          event_id: string
          paid: number
          revenue: number
        }[]
      }
      event_session_stats: {
        Args: { org: string }
        Returns: {
          event_id: string
          prints: number
          sessions: number
        }[]
      }
      event_slug_base: { Args: { d: string; name: string }; Returns: string }
      is_member: { Args: { org: string; roles?: string[] }; Returns: boolean }
      ops_event_stats: {
        Args: { evs: string[]; org: string }
        Returns: {
          event_id: string
          photos: number
          sessions: number
        }[]
      }
      org_month_booths: {
        Args: { d_from: string; d_to: string; m: string; org: string }
        Returns: {
          device_id: string
          events: number
          prints: number
          qr_sessions: number
          sessions: number
        }[]
      }
      org_period_stats: {
        Args: { d_from: string; d_to: string; org: string }
        Returns: {
          active_days: number
          mode: string
          paid: number
          prints: number
          revenue: number
          sessions: number
        }[]
      }
      rate_hit: {
        Args: { k: string; max_hits: number; window_s: number }
        Returns: boolean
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
