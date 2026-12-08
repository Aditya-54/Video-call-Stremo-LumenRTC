from __future__ import annotations

import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(
        self,
        username: str,
        password: str | None = None,
        *,
        email: str | None = None,
        is_guest: bool = False,
        display_name: str | None = None,
        **extra_fields,
    ) -> User:
        if not username:
            raise ValueError("Users must have a username")
        user = self.model(
            username=username,
            email=self.normalize_email(email) if email else None,
            is_guest=is_guest,
            display_name=display_name or username,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, username: str, password: str | None = None, **extra_fields) -> User:
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True")
        return self.create_user(username, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Custom user. Supports both registered accounts and ephemeral guests.

    Guests (is_guest=True) exist so random matchmaking never exposes a real
    identity (protocol-contract.md §Auth model / migration-plan §6 spec §6).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=150, unique=True)
    # null=True is deliberate: most users (guests, and registered users who
    # never supply one) have NO email at all, distinct from an empty string.
    email = models.EmailField(null=True, blank=True)  # noqa: DJ001
    is_guest = models.BooleanField(default=False)
    display_name = models.CharField(max_length=150)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = []

    class Meta:
        db_table = "users"

    def __str__(self) -> str:
        return self.username
