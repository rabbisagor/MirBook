package com.example

import com.example.data.DirectoryUser
import com.example.data.DirectoryUserDraft
import com.example.data.DirectoryUserValidator
import com.example.data.UserRole
import com.example.data.UserStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DirectoryUserValidatorTest {

    @Test
    fun `valid draft passes validation`() {
        val draft = DirectoryUserDraft(
            fullName = "Nadia Rahman",
            email = "nadia@userhub.dev",
            role = UserRole.ADMIN,
            status = UserStatus.ACTIVE,
            department = "Engineering",
            phone = "+1 555-0199",
            notes = "Primary workspace admin"
        )
        val errors = DirectoryUserValidator.validate(draft)
        assertFalse(errors.hasErrors)
    }

    @Test
    fun `invalid name and email return field errors`() {
        val draft = DirectoryUserDraft(
            fullName = "A",
            email = "bad-email",
            role = UserRole.MEMBER,
            status = UserStatus.INVITED
        )
        val errors = DirectoryUserValidator.validate(draft)
        assertTrue(errors.hasErrors)
        assertNotNull(errors.fullNameError)
        assertNotNull(errors.emailError)
    }

    @Test
    fun `unknown role or status safely falls back to defaults`() {
        val user = DirectoryUser(
            fullName = "Tariq Hasan",
            role = "LEGACY_ROLE",
            status = "UNKNOWN_STATUS"
        )
        assertEquals(UserRole.MEMBER, user.parsedRole())
        assertEquals(UserStatus.ACTIVE, user.parsedStatus())
        assertEquals("TH", user.initials())
    }
}
