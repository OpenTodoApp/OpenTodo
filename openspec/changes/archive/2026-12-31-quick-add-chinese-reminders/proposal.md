# Chinese reminders in quick add

## Why

Quick add reads Chinese dates and repeats (issue #3288) but not Chinese reminders: `明天下午3点开会提前1小时提醒` keeps 提前1小时提醒 in the title, while every vocabulary language reads its reminder phrases. Traditional Chinese forms that differ from Simplified (週, 後, 號, 個, 這, 兩, 時, 鐘, 禮, 點) also stay text, so a zh-TW interface reads only the phrases both scripts share.

## What Changes

- The Chinese segmenter (`web/src/lib/nlp/zh.ts`) reads reminders: 提前N分钟/小时/天/周提醒, N小时前提醒我, 提前半小时提醒, 准时/到期时/到点提醒 (at due time), 明天9点提醒我 and 提醒我明天9点 (a moment), mapping each to the English tokens the grammar already reads.
- Traditional-only characters are read through their Simplified twins, one character for one, so spans and the title keep the user's own script: 每週一, 下週五, 12月5號, 後天, 兩個小時後 parse as their Simplified forms do.
- Docs: `docs/quick-add.md` and `docs/language.md` say Chinese reminders are read.

Out of scope: Chinese on the server-side quick add (API, email, CLI), reminder wording written back into the line (`lineReminder.ts` keeps English for zh), and a native-speaker review of the zh catalog (discussion #906).

ROADMAP.md: none (an improvement following issue #3288).

## Capabilities

### Modified Capabilities

- `natural-language-capture`: Chinese reminders and Traditional forms.
