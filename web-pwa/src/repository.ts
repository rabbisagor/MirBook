import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import type { DirectoryUser, DirectoryUserDraft, UserRole, UserStatus } from "./types";

function parseRole(raw: unknown): UserRole {
  if (raw === "ADMIN" || raw === "EDITOR" || raw === "MEMBER" || raw === "VIEWER") {
    return raw;
  }
  return "MEMBER";
}

function parseStatus(raw: unknown): UserStatus {
  if (raw === "ACTIVE" || raw === "INVITED" || raw === "SUSPENDED") {
    return raw;
  }
  return "ACTIVE";
}

export function subscribeToUsers(
  ownerId: string,
  onUsers: (users: DirectoryUser[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  if (!db) {
    onError("Firebase Web configuration is missing.");
    return () => {};
  }

  const colRef = collection(db, "users", ownerId, "directory_users");
  const q = query(colRef, orderBy("createdAt", "desc"));

  return onSnapshot(
    q,
    { includeMetadataChanges: false },
    (snapshot) => {
      const users: DirectoryUser[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data({ serverTimestamps: "estimate" });
        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === "string" ? data.ownerId : ownerId,
          fullName: typeof data.fullName === "string" ? data.fullName : "",
          email: typeof data.email === "string" ? data.email : "",
          role: parseRole(data.role),
          status: parseStatus(data.status),
          department: typeof data.department === "string" ? data.department : "",
          phone: typeof data.phone === "string" ? data.phone : "",
          notes: typeof data.notes === "string" ? data.notes : "",
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
          updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt : null,
        };
      });
      onUsers(users);
    },
    (err) => {
      console.error("Firestore subscription error:", err);
      onError(err.message || "Failed to sync directory");
    }
  );
}

export async function addUser(ownerId: string, draft: DirectoryUserDraft): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const colRef = collection(db, "users", ownerId, "directory_users");
  await addDoc(colRef, {
    ownerId,
    fullName: draft.fullName.trim(),
    email: draft.email.trim(),
    role: draft.role,
    status: draft.status,
    department: draft.department.trim(),
    phone: draft.phone.trim(),
    notes: draft.notes.trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateUser(
  ownerId: string,
  memberId: string,
  draft: DirectoryUserDraft
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const docRef = doc(db, "users", ownerId, "directory_users", memberId);
  await updateDoc(docRef, {
    fullName: draft.fullName.trim(),
    email: draft.email.trim(),
    role: draft.role,
    status: draft.status,
    department: draft.department.trim(),
    phone: draft.phone.trim(),
    notes: draft.notes.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserStatus(
  ownerId: string,
  memberId: string,
  status: UserStatus
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const docRef = doc(db, "users", ownerId, "directory_users", memberId);
  await updateDoc(docRef, {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function updateUserRole(
  ownerId: string,
  memberId: string,
  role: UserRole
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const docRef = doc(db, "users", ownerId, "directory_users", memberId);
  await updateDoc(docRef, {
    role,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteUser(ownerId: string, memberId: string): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const docRef = doc(db, "users", ownerId, "directory_users", memberId);
  await deleteDoc(docRef);
}
