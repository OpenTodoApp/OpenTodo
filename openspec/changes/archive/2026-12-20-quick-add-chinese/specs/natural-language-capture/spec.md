## ADDED Requirements

### Requirement: Simplified Chinese without spaces
Quick add SHALL read Simplified Chinese when `zh` is among the active languages, without spaces between words: relative days (今天, 明天, 后天, 大后天), weekdays with 下/这/本, month-day dates with an optional year, times with 上午/下午/晚上/中午 and 点/半/分, "N units later" (N天后), next week and next month, repeats (每天, 每周X, 每个工作日, 每N周, 每月N号, 每年), a date followed by 前 as the deadline, 截止 before a date, 今晚 as this evening, 有空的时候 as someday, with Chinese numerals and full-width digits. The recognised words SHALL leave the title without leaving a space between Chinese characters. A bare hour from 1 to 6 without a part of the day SHALL be in the afternoon; 一点 alone, past-week phrases (上周X), 昨天 and a passed 这周X SHALL stay text. The reader SHALL be downloaded only when `zh` is active and SHALL add nothing to the first load. Server-side quick add (API, email, CLI) MAY keep reading English for `zh`.

#### Scenario: Meeting tomorrow afternoon
- **WHEN** Chinese is active and the user types `明天下午3点开会`
- **THEN** the task is titled 开会 and is due tomorrow at 15:00, with one due chip over 明天下午3点

#### Scenario: Repeating run
- **WHEN** the user types `每周一三五跑步`
- **THEN** the task 跑步 repeats every Monday, Wednesday and Friday

#### Scenario: Deadline
- **WHEN** the user types `周五前交方案`
- **THEN** the task 交方案 has Friday as its deadline and no due date

#### Scenario: Ordinary words
- **WHEN** the user types `早一点出门`
- **THEN** nothing is recognised and the title stays 早一点出门

#### Scenario: Not for others
- **WHEN** Chinese is not among the active languages
- **THEN** the reader is never downloaded and `明天买牛奶` stays text
