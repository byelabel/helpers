# @byelabel/secrets

Loads AWS Secrets Manager values into `process.env` before a ByeLabel service boots.

```dockerfile
CMD ["node", "--import", "@byelabel/secrets/register", "build/index.js"]
```

```dotenv
AWS_REGION=eu-central-1
AWS_SECRETS=byelabel/prod/shared,byelabel/prod/integration
```

Each secret is a JSON object of environment variables; a later secret wins. A variable already set in
the real environment is kept; `.env` loses to a secret. Without `AWS_SECRETS` nothing happens. Any
failure exits the process with code 1. See `helpers/CLAUDE.md` for the details.
