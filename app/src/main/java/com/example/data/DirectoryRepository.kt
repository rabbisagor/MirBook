package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class DirectoryRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth,
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private fun requireUserId(): String {
        return auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")
    }

    private fun userCollection(ownerId: String) =
        db.collection("users").document(ownerId).collection("directory_users")

    fun observeUsers(ownerId: String): Flow<List<DirectoryUser>> = flow {
        if (ownerId.isBlank()) {
            emit(emptyList())
            return@flow
        }
        val uid = requireUserId()
        check(uid == ownerId) { "Signed-in user changed; refusing cross-user query." }
        val path = "users/$ownerId/directory_users"
        emitAll(
            userCollection(ownerId)
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        DirectoryUser::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == ownerId) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun addUser(ownerId: String, draft: DirectoryUserDraft): Result<Unit> {
        val docPath = "users/$ownerId/directory_users"
        return try {
            val uid = requireUserId()
            check(uid == ownerId) { "Signed-in user changed; refusing cross-user write." }
            val validation = DirectoryUserValidator.validate(draft)
            require(!validation.hasErrors) { "Invalid user fields provided." }

            val docRef = userCollection(uid).document()
            val payload = mapOf(
                "ownerId" to uid,
                "fullName" to draft.fullName.trim(),
                "email" to draft.email.trim(),
                "role" to draft.role.name,
                "status" to draft.status.name,
                "department" to draft.department.trim(),
                "phone" to draft.phone.trim(),
                "notes" to draft.notes.trim(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
            )
            docRef.set(payload).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateUser(
        ownerId: String,
        memberId: String,
        draft: DirectoryUserDraft,
    ): Result<Unit> {
        val docPath = "users/$ownerId/directory_users/$memberId"
        return try {
            val uid = requireUserId()
            check(uid == ownerId) { "Signed-in user changed; refusing cross-user update." }
            require(memberId.isNotBlank()) { "Member ID must not be blank for update." }
            val validation = DirectoryUserValidator.validate(draft)
            require(!validation.hasErrors) { "Invalid user fields provided." }

            userCollection(uid).document(memberId).update(
                mapOf(
                    "fullName" to draft.fullName.trim(),
                    "email" to draft.email.trim(),
                    "role" to draft.role.name,
                    "status" to draft.status.name,
                    "department" to draft.department.trim(),
                    "phone" to draft.phone.trim(),
                    "notes" to draft.notes.trim(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateUserStatus(
        ownerId: String,
        memberId: String,
        newStatus: UserStatus,
    ): Result<Unit> {
        val docPath = "users/$ownerId/directory_users/$memberId"
        return try {
            val uid = requireUserId()
            check(uid == ownerId) { "Signed-in user changed; refusing cross-user status update." }
            require(memberId.isNotBlank()) { "Member ID must not be blank for status update." }
            userCollection(uid).document(memberId).update(
                mapOf(
                    "status" to newStatus.name,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateUserRole(
        ownerId: String,
        memberId: String,
        newRole: UserRole,
    ): Result<Unit> {
        val docPath = "users/$ownerId/directory_users/$memberId"
        return try {
            val uid = requireUserId()
            check(uid == ownerId) { "Signed-in user changed; refusing cross-user role update." }
            require(memberId.isNotBlank()) { "Member ID must not be blank for role update." }
            userCollection(uid).document(memberId).update(
                mapOf(
                    "role" to newRole.name,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
            ).await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteUser(ownerId: String, memberId: String): Result<Unit> {
        val docPath = "users/$ownerId/directory_users/$memberId"
        return try {
            val uid = requireUserId()
            check(uid == ownerId) { "Signed-in user changed; refusing cross-user delete." }
            require(memberId.isNotBlank()) { "Member ID must not be blank for delete." }
            userCollection(uid).document(memberId).delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }
}
