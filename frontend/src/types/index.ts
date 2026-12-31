export type UserRole = 'family' | 'supporter' | 'admin';
export type UserStatus = 'pending' | 'verified' | 'suspended';
export type CaseStatus =
  | 'submitted'
  | 'verified'
  | 'accepted'
  | 'admitted'
  | 'fees_paid'
  | 'completed'
  | 'rejected'
  | 'withdrawn';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  status: UserStatus;
  organization_name?: string | null;
  phone?: string | null;
  district?: string | null;
  verification_note?: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface CaseNeed {
  id: string;
  need_type: string;
  description?: string | null;
  frequency?: 'one_time' | 'monthly' | string;
  amount_required: string;
  amount_pledged: string;
}

export interface StatusEvent {
  id: string;
  from_status?: string | null;
  to_status: string;
  actor_role: string;
  note?: string | null;
  created_at: string;
}

export interface ActionTask {
  id: string;
  case_id: string;
  barrier_code: string;
  title: string;
  assignee_id?: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CaseItem {
  visibility_level: 'public' | 'verified_supporter' | 'linked_school' | 'approved_identity';
  id: string;
  case_code: string;
  status: CaseStatus;
  age: number;
  gender: string;
  target_class: string;
  district: string;
  primary_barrier: string;
  barriers: string[];
  needs: CaseNeed[];
  created_at: string;
  // Verified supporter+
  nickname?: string | null;
  upazila?: string;
  current_situation?: string | null;
  daily_work_type?: string | null;
  daily_work_hours?: number | null;
  family_situation?: string | null;
  reason_not_attending?: string | null;
  estimated_monthly_cost?: string | null;
  verified_by_label?: string | null;
  verified_at?: string | null;
  story?: string | null;
  has_birth_certificate?: boolean;
  temp_id?: string | null;
  responsibility_status?: string;
  status_events?: StatusEvent[];
  action_tasks?: ActionTask[];
  // Linked school / Approved
  child_name?: string;
  school_name?: string | null;
  workplace_name?: string | null;
  linked_school_id?: string | null;
  birth_reg_last4?: string | null;
  admission_confirmed?: boolean;
  fee_receipt_confirmed?: boolean;
  // Approved identity only
  photo_url?: string | null;
  address?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string;
  responsible_supporter_id?: string | null;
  possible_duplicate_of_id?: string | null;
  status_note?: string | null;
}

export interface PublicStats {
  verified_count: number;
  waiting_count: number;
  admitted_count: number;
}

export interface DistrictLookup {
  code: string;
  name_en: string;
  name_bn: string;
}

export interface BarrierLookup {
  code: string;
  label_en: string;
  label_bn: string;
  default_task_en: string;
  default_task_bn: string;
}

export interface NeedTypeLookup {
  code: string;
  label_en: string;
  label_bn: string;
  default_amount?: string;
  default_frequency?: string;
}

export interface Lookups {
  districts: DistrictLookup[];
  barriers: BarrierLookup[];
  need_types: NeedTypeLookup[];
}

export interface FoodDelivery {
  id: string;
  month_number: number;
  month_label: string;
  status: 'pending' | 'delivered';
  delivered_at?: string | null;
  note?: string | null;
}

export interface FoodPledge {
  id: string;
  case_id: string;
  supporter_id: string;
  items_description: string;
  months_count: number;
  status: string;
  created_at: string;
  deliveries: FoodDelivery[];
}

export interface AttendanceRecord {
  id: string;
  case_id: string;
  case_code?: string | null;
  school_id?: string | null;
  submitted_by_id?: string | null;
  month: string;
  days_open: number;
  days_present: number;
  percentage: string;
  alert_triggered: boolean;
  proof_url?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  decision_note?: string | null;
  created_at: string;
}

export interface CaseConfirmation {
  id: string;
  case_id: string;
  case_code?: string | null;
  supporter_id: string;
  supporter_name?: string | null;
  confirmation_type: 'admission' | 'fee_receipt' | string;
  school_name?: string | null;
  proof_url?: string | null;
  note?: string | null;
  status: 'pending' | 'approved' | 'rejected' | string;
  decision_note?: string | null;
  created_at: string;
}

export interface CaseTransfer {
  id: string;
  case_id: string;
  case_code?: string | null;
  requested_by_id: string;
  requested_by_name?: string | null;
  from_district: string;
  to_district: string;
  from_school_id?: string | null;
  to_school_id?: string | null;
  from_supporter_id?: string | null;
  to_supporter_id?: string | null;
  reason: string;
  expected_date?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  approved_at?: string | null;
  created_at: string;
}

export interface ChildReport {
  id: string;
  district: string;
  area?: string | null;
  description: string;
  status: 'open' | 'assigned' | 'converted' | 'closed' | 'dismissed';
  reporter_name?: string | null;
  assigned_to_id?: string | null;
  assigned_to_name?: string | null;
  converted_case_id?: string | null;
  converted_case_code?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  case_id?: string | null;
  case_code?: string | null;
  case_label?: string | null;
  event_type?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ResponsibilityRequest {
  id: string;
  case_id: string;
  case_code?: string | null;
  supporter_id: string;
  supporter_name?: string | null;
  status: string;
  full_name?: string | null;
  phone?: string | null;
  occupation_or_org?: string | null;
  support_type?: string;
  selected_need_ids?: string[];
  duration_months?: number;
  monthly_cost?: string | null;
  total_cost?: string | null;
  offered_monthly_amount?: string | null;
  offered_one_time_amount?: string | null;
  offered_amount?: string | null;
  proposed_monthly_amount?: string | null;
  proposed_one_time_amount?: string | null;
  proposed_amount?: string | null;
  proposal_note?: string | null;
  approved_monthly_amount?: string | null;
  approved_one_time_amount?: string | null;
  approved_amount?: string | null;
  privacy_consent?: boolean;
  note?: string | null;
  decision_reason?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export interface CaseQuestion {
  id: string;
  case_id: string;
  case_code?: string | null;
  supporter_id: string;
  supporter_name?: string | null;
  message: string;
  admin_seen_at?: string | null;
  admin_reply?: string | null;
  replied_at?: string | null;
  created_at: string;
}

export interface IdentityAuditLog {
  id: string;
  viewer_id: string;
  viewer_name?: string | null;
  viewer_role: string;
  case_id: string;
  case_code?: string | null;
  viewed_fields: string;
  viewed_at: string;
}
