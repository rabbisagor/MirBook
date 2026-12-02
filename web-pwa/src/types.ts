import type { Timestamp } from "firebase/firestore";

export type UserRole = "ADMIN" | "EDITOR" | "MEMBER" | "VIEWER";
export type UserStatus = "ACTIVE" | "INVITED" | "SUSPENDED";

export const USER_ROLES: { value: UserRole; label: string }[] = [
  { value: "ADMIN", label: "Admin" },
  { value: "EDITOR", label: "Editor" },
  { value: "MEMBER", label: "Member" },
  { value: "VIEWER", label: "Viewer" },
];

export const USER_STATUSES: { value: UserStatus; label: string }[] = [
  { value: "ACTIVE", label: "Active" },
  { value: "INVITED", label: "Invited" },
  { value: "SUSPENDED", label: "Suspended" },
];

export interface DirectoryUser {
  id: string;
  ownerId: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  department: string;
  phone: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DirectoryUserDraft {
  fullName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  department: string;
  phone: string;
  notes: string;
}

export interface ValidationErrors {
  fullName?: string;
  email?: string;
  department?: string;
  phone?: string;
  notes?: string;
}

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validateDraft(draft: DirectoryUserDraft): ValidationErrors {
  const errors: ValidationErrors = {};
  const name = draft.fullName.trim();
  const email = draft.email.trim();
  const dept = draft.department.trim();
  const phone = draft.phone.trim();
  const notes = draft.notes.trim();

  if (name.length < 2) errors.fullName = "Enter at least 2 characters";
  else if (name.length > 80) errors.fullName = "Keep name under 80 characters";

  if (email.length < 3 || email.length > 120 || !EMAIL_REGEX.test(email)) {
    errors.email = "Enter a valid email address";
  }

  if (dept.length > 60) errors.department = "Keep department under 60 characters";
  if (phone.length > 30) errors.phone = "Keep phone under 30 characters";
  if (notes.length > 250) errors.notes = "Keep notes under 250 characters";

  return errors;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
