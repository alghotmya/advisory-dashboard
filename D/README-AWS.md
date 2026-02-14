# AWS setup for this project

## 1. Install AWS CLI (one-time)

If AWS CLI is not installed yet, run in Terminal (you’ll be asked for your Mac password):

```bash
sudo installer -pkg /Users/ahmedmaher/Documents/Projects/SOR/AWSCLIV2.pkg -target /
```

Then close and reopen the terminal, and check:

```bash
aws --version
```

## 2. Configure using the env file (no secrets in chat)

1. **Copy the example env file:**
   ```bash
   cd /Users/ahmedmaher/Documents/Projects/SOR/D
   cp .env.example .env
   ```

2. **Edit `.env`** and replace the placeholders with your real values:
   - `AWS_ACCESS_KEY_ID` – from IAM (Create access key)
   - `AWS_SECRET_ACCESS_KEY` – from the same place (only shown once)
   - `AWS_REGION` – e.g. `us-east-1`

3. **Never commit `.env`** – it’s already in `.gitignore`. Only `.env.example` (no secrets) is in the repo.

## 3. Use AWS CLI with the env file

**Option A – load env, then run any `aws` command:**

```bash
cd /Users/ahmedmaher/Documents/Projects/SOR/D
source load-aws-env.sh
aws sts get-caller-identity
```

**Option B – run a single command with env loaded:**

```bash
cd /Users/ahmedmaher/Documents/Projects/SOR/D
chmod +x load-aws-env.sh
./load-aws-env.sh sts get-caller-identity
```

If you see your account ID and user, AWS is configured correctly.

## Summary

| File            | Purpose                                      | In git?   |
|-----------------|----------------------------------------------|-----------|
| `.env.example`  | Template (no secrets)                        | Yes       |
| `.env`          | Your real credentials – you create and edit  | No (.gitignore) |
| `load-aws-env.sh` | Loads `.env` so `aws` uses those credentials | Yes       |

Update secrets only in `.env`; never paste them in chat or commit them.
