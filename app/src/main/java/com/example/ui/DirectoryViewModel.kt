package com.example.ui

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.DirectoryRepository
import com.example.data.DirectoryUser
import com.example.data.DirectoryUserDraft
import com.example.data.DirectoryUserValidator
import com.example.data.UserRole
import com.example.data.UserStatus
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

data class DirectoryStats(
    val totalCount: Int = 0,
    val activeCount: Int = 0,
    val invitedCount: Int = 0,
    val adminCount: Int = 0,
)

data class UserFormState(
    val isVisible: Boolean = false,
    val editingUserId: String? = null,
    val fullName: String = "",
    val email: String = "",
    val role: UserRole = UserRole.MEMBER,
    val status: UserStatus = UserStatus.ACTIVE,
    val department: String = "",
    val phone: String = "",
    val notes: String = "",
    val errors: DirectoryUserValidator.ValidationErrors = DirectoryUserValidator.ValidationErrors(),
    val isSaving: Boolean = false,
)

data class DirectoryUiModel(
    val usersState: UiState<List<DirectoryUser>> = UiState.Loading,
    val filteredUsers: List<DirectoryUser> = emptyList(),
    val stats: DirectoryStats = DirectoryStats(),
    val searchQuery: String = "",
    val roleFilter: UserRole? = null,
    val statusFilter: UserStatus? = null,
    val selectedUser: DirectoryUser? = null,
)

class DirectoryViewModel(
    private val repository: DirectoryRepository,
    private val currentUserId: String,
) : ViewModel() {

    private val _searchQuery = MutableStateFlow("")
    private val _roleFilter = MutableStateFlow<UserRole?>(null)
    private val _statusFilter = MutableStateFlow<UserStatus?>(null)
    private val _selectedUserId = MutableStateFlow<String?>(null)

    private val _formState = MutableStateFlow(UserFormState())
    val formState: StateFlow<UserFormState> = _formState.asStateFlow()

    private val _events = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val events: SharedFlow<String> = _events.asSharedFlow()

    private val rawUsersState: StateFlow<UiState<List<DirectoryUser>>> =
        repository.observeUsers(currentUserId)
            .map<List<DirectoryUser>, UiState<List<DirectoryUser>>> { UiState.Success(it) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Error observing directory users", rootError)
                emit(UiState.Error(rootError.localizedMessage ?: "Failed to sync directory"))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
                initialValue = UiState.Loading
            )

    val uiModel: StateFlow<DirectoryUiModel> = combine(
        rawUsersState,
        _searchQuery,
        _roleFilter,
        _statusFilter,
        _selectedUserId
    ) { state, query, roleFilter, statusFilter, selectedId ->
        val allUsers = (state as? UiState.Success)?.data.orEmpty()
        val trimmedQuery = query.trim().lowercase()

        val filtered = allUsers.filter { user ->
            val matchesSearch = trimmedQuery.isEmpty() ||
                user.fullName.lowercase().contains(trimmedQuery) ||
                user.email.lowercase().contains(trimmedQuery) ||
                user.department.lowercase().contains(trimmedQuery)
            val matchesRole = roleFilter == null || user.parsedRole() == roleFilter
            val matchesStatus = statusFilter == null || user.parsedStatus() == statusFilter
            matchesSearch && matchesRole && matchesStatus
        }

        val stats = DirectoryStats(
            totalCount = allUsers.size,
            activeCount = allUsers.count { it.parsedStatus() == UserStatus.ACTIVE },
            invitedCount = allUsers.count { it.parsedStatus() == UserStatus.INVITED },
            adminCount = allUsers.count { it.parsedRole() == UserRole.ADMIN },
        )

        val selected = selectedId?.let { id -> allUsers.firstOrNull { it.id == id } }

        DirectoryUiModel(
            usersState = state,
            filteredUsers = filtered,
            stats = stats,
            searchQuery = query,
            roleFilter = roleFilter,
            statusFilter = statusFilter,
            selectedUser = selected,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
        initialValue = DirectoryUiModel()
    )

    fun onSearchQueryChanged(query: String) {
        _searchQuery.value = query
    }

    fun onRoleFilterChanged(role: UserRole?) {
        _roleFilter.value = if (_roleFilter.value == role) null else role
    }

    fun onStatusFilterChanged(status: UserStatus?) {
        _statusFilter.value = if (_statusFilter.value == status) null else status
    }

    fun clearAllFilters() {
        _searchQuery.value = ""
        _roleFilter.value = null
        _statusFilter.value = null
    }

    fun selectUser(userId: String?) {
        _selectedUserId.value = userId
    }

    fun openAddUserForm() {
        _formState.value = UserFormState(isVisible = true)
    }

    fun openEditUserForm(user: DirectoryUser) {
        _formState.value = UserFormState(
            isVisible = true,
            editingUserId = user.id,
            fullName = user.fullName,
            email = user.email,
            role = user.parsedRole(),
            status = user.parsedStatus(),
            department = user.department,
            phone = user.phone,
            notes = user.notes,
        )
    }

    fun closeForm() {
        _formState.value = UserFormState(isVisible = false)
    }

    fun updateFormFields(
        fullName: String = _formState.value.fullName,
        email: String = _formState.value.email,
        role: UserRole = _formState.value.role,
        status: UserStatus = _formState.value.status,
        department: String = _formState.value.department,
        phone: String = _formState.value.phone,
        notes: String = _formState.value.notes,
    ) {
        _formState.update {
            it.copy(
                fullName = fullName,
                email = email,
                role = role,
                status = status,
                department = department,
                phone = phone,
                notes = notes,
                errors = DirectoryUserValidator.ValidationErrors()
            )
        }
    }

    fun submitForm() {
        val current = _formState.value
        if (current.isSaving) return

        val draft = DirectoryUserDraft(
            fullName = current.fullName,
            email = current.email,
            role = current.role,
            status = current.status,
            department = current.department,
            phone = current.phone,
            notes = current.notes,
        )
        val validation = DirectoryUserValidator.validate(draft)
        if (validation.hasErrors) {
            _formState.update { it.copy(errors = validation) }
            return
        }

        viewModelScope.launch {
            _formState.update { it.copy(isSaving = true) }
            val result = if (current.editingUserId == null) {
                repository.addUser(currentUserId, draft)
            } else {
                repository.updateUser(currentUserId, current.editingUserId, draft)
            }

            result.fold(
                onSuccess = {
                    val label = if (current.editingUserId == null) "User added to directory" else "User updated"
                    _formState.value = UserFormState(isVisible = false)
                    _events.tryEmit(label)
                },
                onFailure = { err ->
                    _formState.update { it.copy(isSaving = false) }
                    _events.tryEmit(err.localizedMessage ?: "Failed to save user")
                }
            )
        }
    }

    fun updateUserStatus(memberId: String, newStatus: UserStatus) {
        viewModelScope.launch {
            repository.updateUserStatus(currentUserId, memberId, newStatus).fold(
                onSuccess = { _events.tryEmit("Status updated to ${newStatus.label}") },
                onFailure = { err -> _events.tryEmit(err.localizedMessage ?: "Failed to update status") }
            )
        }
    }

    fun updateUserRole(memberId: String, newRole: UserRole) {
        viewModelScope.launch {
            repository.updateUserRole(currentUserId, memberId, newRole).fold(
                onSuccess = { _events.tryEmit("Role changed to ${newRole.label}") },
                onFailure = { err -> _events.tryEmit(err.localizedMessage ?: "Failed to update role") }
            )
        }
    }

    fun deleteUser(memberId: String) {
        viewModelScope.launch {
            repository.deleteUser(currentUserId, memberId).fold(
                onSuccess = {
                    if (_selectedUserId.value == memberId) {
                        _selectedUserId.value = null
                    }
                    _events.tryEmit("User removed from directory")
                },
                onFailure = { err -> _events.tryEmit(err.localizedMessage ?: "Failed to delete user") }
            )
        }
    }

    private companion object {
        const val TAG = "DirectoryVM"
        const val STOP_TIMEOUT_MILLIS = 5000L
    }
}
