export type UserState = 'ACTIVE' | 'WARNED' | 'RESTRICTED' | 'SUSPENDED' | 'BANNED' | 'PENDING_DELETION' | 'DELETED';
export type ContentState = 'ACTIVE' | 'RESTRICTED' | 'HIDDEN' | 'REMOVED_BY_ADMIN' | 'SUSPENDED' | 'DELETED';

export function validateUserStateTransition(
  currentState: UserState,
  targetState: UserState,
  actionType?: string,
): { valid: boolean; error?: string } {
  if (currentState === targetState) {
    return { valid: false, error: `Account is already in status '${currentState}'` };
  }

  if (currentState === 'DELETED') {
    return { valid: false, error: 'Cannot perform state transition on permanently deleted user' };
  }

  if (currentState === 'BANNED') {
    // Only explicit UNBAN action can transition a BANNED user back to ACTIVE
    if (actionType !== 'UNBAN' && actionType !== 'RESTORE') {
      return {
        valid: false,
        error: 'Direct transition from BANNED status requires an explicit unban/restore action and reason',
      };
    }
  }

  // Allowed transitions
  const allowedMap: Record<UserState, UserState[]> = {
    ACTIVE: ['RESTRICTED', 'SUSPENDED', 'BANNED', 'PENDING_DELETION', 'DELETED', 'WARNED'],
    WARNED: ['ACTIVE', 'RESTRICTED', 'SUSPENDED', 'BANNED', 'PENDING_DELETION', 'DELETED'],
    RESTRICTED: ['ACTIVE', 'SUSPENDED', 'BANNED', 'PENDING_DELETION', 'DELETED'],
    SUSPENDED: ['ACTIVE', 'RESTRICTED', 'BANNED', 'PENDING_DELETION', 'DELETED'],
    BANNED: ['ACTIVE', 'RESTRICTED'], // with explicit unban
    PENDING_DELETION: ['ACTIVE', 'RESTRICTED', 'DELETED'],
    DELETED: [],
  };

  const allowed = allowedMap[currentState] || [];
  if (!allowed.includes(targetState)) {
    return {
      valid: false,
      error: `Illegal user state transition from '${currentState}' to '${targetState}'`,
    };
  }

  return { valid: true };
}

export function validateContentStateTransition(
  currentState: ContentState,
  targetState: ContentState,
): { valid: boolean; error?: string } {
  if (currentState === targetState) {
    return { valid: false, error: `Content is already in status '${currentState}'` };
  }

  if (currentState === 'DELETED') {
    return { valid: false, error: 'Cannot perform state transition on permanently deleted content' };
  }

  const allowedMap: Record<ContentState, ContentState[]> = {
    ACTIVE: ['RESTRICTED', 'HIDDEN', 'REMOVED_BY_ADMIN', 'DELETED', 'SUSPENDED'],
    RESTRICTED: ['ACTIVE', 'HIDDEN', 'REMOVED_BY_ADMIN', 'DELETED'],
    HIDDEN: ['ACTIVE', 'RESTRICTED', 'REMOVED_BY_ADMIN', 'DELETED'],
    REMOVED_BY_ADMIN: ['ACTIVE', 'RESTRICTED', 'DELETED'],
    SUSPENDED: ['ACTIVE', 'RESTRICTED', 'DELETED'],
    DELETED: [],
  };

  const allowed = allowedMap[currentState] || [];
  if (!allowed.includes(targetState)) {
    return {
      valid: false,
      error: `Illegal content state transition from '${currentState}' to '${targetState}'`,
    };
  }

  return { valid: true };
}
