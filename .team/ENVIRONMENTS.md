# Environments
Fill in each value. Commands run from the project root. Never write secrets here: name the vault entry or the gitignored env file.
`approval`: none | PM | USER. Production should stay USER.

## local
- url: http://localhost:3000
- deploy: npm start
- health: GET /api/health
- rollback: git checkout -- . && npm start
- secrets: .env (gitignored; optional PORT, DB_PATH)
- data: seed or fictional sample data only (clearly labeled)
- approval: none
