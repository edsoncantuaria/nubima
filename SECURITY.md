# Security

- Passwords are hashed with scrypt; sessions are random tokens stored hashed, sent as HttpOnly cookies.
- Password recovery tokens are single-use, expire in 1 hour and are only ever sent by SMTP email — never returned to the browser or logged.
- Payment webhooks are accepted only with a verified provider signature.
- The DataJud API key and all provider credentials live in environment variables, never in the repo.
- Report vulnerabilities privately to the repository owner instead of opening a public issue with exploit details.
