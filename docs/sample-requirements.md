# Sample Requirements for Holmes Demo

## Ticket ID
PROJ-123

## User Story
As an authenticated user, I want to manage my session securely so that my account remains protected when I am inactive.

## Acceptance Criteria
1. Sessions expire after 30 minutes of inactivity.
2. All authentication events are recorded in an audit log.
3. API endpoints return appropriate error codes for expired sessions.
4. OpenAPI documentation reflects all authentication endpoints.

## Technical Requirements
- Use JWT for session tokens.
- Audit logs must include user ID, action, timestamp, and IP address.
- Session expiration must be configurable via environment variable.
