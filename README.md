
# Saini Anonymous Inbox Bot

A Telegram anonymous messaging bot powered by Telegram Bot API, Vercel and Upstash Redis.

## Features
- Anonymous message delivery to administrator
- Private two-way messaging
- Admin replies directly to received messages
- Text and media support
- Basic spam protection
- /start, /help and /id commands
- Vercel serverless hosting

## Environment Variables
- BOT_TOKEN
- ADMIN_CHAT_ID
- TELEGRAM_WEBHOOK_SECRET
- UPSTASH_REDIS_REST_URL
- UPSTASH_REDIS_REST_TOKEN

## Deployment
1. Connect this GitHub repository to Vercel.
2. Configure all required environment variables.
3. Deploy the project.
4. Configure the Telegram webhook.
5. Test anonymous messaging and admin replies.

Never publish real credentials or bot tokens.
