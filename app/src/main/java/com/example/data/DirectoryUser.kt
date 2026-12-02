package com.example.data

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.Exclude
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

enum class UserRole(val label: String) {
    ADMIN("Admin"),
    EDITOR("Editor"),
    MEMBER("Member"),
    VIEWER("Viewer");

    companion object {
        fun fromRaw(raw: String?): UserRole =
            enumValues<UserRole>().firstOrNull { it.name == raw } ?: MEMBER
    }
}

enum class UserStatus(val label: String) {
    ACTIVE("Active"),
    INVITED("Invited"),
    SUSPENDED("Suspended");

    companion object {
        fun fromRaw(raw: String?): UserStatus =
            enumValues<UserStatus>().firstOrNull { it.name == raw } ?: ACTIVE
    }
}

@Keep
@IgnoreExtraProperties
data class DirectoryUser(
    @DocumentId val id: String = "",
    val ownerId: String = "",
    val fullName: String = "",
    val email: String = "",
    val role: String = UserRole.MEMBER.name,
    val status: String = UserStatus.ACTIVE.name,
    val department: String = "",
    val phone: String = "",
    val notes: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    @Exclude
    fun parsedRole(): UserRole = UserRole.fromRaw(role)

    @Exclude
    fun parsedStatus(): UserStatus = UserStatus.fromRaw(status)

    @Exclude
    fun initials(): String {
        val parts = fullName.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        return when {
            parts.isEmpty() -> "?"
            parts.size == 1 -> parts[0].take(2).uppercase()
            else -> "${parts.first().first()}${parts.last().first()}".uppercase()
        }
    }
}

data class DirectoryUserDraft(
    val fullName: String,
    val email: String,
    val role: UserRole,
    val status: UserStatus,
    val department: String = "",
    val phone: String = "",
    val notes: String = "",
)

object DirectoryUserValidator {
    private val EMAIL_REGEX = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")

    data class ValidationErrors(
        val fullNameError: String? = null,
        val emailError: String? = null,
        val departmentError: String? = null,
        val phoneError: String? = null,
        val notesError: String? = null,
    ) {
        val hasErrors: Boolean
            get() = fullNameError != null ||
                emailError != null ||
                departmentError != null ||
                phoneError != null ||
                notesError != null
    }

    fun validate(draft: DirectoryUserDraft): ValidationErrors {
        val name = draft.fullName.trim()
        val email = draft.email.trim()
        val dept = draft.department.trim()
        val phone = draft.phone.trim()
        val notes = draft.notes.trim()

        return ValidationErrors(
            fullNameError = when {
                name.length < 2 -> "Enter at least 2 characters"
                name.length > 80 -> "Keep name under 80 characters"
                else -> null
            },
            emailError = when {
                email.length < 3 || email.length > 120 || !EMAIL_REGEX.matches(email) ->
                    "Enter a valid email address"
                else -> null
            },
            departmentError = if (dept.length > 60) "Keep department under 60 characters" else null,
            phoneError = if (phone.length > 30) "Keep phone under 30 characters" else null,
            notesError = if (notes.length > 250) "Keep notes under 250 characters" else null,
        )
    }
}
