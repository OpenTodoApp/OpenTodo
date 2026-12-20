# Simplified Chinese in quick add

## Why

GitHub issue #3288: quick add reads dates in eleven languages but not Chinese, the app's own interface language since 1.12. Chinese is written without spaces, so the whitespace tokenizer sees "明天下午3点开会" as one word and nothing is recognised.

## What Changes

- A Chinese segmenter (`web/src/lib/nlp/zh.ts`) splits a word that holds Chinese into the date, time, repeat and deadline phrases it knows and the plain text around them. Each phrase becomes tokens whose folded form is the English the grammar already reads, with the span of the Chinese characters, so chips, dismissals and the title work as in every other language.
- It is a separate chunk, loaded only when `zh` is among the quick-add languages (interface language, browser languages or the Settings override); `zh` joins the quick-add languages without a vocabulary of its own.
- Read: 今天, 明天, 后天, 大后天, 今晚, 今天上午/下午; 周一…周日, 星期X, 礼拜X, 下周X, 这周X/本周X; 3月5日, 2027年1月2日, 十月二十号; 上午9点半, 下午3点, 晚上8点15分, 中午; N天后, N小时后, 半小时后; 下周, 下个月; 每天, 每周X(and more days), 每个工作日, 每N周, 每月N号, 每年; X前 (deadline), 截止 X; 有空的时候, 某天 (someday); 本周, 本月 (sectors). Chinese numerals up to 99 and full-width digits.
- A bare hour from 1 to 6 without 上午/下午 reads as the afternoon, as people say it. 一点 alone stays text ("早一点"). 上周X, 昨天 and a passed 这周X stay text.
- A phrase cut from between two Chinese characters leaves no space in the title.

The Go port of quick add (`internal/quickadd`, API and email) is unchanged and keeps reading English for `zh`. No op field, no route, no environment variable. The first load does not grow.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `natural-language-capture`: Simplified Chinese.
