import pkg from '@slack/bolt';
import { config } from 'dotenv';
const { App } = pkg;

config();
const port = process.env.PORT || 3000;

export const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_BOT_APP_LEVEL_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    socketMode: true,
    port: port
});

export const slackClient = app.client;